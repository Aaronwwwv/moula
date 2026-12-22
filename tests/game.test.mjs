import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/game.js'

const P = (id, at = '2026-10-01T10:00:00Z', taf = {}) => ({ id, name: id, created_at: at, avatar: { x: { taf } } })
let n = 0
const E = (player_id, amount, day, created = day + 'T15:00:00Z', business = 'x') => ({ id: 'e' + n++, player_id, amount, day, created_at: created, business })
const now = new Date('2026-12-22T17:00:00Z')

test('Paris dates and weeks', () => {
  assert.equal(G.dateKey(new Date('2026-12-21T23:30:00Z')), '2026-12-22')
  assert.equal(G.dateKey(new Date('2026-07-01T22:30:00Z')), '2026-07-02')
  assert.equal(G.monday('2026-12-22'), '2026-12-21'); assert.equal(G.monday('2026-12-27'), '2026-12-21')
  assert.equal(G.weekNumber('2026-12-22'), 52); assert.equal(G.weekNumber('2026-01-01'), 1); assert.equal(G.weekNumber('2027-01-01'), 53)
  assert.equal(G.seasonOf('2026-12-28'), '2026-12')
})
test('score table', () => { assert.deepEqual([20, 100, 500, 1000, 5000, -40].map(G.moneyPoints), [26, 100, 258, 346, 567, 0]); assert.equal(G.score(0, 7), 100) })
test('amounts', () => {
  const t = { '1.500,50': 1500.5, '1.500': 1500, '1 500': 1500, '12,5': 12.5, '12.50': 12.5, '2k': 2000, '1,5k': 1500, '0,001': null, '': null, abc: null, '1,500.20': 1500.2, '3,000': 3 }
  for (const [k, v] of Object.entries(t)) assert.equal(G.parseAmount(k), v, k)
})
test('pairings: everyone plays once, everybody meets', () => {
  for (const k of [1, 2, 3, 4, 5, 6]) {
    const g = G.makeGame({ players: Array.from({ length: k }, (_, i) => P('p' + i)), entries: [], now }), met = new Set()
    for (let i = 0; i < 6; i++) { const seen = []; for (const d of g.duels(G.addDays('2026-10-05', i * 7))) { seen.push(d.a); if (d.b) { seen.push(d.b); met.add([d.a, d.b].sort().join()) } } assert.equal(new Set(seen).size, k); assert.equal(seen.length, k) }
    assert.equal(met.size, k * (k - 1) / 2, 'k=' + k)
  }
})
test('late entries do not change a closed week', () => {
  const pl = [P('a'), P('b')]
  const g = G.makeGame({ players: pl, entries: [E('a', 100, '2026-12-13', '2026-12-14T10:30:00Z'), E('a', 900, '2026-12-13', '2026-12-14T11:30:00Z')], now })
  assert.equal(g.net('a', '2026-12-07'), 100)
})
test('season trophies, draws, cups', () => {
  const pl = [P('a'), P('b')]
  const g = G.makeGame({ players: pl, entries: [E('a', 200, '2026-11-03'), E('b', 200, '2026-11-10'), E('b', 50, '2026-11-17'), E('a', 50, '2026-11-17'), E('a', 10, '2026-11-24')], now })
  const s = g.season('2026-11'); assert.equal(s.played, 4)
  const a = s.rows.find((r) => r.player.id === 'a'); assert.deepEqual([a.w, a.d, a.l], [2, 1, 1])
  assert.equal(g.cups()[0].month, '2026-11'); assert.deepEqual(g.cups()[0].winners, ['a'])
  assert.ok(!g.cups().some((c) => c.month === '2026-12'))
  const r = g.record('a', 'b'); assert.deepEqual([r.a, r.b, r.d], [2, 1, 1])
})
test('new player waits for the next Monday', () => {
  const g = G.makeGame({ players: [P('a'), P('b', '2026-12-22T09:00:00Z')], entries: [], now })
  assert.equal(g.duelOf('b'), null); assert.equal(g.duelOf('a').b, null)
})
test('no trophy on an empty duel, none for the solo bonus', () => {
  const g = G.makeGame({ players: [P('a'), P('b')], entries: [], now })
  assert.equal(g.season('2026-11').rows[0].t, 0)
})
test('flame: weekends never break, two jokers a month', () => {
  const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-18', '2026-12-21'] // Thursday 17 missed
  const t = Object.fromEntries(days.map((d) => [d, 'x']))
  const f = G.makeGame({ players: [P('a', '2026-12-14T08:00:00Z', t), P('b', '2026-12-14T08:00:00Z', t)], entries: [], now }).flame()
  assert.equal(f.n, 5); assert.equal(f.jokers, 1); assert.equal(f.missing, 2)
  assert.equal(f.days.at(-1).st, 'wait')
})
test('projects: merge names, margin, break-even', () => {
  const p = G.projects([E('a', -100, '2026-12-01', undefined, 'Vinted'), E('a', 60, '2026-12-02', undefined, 'vinted '), E('a', 90, '2026-12-05', undefined, 'VINTED')], 'a')
  assert.equal(p.length, 1); assert.equal(p[0].net, 50); assert.equal(p[0].since, '2026-12-05'); assert.equal(p[0].margin, 50 / 150)
})
test('events: overtakes and ranks', () => {
  const pl = [P('a'), P('b')], es = [E('a', 300, '2026-12-01'), E('b', 1600, '2026-12-02')]
  const ev = G.events(pl, es); assert.deepEqual(ev.get(es[1].id).passed, ['a']); assert.equal(ev.get(es[1].id).rank, 1); assert.equal(ev.get(es[1].id).place, 1)
})
test('titles need two players', () => { assert.equal(G.makeGame({ players: [P('a')], entries: [], now }).titles().length, 0) })

test('junk written by another phone does not break the game', () => {
  const p = [{ id: 'a', name: 'A', created_at: '2026-11-02T10:00:00Z', avatar: { x: { taf: { junk: 'x', '2026-99-99': 'y', '2026-12-01': 'ok' }, re: 'no' } } }, { id: 'b', name: 'B', created_at: '2026-11-02T10:00:00Z', avatar: { x: { taf: 'abc' } } }]
  const g = G.makeGame({ players: p, entries: [], now: new Date('2026-12-02T10:00:00Z') })
  assert.equal(g.taf('a', '2026-11-30'), 1); g.flame(); g.titles(); g.season('2026-12')
})
