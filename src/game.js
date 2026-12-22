// Game rules. Pure functions: every phone computes the same result from the
// same rows. All dates are Paris dates, whatever the phone says.
import { levelOf } from './levels.js'

const TZ = 'Europe/Paris'
const fKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const fHour = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const dateKey = (d = new Date()) => fKey.format(d)
export const stamp = (d = new Date()) => fKey.format(d) + 'T' + fHour.format(d)
export function addDays(key, n) { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const weekday = (key) => (new Date(key + 'T12:00:00Z').getUTCDay() + 6) % 7 // Monday is 0
export const monday = (key) => addDays(key, -weekday(key))
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)
export function weekNumber(key) { // ISO week
  const th = addDays(monday(key), 3), y = th.slice(0, 4)
  return 1 + Math.floor(daysBetween(y + '-01-01', th) / 7)
}
export const seasonOf = (week) => addDays(week, 3).slice(0, 7) // month of the Thursday
export const dayOf = (e) => e.day || dateKey(new Date(e.created_at))

// ---------- scores ----------
export const TAF_POINTS = 20
export const TAF_MAX = 5
export const moneyPoints = (net) => (net > 0 ? Math.round(100 * Math.log2(1 + net / 100)) : 0)
export const score = (net, taf) => moneyPoints(net) + TAF_POINTS * Math.min(TAF_MAX, taf)

// written by other phones: keep only real days
const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, clean = new WeakMap()
export function tafOf(p) {
  const t = p?.avatar?.x?.taf; if (!t || typeof t !== 'object') return {}
  if (!clean.has(t)) clean.set(t, Object.fromEntries(Object.entries(t).filter(([d]) => DAY.test(d))))
  return clean.get(t)
}
export const reactionsOf = (p) => p?.avatar?.x?.re || {}

// closes on the next Monday at noon, so Sunday night money still counts
export const closesAt = (week) => addDays(week, 7) + 'T12:00'
export const isClosed = (week, now = new Date()) => stamp(now) >= closesAt(week)

// Index the entries once, then every week is cheap to compute.
export function makeGame({ players, entries, now = new Date() }) {
  const today = dateKey(now), thisWeek = monday(today)
  const by = new Map(players.map((p) => [p.id, { p, joined: dateKey(new Date(p.created_at)), weeks: new Map(), tafWeeks: new Map() }]))
  for (const e of entries) {
    const r = by.get(e.player_id); if (!r) continue
    const w = monday(dayOf(e))
    if (stamp(new Date(e.created_at)) > closesAt(w)) continue // too late for that week
    r.weeks.set(w, (r.weeks.get(w) || 0) + e.amount)
  }
  for (const r of by.values()) for (const d of Object.keys(tafOf(r.p))) { const w = monday(d); r.tafWeeks.set(w, (r.tafWeeks.get(w) || 0) + 1) }
  const net = (id, w) => Math.round((by.get(id)?.weeks.get(w) || 0) * 100) / 100
  const taf = (id, w) => by.get(id)?.tafWeeks.get(w) || 0
  const points = (id, w) => score(net(id, w), taf(id, w))
  const roster = (w) => players.filter((p) => by.get(p.id).joined < w).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
  const firstWeek = players.length ? addDays(monday(players.reduce((m, p) => { const j = by.get(p.id).joined; return j < m ? j : m }, '9999-12-31')), 7) : thisWeek

  // average of the last four closed weeks, never under 100
  function ghost(id, w) {
    let s = 0, n = 0
    for (let i = 1; i <= 4; i++) { const k = addDays(w, -7 * i); if (k < firstWeek || by.get(id).joined >= k) break; s += points(id, k); n++ }
    return Math.max(100, n ? Math.round(s / n) : 0)
  }
  // round robin, circle method; the odd one out plays the ghost
  function duels(w) {
    const list = roster(w).map((p) => p.id)
    if (!list.length) return []
    if (list.length % 2) list.push(null)
    const n = list.length, round = Math.floor(daysBetween('2026-01-05', w) / 7), k = ((round % Math.max(1, n - 1)) + Math.max(1, n - 1)) % Math.max(1, n - 1)
    const rest = list.slice(1), rot = rest.slice(k).concat(rest.slice(0, k)), ring = [list[0], ...rot], out = []
    for (let i = 0; i < n / 2; i++) {
      let a = ring[i], b = ring[n - 1 - i]
      if (a == null) { a = b; b = null }
      const sa = points(a, w), sb = b ? points(b, w) : ghost(a, w)
      out.push({ week: w, a, b, sa, sb, na: net(a, w), nb: b ? net(b, w) : null, ta: taf(a, w), tb: b ? taf(b, w) : null, win: sa === sb ? null : sa > sb ? 'a' : 'b', empty: sa === 0 && sb === 0 })
    }
    return out
  }
  const duelOf = (id, w = thisWeek) => {
    const d = duels(w).find((x) => x.a === id || x.b === id); if (!d) return null
    return d.a === id ? d : { ...d, a: d.b, b: d.a, sa: d.sb, sb: d.sa, na: d.nb, nb: d.na, ta: d.tb, tb: d.ta, win: d.win === 'a' ? 'b' : d.win === 'b' ? 'a' : null }
  }
  function weeks(untilClosed = true) { const out = []; for (let w = firstWeek; w <= thisWeek; w = addDays(w, 7)) if (!untilClosed || isClosed(w, now)) out.push(w); return out }

  // trophies: win 3, draw 1, plus 1 for beating your own recent average
  function gains(w) {
    const g = new Map()
    const give = (id, me, other, d) => {
      let t = 0
      if (!d.empty) t += me > other ? 3 : me === other ? 1 : 0
      const own = points(id, w), before = addDays(w, -7)
      const self = d.b && before >= firstWeek && by.get(id).joined < before && own > 0 && own > ghost(id, w)
      if (self) t += 1
      g.set(id, { t, self })
    }
    for (const d of duels(w)) { give(d.a, d.sa, d.sb, d); if (d.b) give(d.b, d.sb, d.sa, d) }
    return g
  }
  function season(month) {
    const rows = new Map(players.map((p) => [p.id, { player: p, t: 0, pts: 0, net: 0, w: 0, d: 0, l: 0 }]))
    let played = 0
    for (const w of weeks()) {
      if (seasonOf(w) !== month) continue
      played++
      for (const [id, x] of gains(w)) { const r = rows.get(id); r.t += x.t; r.pts += points(id, w); r.net += net(id, w) }
      for (const d of duels(w)) { if (d.empty) continue; const a = rows.get(d.a), b = d.b && rows.get(d.b); if (!d.win) { a.d++; if (b) b.d++ } else if (d.win === 'a') { a.w++; if (b) b.l++ } else { a.l++; if (b) b.w++ } }
    }
    const list = [...rows.values()].sort((a, b) => b.t - a.t || b.pts - a.pts || b.net - a.net || a.player.name.localeCompare(b.player.name))
    return { month, played, rows: list }
  }
  // finished seasons with their winner(s); no cup when alone
  function cups() {
    const months = [...new Set(weeks().map(seasonOf))], out = []
    for (const m of months) {
      if (monthOpen(m)) continue
      const s = season(m); if (s.rows.length < 2 || !s.played || !s.rows[0].t) continue
      const top = s.rows[0]
      out.push({ month: m, winners: s.rows.filter((r) => r.t === top.t && r.pts === top.pts && r.net === top.net).map((r) => r.player.id), t: top.t })
    }
    return out
  }
  const monthOpen = (m) => { let w = monday(m + '-15'); while (seasonOf(addDays(w, 7)) === m) w = addDays(w, 7); return !isClosed(w, now) }
  const seasonNow = () => { const last = addDays(thisWeek, -7); return !isClosed(last, now) && seasonOf(last) !== seasonOf(thisWeek) ? seasonOf(last) : seasonOf(thisWeek) }

  // all-time head to head between two players
  function record(a, b) { const r = { a: 0, b: 0, d: 0, list: [] }; for (const w of weeks()) { const x = duelOf(a, w); if (!x || x.b !== b || x.empty) continue; r.list.push(x); if (!x.win) r.d++; else r[x.win]++ } return r }

  // ---------- flame: weekdays when enough of the group logged work ----------
  function flame() {
    const need = (n) => (n <= 1 ? 1 : Math.max(2, Math.ceil(n / 2)))
    const start = players.length ? [...by.values()].reduce((m, r) => (r.joined < m ? r.joined : m), today) : today
    let n = 0, best = 0; const jokers = new Map(), days = []
    for (let d = start; d <= today; d = addDays(d, 1)) {
      const here = [...by.values()].filter((r) => r.joined <= d)
      const who = here.filter((r) => tafOf(r.p)[d] != null).map((r) => r.p.id)
      const ok = who.length >= need(here.length), we = weekday(d) > 4
      let st = 'ok'
      if (ok) n++
      else if (d === today) st = 'wait'
      else if (we) st = 'off'
      else { const m = d.slice(0, 7), used = jokers.get(m) || 0; if (n > 0 && used < 2) { jokers.set(m, used + 1); st = 'joker' } else { n = 0; st = 'miss' } }
      best = Math.max(best, n); days.push({ d, st, who })
    }
    const last = days[days.length - 1] || { who: [], st: 'wait' }
    return { n, best, days, who: last.who, missing: Math.max(0, need(players.length) - last.who.length), jokers: 2 - (jokers.get(today.slice(0, 7)) || 0) }
  }

  // ---------- titles over the last 90 days ----------
  function titles() {
    if (players.length < 2) return []
    const from = addDays(today, -89), out = []
    const reg = players.map((p) => ({ id: p.id, v: Object.keys(tafOf(p)).filter((d) => d >= from).length })).filter((r) => r.v >= 3).sort((a, b) => b.v - a.v)
    if (reg.length) out.push({ key: 'regulier', label: 'Régulier', id: reg[0].id, v: reg[0].v + ' j' })
    const rec = entries.filter((e) => dayOf(e) >= from && e.amount > 0 && by.has(e.player_id)).sort((a, b) => b.amount - a.amount || a.created_at.localeCompare(b.created_at))
    if (rec.length) out.push({ key: 'groscoup', label: 'Gros coup', id: rec[0].player_id, v: rec[0].amount, money: true })
    const mar = players.map((p) => { let i = 0, o = 0; for (const e of entries) if (e.player_id === p.id && dayOf(e) >= from) e.amount > 0 ? (i += e.amount) : (o -= e.amount); return { id: p.id, i, v: i ? (i - o) / i : 0 } }).filter((r) => r.i >= 500 && r.v > 0).sort((a, b) => b.v - a.v || b.i - a.i)
    if (mar.length) out.push({ key: 'rentable', label: 'Rentable', id: mar[0].id, v: Math.round(mar[0].v * 100) + ' %' })
    return out
  }

  return { today, thisWeek, firstWeek, net, taf, points, roster, ghost, duels, duelOf, weeks, gains, season, seasonNow, cups, record, flame, titles, closed: (w) => isClosed(w, now), joined: (id) => by.get(id)?.joined }
}

// ---------- businesses: same name whatever the case or the spaces ----------
export const bizKey = (n) => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ')
export function projects(entries, playerId) {
  const m = new Map()
  const list = entries.filter((e) => e.player_id === playerId).slice().sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.created_at.localeCompare(b.created_at))
  for (const e of list) {
    const k = bizKey(e.business)
    if (!m.has(k)) m.set(k, { key: k, name: e.business.trim(), rev: 0, exp: 0, net: 0, n: 0, first: dayOf(e), last: null, curve: [], since: null, low: 0, entries: [] })
    const p = m.get(k); const was = p.net
    e.amount > 0 ? (p.rev += e.amount) : (p.exp -= e.amount)
    p.net = Math.round((p.net + e.amount) * 100) / 100; p.n++; p.last = dayOf(e); p.low = Math.min(p.low, p.net)
    if (was < 0 && p.net >= 0) p.since = dayOf(e)
    if (p.net < 0) p.since = null
    p.curve.push([dayOf(e), p.net]); p.entries.push(e)
  }
  return [...m.values()].map((p) => ({ ...p, margin: p.rev > 0 ? p.net / p.rev : null })).sort((a, b) => b.net - a.net)
}

// ---------- history: cumulative totals per day, for the race and the charts ----------
export function history(players, entries, from = null) {
  const days = entries.map(dayOf).sort(); if (!days.length) return { days: [], series: [] }
  const today = dateKey(), start = from || addDays(days[0], -1), end = today > days[days.length - 1] ? today : days[days.length - 1]
  const all = []; for (let d = start; d <= end; d = addDays(d, 1)) all.push(d)
  const series = players.map((p) => {
    const inc = new Map(); let t = 0
    for (const e of entries) if (e.player_id === p.id) { const d = dayOf(e); if (d < start) t += e.amount; else inc.set(d, (inc.get(d) || 0) + e.amount) }
    return { player: p, v: all.map((d) => (t = Math.round((t + (inc.get(d) || 0)) * 100) / 100)) }
  })
  return { days: all, series }
}

// ---------- what each entry changed: overtakes and ranks, for the feed ----------
export function events(players, entries) {
  const tot = new Map(players.map((p) => [p.id, 0])), out = new Map()
  const place = (id) => { const v = tot.get(id); let n = 1; for (const [k, x] of tot) if (k !== id && x > v) n++; return n }
  for (const e of entries.slice().sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (!tot.has(e.player_id)) continue
    const before = tot.get(e.player_id), after = Math.round((before + e.amount) * 100) / 100
    const passed = e.amount > 0 ? [...tot].filter(([k, x]) => k !== e.player_id && x >= before && x < after && x > 0).map(([k]) => k) : []
    tot.set(e.player_id, after)
    const r = { place: place(e.player_id), passed, rank: levelOf(after) > levelOf(before) ? levelOf(after) : null, total: after }
    if (passed.length || r.rank != null) out.set(e.id, r)
  }
  return out
}

// "1.500,50", "1 500", "1,5k", "2k" to a number of euros; null when unclear
export function parseAmount(raw) {
  let s = String(raw || '').replace(/[\s\u00a0\u202f€]/g, '').toLowerCase(), k = 1
  if (/k$/.test(s)) { k = 1000; s = s.slice(0, -1) }
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s) && (s.match(/,/g).length > 1 || s.includes('.'))) s = s.replace(/,/g, '')
  else s = s.replace(',', '.')
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return null
  const v = Math.round(parseFloat(s) * k * 100) / 100
  return v >= 0.01 && v < 1e9 ? v : null
}
