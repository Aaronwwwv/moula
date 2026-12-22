// Data layer. Two backends with the same shape:
//  - local: localStorage on this device (try the app alone)
//  - supabase: shared online league with realtime updates
import { createClient } from '@supabase/supabase-js'
import { dateKey, dayOf, monday } from './game.js'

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
    if (/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(String(o.u).replace(/\/+$/, '')) && o.k && /^[A-Z0-9]{4,24}$/.test(o.c)) return { url: o.u.replace(/\/+$/, ''), key: String(o.k), league: o.c, me: String(text).match(/[&]p=([0-9a-f-]{36})\b/i)?.[1] || null }
  } catch { /* bad link */ }
  return null
}

// ---------- shared base ----------
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

// Player data that is not the look (daily log, reactions, goals) lives in
// avatar.x, written only by its owner: no extra table, no write conflicts.
// Shape: x[group][key] = value, a null value removes the key.
function applyOp(op, d) {
  if (op.t === 'add') { if (!d.entries.some((e) => e.id === op.row.id)) d.entries = [{ ...op.row, pending: true }, ...d.entries] }
  if (op.t === 'edit') d.entries = d.entries.map((e) => (e.id === op.id ? { ...e, ...op.patch } : e))
  if (op.t === 'del') d.entries = d.entries.filter((e) => e.id !== op.id)
  if (op.t === 'league') d.league = { ...d.league, ...op.patch }
  if (op.t === 'x' || op.t === 'look') d.players = d.players.map((p) => (p.id === op.pid ? { ...p, ...(op.name ? { name: op.name } : {}), avatar: patchAvatar(p.avatar, op) } : p))
}
function patchAvatar(avatar, op) {
  const a = { ...obj(avatar) }
  if (op.t === 'look') return { ...op.look, ...(a.x ? { x: a.x } : {}) }
  const x = { ...obj(a.x) }, g = { ...obj(x[op.g]) }
  if (op.v == null) delete g[op.k]; else g[op.k] = op.v
  // the row stays small: old texts are emptied (the day still counts), old reactions go
  if (op.g === 'taf') { const old = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10); for (const d in g) if (d < old && g[d]) g[d] = '' }
  if (op.g === 're') for (const id of Object.keys(g).slice(0, -300)) delete g[id]
  x[op.g] = g
  return { ...a, x }
}

class Base {
  constructor() { this.league = null; this.players = []; this.entries = []; this.listeners = new Set(); this.version = 0 }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  emit(ev) { for (const fn of [...this.listeners]) fn(ev) }
  player(id) { return this.players.find((p) => p.id === id) }
  adopt(d) {
    this.version++
    this.league = d.league
    this.players = d.players.filter((p) => UUID.test(p.id)).map((p) => ({ ...p, avatar: obj(p.avatar) }))
    this.entries = d.entries.filter((e) => UUID.test(e.id)).map((e) => ({ ...e, amount: Number(e.amount) || 0, business: String(e.business || '') })).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  }
  addEntry(e) {
    const row = { id: uid(), league_code: this.code, created_at: new Date().toISOString(), ...e }
    this.push({ t: 'add', row }); return row
  }
  editEntry(id, patch) { this.push({ t: 'edit', id, patch }) }
  deleteEntry(id) { this.push({ t: 'del', id }) }
  setX(pid, g, k, v) { this.push({ t: 'x', pid, g, k, v }) }
  setLook(pid, look, name) { this.push({ t: 'look', pid, look, name }) }
  updateLeague(patch) { this.push({ t: 'league', patch }) }
  destroy() { this.listeners.clear() }
}

// What changed between two states, seen from one player.
function diff(before, after) {
  const known = new Set(before.entries.map((e) => e.id)), old = new Map(before.players.map((p) => [p.id, p])), ev = []
  for (const e of after.entries) if (!known.has(e.id)) ev.push({ kind: 'entry-added', entry: e })
  for (const p of after.players) {
    const o = old.get(p.id); if (!o) { ev.push({ kind: 'player-added', player: p }); continue }
    const a = obj(obj(o.avatar).x), b = obj(obj(p.avatar).x)
    for (const [k, v] of Object.entries(obj(b.re))) if (obj(a.re)[k] !== v) ev.push({ kind: 'reaction', from: p.id, target: k, v })
    for (const d of Object.keys(obj(b.taf))) if (!(d in obj(a.taf))) ev.push({ kind: 'taf', from: p.id, day: d })
  }
  return ev.reverse()
}

// ---------- local backend ----------
class LocalStore extends Base {
  constructor(code) {
    super()
    this.code = code
    this.mode = 'local'
    this.online = true
    this.bc = 'BroadcastChannel' in window ? new BroadcastChannel('moula') : null
    if (this.bc) this.bc.onmessage = () => { const old = { entries: this.entries, players: this.players }; this.read(); for (const e of diff(old, this)) this.emit(e); this.emit({ kind: 'sync' }) }
  }
  db() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || { leagues: {}, players: [], entries: [] } } catch { return { leagues: {}, players: [], entries: [] } }
  }
  write(d) { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); this.read(); this.bc?.postMessage(1); this.emit({ kind: 'sync' }) }
  read() {
    const d = this.db()
    this.adopt({ league: d.leagues[this.code] || null, players: d.players.filter((p) => p.league_code === this.code), entries: d.entries.filter((e) => e.league_code === this.code) })
  }
  async init() { this.read(); if (!this.league) throw new Error('Ligue introuvable sur cet appareil') }
  async refresh() { this.read(); this.emit({ kind: 'sync' }) }
  push(op) {
    const d = this.db(), v = { league: d.leagues[this.code], players: d.players, entries: d.entries }
    applyOp(op, v)
    for (const e of v.entries) delete e.pending
    d.leagues[this.code] = v.league; d.players = v.players; d.entries = v.entries
    this.write(d)
  }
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
  destroy() { super.destroy(); this.bc?.close() }
}

// ---------- supabase backend ----------
// Writes go to an outbox kept on the phone, shown at once and sent when the
// network allows. Each row has its own id, so sending twice is harmless.
const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Pas de réponse du serveur.')), ms))])

class SupaStore extends Base {
  constructor(url, key, code) {
    super()
    this.code = code
    this.mode = 'supabase'
    this.sb = createClient(url, key, { auth: { persistSession: false } })
    this.online = false
    this.seq = 0
    this.snapKey = 'moula.snap.' + code
    this.outKey = 'moula.out.' + code
    try { this.outbox = JSON.parse(localStorage.getItem(this.outKey)) || [] } catch { this.outbox = [] }
    try { this.server = JSON.parse(localStorage.getItem(this.snapKey)) } catch { this.server = null }
  }
  async init() {
    if (this.server?.league) { this.merge(); this.stale = true } else {
      this.server = null
      await timeout(this.refresh(true), 12000)
      if (!this.league) throw new Error('Ligue introuvable. Vérifie le lien.')
    }
    this.onWake = () => { if (!document.hidden) this.resync() }
    document.addEventListener('visibilitychange', this.onWake)
    window.addEventListener('pageshow', this.onWake); window.addEventListener('online', this.onWake)
    this.subscribe()
    if (this.stale) this.resync()
  }
  subscribe() {
    if (this.channel) this.sb.removeChannel(this.channel)
    const ch = this.channel = this.sb.channel('league-' + this.code)
    for (const table of ['entries', 'players', 'leagues']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => this.resync())
    ch.subscribe((status) => {
      if (ch !== this.channel) return
      const was = this.online
      this.online = status === 'SUBSCRIBED'
      if (this.online && !was) this.resync() // changes missed while away
      this.emit({ kind: 'status' })
    })
  }
  // one path for every wake up: send what waits, then read
  resync() {
    if (this.dead) return
    clearTimeout(this.t)
    this.t = setTimeout(async () => {
      try {
        if (this.channel && !['joined', 'joining'].includes(this.channel.state)) this.subscribe()
        await this.flush(); await this.refresh()
      } catch { /* stays on the last known state, retried at the next wake up */ }
    }, 120)
  }
  merge() {
    const d = { league: this.server.league, players: this.server.players, entries: this.server.entries }
    for (const op of this.outbox) applyOp(op, d)
    this.adopt(d)
  }
  async refresh(first) {
    const n = ++this.seq
    const rows = async (table, order, asc) => {
      const all = []
      for (let i = 0; ; i += 1000) { // the server gives 1000 rows at most
        const { data, error } = await this.sb.from(table).select('*').eq('league_code', this.code).order(order, { ascending: asc }).order('id').range(i, i + 999)
        if (error) throw new Error(error.message)
        all.push(...data)
        if (data.length < 1000) return all
      }
    }
    const [l, players, entries] = await Promise.all([this.sb.from('leagues').select('*').eq('code', this.code).maybeSingle(), rows('players', 'created_at', true), rows('entries', 'created_at', false)])
    if (l.error) throw new Error(l.error.message)
    if (n !== this.seq) return // a newer read is on its way
    if (!l.data && !first) return
    const old = { entries: this.entries, players: this.players }, had = !!this.server
    this.server = { league: l.data, players, entries }
    try { if (l.data) localStorage.setItem(this.snapKey, JSON.stringify(this.server)) } catch { /* storage full */ }
    this.merge()
    if (first) return
    if (had) {
      const ev = diff(old, this)
      if (this.stale) this.emit({ kind: 'away', events: ev }); else for (const e of ev) this.emit(e)
    }
    this.stale = false
    this.emit({ kind: 'sync' })
  }
  push(op) {
    if (op.t === 'del') { // still waiting here: nothing to undo on the server
      const i = this.outbox.findIndex((o) => o.t === 'add' && o.row.id === op.id)
      if (i >= 0 && !(i === 0 && this.busy)) { this.outbox.splice(i, 1); this.save(); this.merge(); this.emit({ kind: 'sync' }); return }
    }
    this.outbox.push(op); this.save(); this.merge(); this.emit({ kind: 'sync' })
    this.flush().then(() => { if (!this.outbox.length) return this.refresh() }).catch(() => {})
  }
  save() { try { localStorage.setItem(this.outKey, JSON.stringify(this.outbox)) } catch { /* storage full */ } }
  get waiting() { return this.outbox.length }
  async flush() {
    if (this.busy) { this.again = true; return }
    this.busy = true
    try {
      while (this.outbox.length) {
        const op = this.outbox[0]
        const { error, status } = await this.send(op)
        if (error) {
          const final = status >= 400 && status < 500 && ![401, 408, 429].includes(status)
          if (!final) { this.emit({ kind: 'status' }); clearTimeout(this.retry); this.retry = setTimeout(() => this.resync(), 15000); break }
          this.emit({ kind: 'refused', op, message: error.message })
        }
        this.seq++ // a read started before this write is out of date
        // keep it visible until the next read
        if (!error) { applyOp(op, this.server); if (op.t === 'add') { const r = this.server.entries.find((e) => e.id === op.row.id); if (r) delete r.pending } }
        this.outbox.shift(); this.save(); this.merge()
        if (!error && op.t === 'add') this.emit({ kind: 'sent', entry: op.row })
        this.emit({ kind: 'sync' })
      }
    } finally { this.busy = false }
    if (this.again) { this.again = false; if (this.outbox.length && navigator.onLine) await this.flush() }
  }
  async send(op) {
    const sb = this.sb
    if (op.t === 'add') return sb.from('entries').upsert(op.row, { onConflict: 'id', ignoreDuplicates: true })
    if (op.t === 'edit') return sb.from('entries').update(op.patch).eq('id', op.id)
    if (op.t === 'del') return sb.from('entries').delete().eq('id', op.id)
    if (op.t === 'league') return sb.from('leagues').update(op.patch).eq('code', this.code)
    // merge into the fresh row, so two phones of the same player agree
    const r = await sb.from('players').select('avatar').eq('id', op.pid).maybeSingle()
    if (r.error || !r.data) return { error: r.error || { message: 'Joueur introuvable' }, status: r.error ? r.status : 404 }
    return sb.from('players').update({ avatar: patchAvatar(r.data.avatar, op), ...(op.name ? { name: op.name } : {}) }).eq('id', op.pid)
  }
  static async createLeague(url, key, name) {
    const sb = createClient(url, key, { auth: { persistSession: false } })
    const code = makeCode(10)
    const { error } = await sb.from('leagues').insert({ code, name, ntfy_topic: 'moula-' + makeCode(12).toLowerCase() })
    if (error) throw new Error(error.message)
    return code
  }
  async addPlayer(name, avatar) {
    const { data, error } = await this.sb.from('players').insert({ league_code: this.code, name, avatar }).select().single()
    if (error) throw new Error(error.message)
    if (!this.server.players.some((p) => p.id === data.id)) this.server.players = [...this.server.players, data]
    this.merge(); this.resync(); return data
  }
  destroy() {
    super.destroy(); this.dead = true; clearTimeout(this.t); clearTimeout(this.retry); this.seq++
    document.removeEventListener('visibilitychange', this.onWake); window.removeEventListener('pageshow', this.onWake); window.removeEventListener('online', this.onWake)
    if (this.channel) { const c = this.channel; this.channel = null; this.sb.removeChannel(c) }
  }
}

export async function connect(cfg) {
  const s = cfg.mode === 'supabase' ? new SupaStore(cfg.url, cfg.key, cfg.league) : new LocalStore(cfg.league)
  try { await s.init() } catch (e) { s.destroy(); throw e }
  return s
}

export const createLocalLeague = (name) => LocalStore.createLeague(name)
export const createOnlineLeague = (url, key, name) => SupaStore.createLeague(url, key, name)

// ---------- leagues known on this phone ----------
const LIST_KEY = 'moula.leagues'
export function knownLeagues() { try { return JSON.parse(localStorage.getItem(LIST_KEY)) || [] } catch { return [] } }
export function rememberLeague(cfg, name) {
  if (!cfg?.league) return
  const list = knownLeagues().filter((c) => c.league !== cfg.league)
  localStorage.setItem(LIST_KEY, JSON.stringify([{ ...cfg, name }, ...list].slice(0, 8)))
}

// ---------- derived numbers ----------
export const dayKey = dayOf

export function totals(store, period = 'tout') {
  const today = dateKey()
  const from = period === 'mois' ? today.slice(0, 7) + '-01' : period === 'semaine' ? monday(today) : null
  const map = new Map(store.players.map((p) => [p.id, { player: p, total: 0, all: 0, count: 0, last: null }]))
  for (const e of store.entries) {
    const row = map.get(e.player_id); if (!row) continue
    row.all += Math.round(e.amount * 100)
    if (!from || dayOf(e) >= from) { row.total += Math.round(e.amount * 100); row.count++ }
    if (!row.last || e.created_at > row.last) row.last = e.created_at
  }
  return [...map.values()].map((r) => ({ ...r, total: r.total / 100, all: r.all / 100 })).sort((a, b) => b.total - a.total || b.all - a.all || a.player.name.localeCompare(b.player.name))
}
