// Data layer. Two backends with the same shape:
//  - local: localStorage on this device (try the app alone)
//  - supabase: shared online league with realtime updates
import { createClient } from '@supabase/supabase-js'

const CFG_KEY = 'moula.config'
const LOCAL_KEY = 'moula.local'

export function loadConfig() {
  try { return JSON.parse(localStorage.getItem(CFG_KEY)) || null } catch { return null }
}
export function saveConfig(cfg) { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)) }
export function clearConfig() { localStorage.removeItem(CFG_KEY) }

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function makeCode(n = 6) {
  const a = crypto.getRandomValues(new Uint8Array(n))
  return Array.from(a, (v) => ALPHA[v % ALPHA.length]).join('')
}
const uid = () => crypto.randomUUID()

// ---------- invite links ----------
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
function unb64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))) }

export function inviteLink(cfg) {
  const base = location.origin + location.pathname
  return base + '#join=' + b64url(JSON.stringify({ u: cfg.url, k: cfg.key, c: cfg.league }))
}
export function parseInvite(text) {
  const m = String(text || '').match(/join=([A-Za-z0-9_-]+)/)
  if (!m) return null
  try {
    const o = JSON.parse(unb64url(m[1]))
    if (o.u && o.k && o.c) return { url: o.u, key: o.k, league: o.c }
  } catch { /* bad link */ }
  return null
}

// ---------- shared base ----------
class Base {
  constructor() { this.league = null; this.players = []; this.entries = []; this.listeners = new Set() }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  emit(ev) { for (const fn of this.listeners) fn(ev) }
  player(id) { return this.players.find((p) => p.id === id) }
}

// ---------- local backend ----------
class LocalStore extends Base {
  constructor(code) {
    super()
    this.code = code
    this.mode = 'local'
    this.bc = 'BroadcastChannel' in window ? new BroadcastChannel('moula') : null
    if (this.bc) this.bc.onmessage = (e) => { this.read(); if (e.data?.entry) this.emit({ kind: 'entry-added', entry: e.data.entry }); this.emit({ kind: 'sync' }) }
  }
  db() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || { leagues: {}, players: [], entries: [] } } catch { return { leagues: {}, players: [], entries: [] } }
  }
  write(d, entry) { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); this.read(); this.bc?.postMessage({ entry }); this.emit({ kind: 'sync' }) }
  read() {
    const d = this.db()
    this.league = d.leagues[this.code] || null
    this.players = d.players.filter((p) => p.league_code === this.code)
    this.entries = d.entries.filter((e) => e.league_code === this.code).sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  async init() { this.read(); if (!this.league) throw new Error('Ligue introuvable sur cet appareil') }
  async refresh() { this.read(); this.emit({ kind: 'sync' }) }
  static async createLeague(name) {
    const code = makeCode()
    const raw = localStorage.getItem(LOCAL_KEY)
    const d = raw ? JSON.parse(raw) : { leagues: {}, players: [], entries: [] }
    d.leagues[code] = { code, name, ntfy_topic: null, created_at: new Date().toISOString() }
    localStorage.setItem(LOCAL_KEY, JSON.stringify(d))
    return code
  }
  async addPlayer(name, avatar) {
    const d = this.db()
    const p = { id: uid(), league_code: this.code, name, avatar, created_at: new Date().toISOString() }
    d.players.push(p); this.write(d); return p
  }
  async updatePlayer(id, patch) {
    const d = this.db()
    const p = d.players.find((x) => x.id === id); Object.assign(p, patch); this.write(d)
  }
  async addEntry(e) {
    const d = this.db()
    const row = { id: uid(), league_code: this.code, created_at: new Date().toISOString(), ...e }
    d.entries.push(row); this.write(d, row); return row
  }
  async deleteEntry(id) {
    const d = this.db(); d.entries = d.entries.filter((e) => e.id !== id); this.write(d)
  }
  async updateLeague(patch) {
    const d = this.db(); Object.assign(d.leagues[this.code], patch); this.write(d)
  }
}

// ---------- supabase backend ----------
class SupaStore extends Base {
  constructor(url, key, code) {
    super()
    this.code = code
    this.mode = 'supabase'
    this.sb = createClient(url, key, { auth: { persistSession: false } })
    this.online = false
  }
  async init() {
    await this.refresh(true)
    if (!this.league) throw new Error('Ligue introuvable. Vérifie le lien.')
    this.channel = this.sb.channel('league-' + this.code)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entries' }, (p) => {
        if (p.eventType === 'INSERT' && p.new?.league_code === this.code) this.pendingEntry = p.new
        this.scheduleRefresh()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, () => this.scheduleRefresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'leagues' }, () => this.scheduleRefresh())
      .subscribe((status) => { this.online = status === 'SUBSCRIBED'; this.emit({ kind: 'status' }) })
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.refresh() })
  }
  scheduleRefresh() {
    clearTimeout(this.t)
    this.t = setTimeout(async () => {
      await this.refresh(true)
      if (this.pendingEntry) {
        const e = this.entries.find((x) => x.id === this.pendingEntry.id) || this.pendingEntry
        this.pendingEntry = null
        this.emit({ kind: 'entry-added', entry: e })
      }
      this.emit({ kind: 'sync' })
    }, 120)
  }
  async refresh(silent) {
    const [l, p, e] = await Promise.all([
      this.sb.from('leagues').select('*').eq('code', this.code).maybeSingle(),
      this.sb.from('players').select('*').eq('league_code', this.code).order('created_at'),
      this.sb.from('entries').select('*').eq('league_code', this.code).order('created_at', { ascending: false }).limit(5000),
    ])
    const err = l.error || p.error || e.error
    if (err) throw new Error(err.message)
    this.league = l.data
    this.players = p.data
    this.entries = e.data.map((x) => ({ ...x, amount: Number(x.amount) }))
    if (!silent) this.emit({ kind: 'sync' })
  }
  static async createLeague(url, key, name) {
    const sb = createClient(url, key, { auth: { persistSession: false } })
    const code = makeCode()
    const { error } = await sb.from('leagues').insert({ code, name, ntfy_topic: 'moula-' + makeCode(12).toLowerCase() })
    if (error) throw new Error(error.message)
    return code
  }
  async addPlayer(name, avatar) {
    const { data, error } = await this.sb.from('players').insert({ league_code: this.code, name, avatar }).select().single()
    if (error) throw new Error(error.message)
    await this.refresh(); return data
  }
  async updatePlayer(id, patch) {
    const { error } = await this.sb.from('players').update(patch).eq('id', id)
    if (error) throw new Error(error.message)
    await this.refresh()
  }
  async addEntry(e) {
    const { data, error } = await this.sb.from('entries').insert({ league_code: this.code, ...e }).select().single()
    if (error) throw new Error(error.message)
    await this.refresh(); return { ...data, amount: Number(data.amount) }
  }
  async deleteEntry(id) {
    const { error } = await this.sb.from('entries').delete().eq('id', id)
    if (error) throw new Error(error.message)
    await this.refresh()
  }
  async updateLeague(patch) {
    const { error } = await this.sb.from('leagues').update(patch).eq('code', this.code)
    if (error) throw new Error(error.message)
    await this.refresh()
  }
}

export async function connect(cfg) {
  const s = cfg.mode === 'supabase' ? new SupaStore(cfg.url, cfg.key, cfg.league) : new LocalStore(cfg.league)
  await s.init()
  return s
}

export const createLocalLeague = (name) => LocalStore.createLeague(name)
export const createOnlineLeague = (url, key, name) => SupaStore.createLeague(url, key, name)

// ---------- derived numbers ----------
export function periodStart(period) {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  if (period === 'mois') { d.setDate(1); return d }
  if (period === 'semaine') { const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d }
  return null
}

export function dayKey(e) { return e.day || e.created_at.slice(0, 10) }

export function totals(store, period = 'tout') {
  const from = periodStart(period)
  const fromKey = from ? toKey(from) : null
  const map = new Map(store.players.map((p) => [p.id, { player: p, total: 0, all: 0, count: 0, last: null }]))
  for (const e of store.entries) {
    const row = map.get(e.player_id); if (!row) continue
    row.all += e.amount
    if (!fromKey || dayKey(e) >= fromKey) { row.total += e.amount; row.count++ }
    if (!row.last || e.created_at > row.last) row.last = e.created_at
  }
  return [...map.values()].sort((a, b) => b.total - a.total || b.all - a.all || a.player.name.localeCompare(b.player.name))
}

export function toKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
