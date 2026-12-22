-- =====================================================================
-- MOULA : le script de la ligue
--
-- Comment faire : copie TOUT ce texte, colle-le dans Supabase
-- (menu SQL Editor), puis touche Run. C'est tout.
--
-- Tu as déjà une ligue ? Tu peux relancer ce script quand tu veux.
-- Il n'efface rien : joueurs, montants et avatars restent en place.
-- Il ajoute seulement ce qui manque (par exemple les notifications).
-- =====================================================================

-- ---------- tables ----------
create table if not exists public.leagues (
  code text primary key,
  name text not null,
  ntfy_topic text,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  league_code text not null references public.leagues(code) on delete cascade,
  name text not null,
  avatar jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  league_code text not null references public.leagues(code) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  business text not null,
  note text,
  day date not null default current_date,
  created_at timestamptz not null default now()
);

-- Push notifications: one key pair per league, one row per subscribed device.
create table if not exists public.push_keys (
  league_code text primary key references public.leagues(code) on delete cascade,
  pub text not null,
  priv jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.push_subs (
  endpoint text primary key,
  league_code text not null references public.leagues(code) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists entries_league_idx on public.entries(league_code, created_at desc);
create index if not exists players_league_idx on public.players(league_code);
create index if not exists push_subs_league_idx on public.push_subs(league_code);

-- ---------- access ----------
-- Access is shared by everyone holding the invite link (friends-only app).
-- That includes the push key pair: phones sign the notifications themselves.
alter table public.leagues enable row level security;
alter table public.players enable row level security;
alter table public.entries enable row level security;
alter table public.push_keys enable row level security;
alter table public.push_subs enable row level security;

drop policy if exists "league access" on public.leagues;
drop policy if exists "player access" on public.players;
drop policy if exists "entry access" on public.entries;
drop policy if exists "push key access" on public.push_keys;
drop policy if exists "push sub access" on public.push_subs;
create policy "league access" on public.leagues for all to anon using (true) with check (true);
create policy "player access" on public.players for all to anon using (true) with check (true);
create policy "entry access" on public.entries for all to anon using (true) with check (true);
create policy "push key access" on public.push_keys for all to anon using (true) with check (true);
create policy "push sub access" on public.push_subs for all to anon using (true) with check (true);

-- Supabase no longer opens tables to the app by default: say it explicitly.
grant usage on schema public to anon;
grant select, insert, update on public.leagues to anon;
grant select, insert, update on public.players to anon;
grant select, insert, update, delete on public.entries to anon;
grant select, insert on public.push_keys to anon;
grant select, insert, update, delete on public.push_subs to anon;

-- Nobody can wipe a league or a player from the app.
revoke delete, truncate on public.leagues from anon;
revoke delete, truncate on public.players from anon;
revoke truncate on public.entries from anon;
revoke update, delete, truncate on public.push_keys from anon;
revoke truncate on public.push_subs from anon;

-- ---------- length limits ----------
-- NOT VALID: rows already stored are not checked, so this cannot fail on them.
-- The limits are far above what the app lets people type.
do $$
declare c record;
begin
  for c in select * from (values
    ('leagues', 'leagues_name_len', 'char_length(name) <= 200'),
    ('players', 'players_name_len', 'char_length(name) <= 200'),
    ('entries', 'entries_business_len', 'char_length(business) <= 500'),
    ('entries', 'entries_note_len', 'char_length(note) <= 2000'),
    ('push_subs', 'push_subs_endpoint_len', 'char_length(endpoint) <= 2000')
  ) as v(tbl, con, expr) loop
    if not exists (
      select 1 from pg_catalog.pg_constraint
      where conname = c.con and conrelid = format('public.%I', c.tbl)::regclass
    ) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', c.tbl, c.con, c.expr);
    end if;
  end loop;
end $$;

-- ---------- realtime ----------
alter table public.entries replica identity full;
alter table public.players replica identity full;

-- One table at a time, so one already present does not block the others.
-- The push tables are left out on purpose.
do $$
declare t text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['leagues', 'players', 'entries'] loop
      if not exists (
        select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------- push relay ----------
-- If this extension is refused, everything else still works (no push only).
do $$ begin
  create extension if not exists http with schema extensions;
exception when others then
  raise notice 'http extension not available, push notifications stay off: %', sqlerrm;
end $$;

-- Forwards an already encrypted message to a push service, because browsers
-- are not allowed to call those services directly.
-- Returns the HTTP status, or: 0 network error, 400 refused input,
-- 404 unknown device, 501 http extension missing.
create or replace function public.push_relay(ep text, authz text, body_b64 text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $fn$
declare
  ext text;      -- schema that holds the http extension
  payload bytea;
  code integer;
begin
  -- Known push services only, so this can never call anything else.
  if ep is null or char_length(ep) > 2000 or ep !~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))/[!-~]+$' then
    return 400;
  end if;
  -- Strict shape: no line break can slip into the headers.
  if authz is null or char_length(authz) > 2000 or authz !~ '^vapid t=[A-Za-z0-9_.-]+, ?k=[A-Za-z0-9_-]+$' then
    return 400;
  end if;
  if body_b64 is null or char_length(body_b64) > 6000 then
    return 400;
  end if;
  begin
    payload := decode(body_b64, 'base64');
  exception when others then
    return 400;
  end;
  if octet_length(payload) not between 1 and 4096 then
    return 400;
  end if;
  -- Only devices that subscribed in this project.
  if not exists (select 1 from public.push_subs s where s.endpoint = ep) then
    return 404;
  end if;

  select n.nspname into ext
  from pg_catalog.pg_extension e
  join pg_catalog.pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'http';
  if ext is null then
    return 501;
  end if;

  -- Dynamic SQL: this function can be created even without the extension.
  begin
    -- Stay under the 3 s limit Supabase puts on anonymous requests.
    execute format('select %I.http_set_curlopt(%L, %L)', ext, 'CURLOPT_TIMEOUT_MS', '2500');
    execute format($q$
      select r.status from %1$I.http((
        'POST',
        $1,
        array[
          %1$I.http_header('Authorization', $2),
          %1$I.http_header('Content-Encoding', 'aes128gcm'),
          %1$I.http_header('TTL', '86400'),
          %1$I.http_header('Urgency', 'high')
        ],
        'application/octet-stream',
        %1$I.bytea_to_text($3)
      )::%1$I.http_request) as r
    $q$, ext) into code using ep, authz, payload;
  exception when others then
    return 0;
  end;

  -- The device unsubscribed or removed the app: forget it.
  if code in (404, 410) then
    delete from public.push_subs s where s.endpoint = ep;
  end if;
  return coalesce(code, 0);
end $fn$;

revoke all on function public.push_relay(text, text, text) from public;
grant execute on function public.push_relay(text, text, text) to anon;

-- Tell the API about the new tables right away.
notify pgrst, 'reload schema';
