// The outbox against a fake Supabase: offline, retries, two phones, refusals.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const ls = new Map()
globalThis.localStorage = { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) }
globalThis.window = { addEventListener() {}, removeEventListener() {} }
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} }
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })

const db = { leagues: [{ code: 'ABCD', name: 'L' }], players: [], entries: [] }
const net = { down: false, refuse: false, dropReply: false, inserts: 0 }
globalThis.__fake = () => ({
  channel: () => { const c = { state: 'joined', on: () => c, subscribe: (cb) => { setTimeout(() => cb('SUBSCRIBED'), 1); return c } }; return c },
  removeChannel() {},
  from(t) {
    const q = { f: [], act: 'select' }
    const run = async () => {
      await new Promise((r) => setTimeout(r, 2))
      if (net.down) return { data: null, error: { message: 'Failed to fetch' }, status: 0 }
      const hit = (r) => q.f.every(([k, v]) => r[k] === v)
      if (q.act === 'select') { let d = structuredClone(db[t].filter(hit)); if (q.r) d = d.slice(q.r[0], q.r[1] + 1); return { data: q.one ? d[0] ?? null : d, error: null, status: 200 } }
      if (net.refuse) return { error: { message: 'non' }, status: 400 }
      if (q.act === 'upsert') { if (!db[t].some((r) => r.id === q.v.id)) { db[t].push(structuredClone(q.v)); net.inserts++ } if (net.dropReply) { net.dropReply = false; return { error: { message: 'Failed to fetch' }, status: 0 } } }
      if (q.act === 'update') db[t].filter(hit).forEach((r) => Object.assign(r, structuredClone(q.v)))
      if (q.act === 'delete') db[t] = db[t].filter((r) => !hit(r))
      return { error: null, status: 200 }
    }
    const api = { select: () => api, eq: (k, v) => (q.f.push([k, v]), api), order: () => api, range: (a, b) => (q.r = [a, b], api), maybeSingle: () => (q.one = 1, api), upsert: (v) => (q.act = 'upsert', q.v = v, api), update: (v) => (q.act = 'update', q.v = v, api), delete: () => (q.act = 'delete', api), then: (a, b) => run().then(a, b) }
    return api
  },
})
registerHooks({ resolve: (s, c, n) => (s === '@supabase/supabase-js' ? { url: 'data:text/javascript,export const createClient=()=>globalThis.__fake()', shortCircuit: true } : n(s, c)) })
const S = await import('../src/store.js')
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms))
const id = () => crypto.randomUUID()
const A = id(), B = id()
db.players.push({ id: A, league_code: 'ABCD', name: 'A', avatar: { skin: 'noire' }, created_at: '2026-12-01T10:00:00Z' }, { id: B, league_code: 'ABCD', name: 'B', avatar: {}, created_at: '2026-12-01T11:00:00Z' })
const cfg = { mode: 'supabase', url: 'https://x.supabase.co', key: 'k', league: 'ABCD' }
let s
test('first load then add online', async () => {
  s = await S.connect(cfg); await wait()
  const sent = []; s.on((e) => e.kind === 'sent' && sent.push(e))
  s.addEntry({ player_id: A, amount: 10, business: 'v', day: '2026-12-20' })
  assert.equal(s.entries.length, 1, 'shown at once'); await wait()
  assert.equal(db.entries.length, 1); assert.equal(sent.length, 1); assert.equal(s.waiting, 0); assert.ok(!s.entries[0].pending)
})
test('offline add is kept, sent once later', async () => {
  net.down = true
  s.addEntry({ player_id: A, amount: 20, business: 'v', day: '2026-12-20' }); await wait()
  assert.equal(s.waiting, 1); assert.equal(s.entries.length, 2); assert.equal(JSON.parse(ls.get('moula.out.ABCD')).length, 1)
  net.down = false; s.resync(); await wait(300)
  assert.equal(s.waiting, 0); assert.equal(db.entries.length, 2)
})
test('lost reply does not duplicate', async () => {
  net.dropReply = true; s.addEntry({ player_id: A, amount: 30, business: 'v', day: '2026-12-20' }); await wait()
  assert.equal(s.waiting, 1); s.resync(); await wait(300)
  assert.equal(db.entries.length, 3); assert.equal(s.entries.length, 3); assert.equal(s.waiting, 0)
})
test('delete before sending never reaches the server', async () => {
  net.down = true; const r = s.addEntry({ player_id: A, amount: 40, business: 'v', day: '2026-12-20' }); await wait(); s.deleteEntry(r.id); assert.equal(s.waiting, 0); net.down = false; await wait()
  assert.equal(db.entries.length, 3)
})
test('player data merges with the fresh row and keeps the look', async () => {
  db.players[0].avatar = { skin: 'noire', x: { taf: { '2026-12-21': 'autre tel' } } }
  s.setX(A, 'taf', '2026-12-22', 'mail'); await wait()
  assert.deepEqual(db.players[0].avatar, { skin: 'noire', x: { taf: { '2026-12-21': 'autre tel', '2026-12-22': 'mail' } } })
  s.setLook(A, { skin: 'blanche' }); await wait(); assert.equal(db.players[0].avatar.skin, 'blanche'); assert.equal(db.players[0].avatar.x.taf['2026-12-22'], 'mail')
  s.setX(A, 're', 'k1', 'feu'); s.setX(A, 're', 'k1', null); await wait(300); assert.deepEqual(db.players[0].avatar.x.re, {})
})
test('two entries from a friend at once: both announced', async () => {
  const got = []; const off = s.on((e) => got.push(e.kind))
  for (const v of [5, 6]) db.entries.push({ id: id(), league_code: 'ABCD', player_id: B, amount: v, business: 'z', day: '2026-12-21', created_at: '2026-12-21T1' + v + ':00:00Z' })
  db.players[1].avatar = { x: { re: { k: 'feu' }, taf: { '2026-12-22': 'x' } } }
  s.resync(); await wait(300); off()
  assert.equal(got.filter((k) => k === 'entry-added').length, 2); assert.ok(got.includes('reaction')); assert.ok(got.includes('taf'))
})
test('refused write is removed and reported', async () => {
  let r; const off = s.on((e) => { if (e.kind === 'refused') r = e }); net.refuse = true
  const n = s.entries.length; s.addEntry({ player_id: A, amount: 1, business: 'v', day: '2026-12-20' }); await wait(300); net.refuse = false; off()
  assert.ok(r); assert.equal(s.entries.length, n); assert.equal(s.waiting, 0)
})
test('restart offline shows the last state, then the away report', async () => {
  s.destroy(); net.down = true
  s = await S.connect(cfg); assert.equal(s.entries.length, 5)
  let away; s.on((e) => { if (e.kind === 'away') away = e.events })
  db.entries.push({ id: id(), league_code: 'ABCD', player_id: B, amount: 7, business: 'z', day: '2026-12-21', created_at: '2026-12-21T19:00:00Z' })
  net.down = false; s.resync(); await wait(300); assert.equal(away.length, 1); assert.equal(away[0].entry.amount, 7)
})
test('more than 1000 entries', async () => {
  for (let i = 0; i < 1500; i++) db.entries.push({ id: id(), league_code: 'ABCD', player_id: B, amount: 1, business: 'z', day: '2026-12-21', created_at: '2026-12-21T19:00:00Z' })
  await s.refresh(); assert.equal(s.entries.length, 1506)
})
test('invite links: only supabase hosts', () => {
  const L = (o) => 'x#join=' + btoa(JSON.stringify(o)).replace(/=+$/, '')
  assert.ok(S.parseInvite(L({ u: 'https://abc.supabase.co', k: 'k', c: 'ABCDEF' })))
  assert.equal(S.parseInvite(L({ u: 'https://evil.com', k: 'k', c: 'ABCDEF' })), null)
  assert.equal(S.parseInvite(L({ u: 'https://evil.com/.supabase.co', k: 'k', c: 'ABCDEF' })), null)
  s.destroy()
})
