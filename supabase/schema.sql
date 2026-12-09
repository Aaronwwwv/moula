-- Moula: tables for one or more leagues. Paste in Supabase > SQL Editor > Run.
create table if not exists leagues (
  code text primary key,
  name text not null,
  ntfy_topic text,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  league_code text not null references leagues(code) on delete cascade,
  name text not null,
  avatar jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists entries (
  id uuid primary key default gen_random_uuid(),
  league_code text not null references leagues(code) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  business text not null,
  note text,
  day date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists entries_league_idx on entries(league_code, created_at desc);
create index if not exists players_league_idx on players(league_code);

alter table leagues enable row level security;
alter table players enable row level security;
alter table entries enable row level security;

-- Access is shared by everyone holding the invite link (friends-only app).
drop policy if exists "league access" on leagues;
drop policy if exists "player access" on players;
drop policy if exists "entry access" on entries;
create policy "league access" on leagues for all to anon using (true) with check (true);
create policy "player access" on players for all to anon using (true) with check (true);
create policy "entry access" on entries for all to anon using (true) with check (true);

alter table entries replica identity full;
alter table players replica identity full;

do $$ begin
  alter publication supabase_realtime add table leagues, players, entries;
exception when duplicate_object then null; end $$;
