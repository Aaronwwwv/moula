// Two small charts drawn by hand: a line you can scrub, and the race.
import { avatarSrc, esc, shortDay, still } from './kit.js'
import { euros, levelOf } from '../levels.js'
import { history } from '../game.js'
import { play } from '../sound.js'

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

// days: keys, v: cumulative values
export function lineChart(root, days, v, { h = 150 } = {}) {
  const w = root.clientWidth || 320, L = 4, R = 4, T = 26, B = 20
  let lo = Math.min(0, ...v), hi = Math.max(0, ...v); if (hi === lo) hi = lo + 1
  const X = (i) => L + (days.length < 2 ? 0.5 : i / (days.length - 1)) * (w - L - R), Y = (x) => T + (1 - (x - lo) / (hi - lo)) * (h - T - B)
  // money moves in steps: hold the value until the day it changes
  let d = `M${X(0).toFixed(1)} ${Y(v[0]).toFixed(1)}`
  for (let i = 1; i < v.length; i++) if (v[i] !== v[i - 1] || i === v.length - 1) d += `L${X(i - (v[i] !== v[i - 1] ? 1 : 0)).toFixed(1)} ${Y(v[i - 1]).toFixed(1)}L${X(i).toFixed(1)} ${Y(v[i]).toFixed(1)}`
  const mid = Math.floor((days.length - 1) / 2)
  root.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Courbe : ${esc(euros(v[v.length - 1]))} au total">
    <defs><linearGradient id="lcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".38"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    <path d="${d}L${X(v.length - 1)} ${Y(Math.max(lo, 0))}L${X(0)} ${Y(Math.max(lo, 0))}Z" fill="url(#lcg)"/>
    ${lo < 0 ? `<path d="M${L} ${Y(0)}H${w - R}" stroke="var(--line-hi)" stroke-dasharray="2 4"/>` : ''}
    <path d="${d}" fill="none" stroke="var(--accent-hi)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <g class="lc-x">${[[0, 'start'], ...(days.length > 14 ? [[mid, 'middle']] : []), [days.length - 1, 'end']].map(([i, a]) => `<text x="${X(i)}" y="${h - 4}" text-anchor="${days.length < 2 ? 'middle' : a}">${shortDay(days[i])}</text>`).join('')}</g>
    <g class="lc-cur"><path d="M0 ${T - 6}V${h - B}" stroke="var(--line-hi)"/><circle r="5" fill="var(--accent-hi)" stroke="var(--paper)" stroke-width="2"/></g>
    <text class="lc-v" y="14"></text></svg>`
  const cur = root.querySelector('.lc-cur'), lab = root.querySelector('.lc-v')
  const show = (i, moved) => {
    const x = X(i); cur.setAttribute('transform', `translate(${x} 0)`); cur.querySelector('circle').setAttribute('cy', Y(v[i])); cur.querySelector('path').style.opacity = moved ? 1 : 0
    lab.textContent = euros(v[i]) + (moved ? ' · ' + shortDay(days[i]) : ''); lab.setAttribute('x', Math.max(4, Math.min(w - 4, x))); lab.setAttribute('text-anchor', x > w * 0.7 ? 'end' : x < w * 0.3 ? 'start' : 'middle')
  }
  show(v.length - 1)
  root.classList.add('nodrag', 'lc')
  const at = (e) => { const r = root.getBoundingClientRect(); show(Math.max(0, Math.min(v.length - 1, Math.round(((e.clientX - r.left - L) / (w - L - R)) * (v.length - 1)))), true) }
  root.onpointerdown = (e) => { at(e); try { root.setPointerCapture(e.pointerId) } catch { /* gone */ } }
  root.onpointermove = (e) => { if (e.pressure > 0 || e.buttons) at(e) }
  root.onpointerup = root.onpointercancel = () => show(v.length - 1)
}

export function sparkline(v, w = 64, h = 24) {
  if (v.length < 2) v = [0, ...v]
  const lo = Math.min(...v), hi = Math.max(...v), k = hi - lo || 1
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${v.map((x, i) => `${(2 + (i / (v.length - 1)) * (w - 4)).toFixed(1)},${(h - 3 - ((x - lo) / k) * (h - 6)).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}

// ---------- the race: cumulative totals day by day, heads at the tips ----------
export function mountRace(root, players, entries, { from = null, ms = 7000, onEnd } = {}) {
  let { days, series } = history(players, entries, from)
  root.innerHTML = `<div class="race"><div class="race-day"></div><div class="race-rows"></div></div>`
  const dayEl = root.querySelector('.race-day'), rows = root.querySelector('.race-rows')
  if (!days.length) { dayEl.textContent = 'Rien à rejouer'; return { stop() {}, replay() {} } }
  // long stories are resampled so that a race lasts the same time
  if (days.length > 70) { const n = 70, pick = Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * (days.length - 1))); series = series.map((s) => ({ ...s, v: pick.map((i) => s.v[i]) })); days = pick.map((i) => days[i]) }
  series = series.slice(0, 8)
  const RH = Math.min(62, Math.max(44, 330 / series.length)); rows.style.height = RH * series.length + 'px'
  for (const s of series) {
    const e = document.createElement('div'); e.className = 'race-row'; e.style.height = RH - 8 + 'px'
    e.innerHTML = `<div class="race-bar"></div><img alt=""><div class="race-t"><b>${esc(s.player.name)}</b><span></span></div>`
    rows.append(e); s.el = e; s.bar = e.children[0]; s.img = e.children[1]; s.txt = e.querySelector('span'); s.y = null; s.lvl = -1
  }
  let raf = 0, t0 = 0, leader = null
  const frame = (k, dt) => {
    const f = k * (days.length - 1), i = Math.min(days.length - 1, Math.floor(f)), g = f - i, W = rows.clientWidth
    const e = g * g * (3 - 2 * g)
    for (const s of series) { const a = s.v[i], b = s.v[Math.min(days.length - 1, i + 1)]; s.now = a + (b - a) * e }
    const order = [...series].sort((a, b) => b.now - a.now), max = Math.max(1, order[0].now)
    order.forEach((s, n) => {
      const ty = n * RH; s.y = s.y == null || dt == null ? ty : s.y + (ty - s.y) * Math.min(1, dt * 9)
      const bw = Math.max(0, s.now / max) * (W - 150) + 6
      s.el.style.transform = `translateY(${s.y.toFixed(1)}px)`; s.bar.style.width = bw.toFixed(1) + 'px'
      s.img.style.transform = `translateX(${bw.toFixed(1)}px)`; s.el.children[2].style.transform = `translateX(${(bw + 48).toFixed(1)}px)`
      s.txt.textContent = euros(s.now); s.el.classList.toggle('lead', n === 0 && s.now > 0)
      const l = levelOf(s.now); if (l !== s.lvl) { s.lvl = l; s.img.src = avatarSrc(s.player.avatar, l, 3, { crop: 'head' }) }
    })
    if (order[0].now > 0 && order[0] !== leader) { if (leader) play('coin', 5); leader = order[0] }
    dayEl.textContent = shortDay(days[i])
  }
  let last = 0
  const run = (t) => { if (!root.isConnected) return; if (!t0) { t0 = t; last = t } const k = Math.min(1, (t - t0) / ms); frame(k, (t - last) / 1000); last = t; if (k < 1) raf = requestAnimationFrame(run); else settle(t) }
  const settle = (t) => { const s0 = t, f = (n) => { if (!root.isConnected) return; frame(1, (n - last) / 1000); last = n; if (n - s0 < 700) raf = requestAnimationFrame(f); else { play('win'); onEnd?.() } }; raf = requestAnimationFrame(f) }
  const replay = () => { cancelAnimationFrame(raf); t0 = 0; leader = null; if (still()) { frame(1); onEnd?.(); return } frame(0); raf = requestAnimationFrame(run) }
  replay()
  return { replay, stop() { cancelAnimationFrame(raf) } }
}
