// The city: a scrollable street in pixel art where every player owns a lot.
// The sky (gradient, stars, blurred sun) stays in its own canvases; this module
// draws the skyline, the headquarters, the street and everything that moves.
import { mountSky, twinkle } from '../sprites.js'
import { renderAvatar } from '../avatar.js'
import { hq, LOT, HQ_W, HQ_H, DARK, AMBIENT } from './hq.js'

const STREET = 46 // art pixels under the building line
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const TONES = {
  nuit: { far: '#17130f', mid: '#1f1913', edge: '#2c241a', win: '#8a6c38', walk: ['#3a332b', '#2c2620', '#4a4238'], road: ['#1a1714', '#13110f'], dash: '#6b5a38', fog: 'rgba(201,169,106,0.06)' },
  aube: { far: '#7a2f37', mid: '#4a1c26', edge: '#6b2b30', win: '#ffb56e', walk: ['#8a5a4c', '#6b4038', '#b07a62'], road: ['#3a2224', '#2c191c'], dash: '#d99a68', fog: 'rgba(255,150,90,0.14)' },
  jour: { far: '#8fb2cf', mid: '#5f80a0', edge: '#7c9dbb', win: '#d6e8f4', walk: ['#a8adb4', '#888e97', '#c9ced4'], road: ['#4d535c', '#40454d'], dash: '#e8e4d4', fog: 'rgba(255,255,255,0.12)' },
  crepuscule: { far: '#3c1c52', mid: '#24123a', edge: '#3a1f58', win: '#f7b267', walk: ['#4a3560', '#362648', '#66498a'], road: ['#1c1230', '#140c24'], dash: '#8f6bb8', fog: 'rgba(20,241,149,0.05)' },
}

function rng(seed) { let r = (seed % 2147483646) + 1; return () => ((r = (r * 16807) % 2147483647) / 2147483647) }
export function seedOf(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 99991; return h }

// a strip of buildings used as a parallax layer
function skyline(w, h, seed, fill, edge, winColor, rate, minH, maxH) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d'), rnd = rng(seed)
  let at = 0
  while (at < w) {
    const bw = 9 + Math.floor(rnd() * 16), bh = Math.floor(minH + rnd() * (maxH - minH))
    x.fillStyle = fill; x.fillRect(at, h - bh, bw, bh)
    const kind = rnd()
    if (kind < 0.25) { x.fillRect(at + 2, h - bh - 4, bw - 4, 4); x.fillRect(at + (bw >> 1), h - bh - 10, 1, 7) } else if (kind < 0.4) { x.fillRect(at + 2, h - bh - 5, 4, 5) } else if (kind < 0.5) for (let i = 0; i < bw / 2; i++) x.fillRect(at + i, h - bh - i, bw - i * 2, 1)
    x.fillStyle = edge; x.fillRect(at, h - bh, 1, bh); x.fillRect(at, h - bh, bw, 1)
    x.fillStyle = winColor
    for (let yy = h - bh + 3; yy < h - 2; yy += 4) for (let xx = at + 2; xx < at + bw - 2; xx += 3) if (rnd() < rate) x.fillRect(xx, yy, 1, 2)
    at += bw + (rnd() < 0.3 ? 2 : 0)
  }
  return c
}

const COIN = { o: '#3a2a10', h: '#f8e2a0', g: '#dcb964', m: '#b8944f', d: '#7a5c2a' }
function drawPile(x, cx, y, n) {
  // up to three stacks: the middle one rises first
  const cols = [[0, 0.5], [-10, 0.3], [10, 0.2]]
  for (const [dx, share] of [cols[1], cols[2], cols[0]]) {
    const k = Math.round(n * share); if (!k) continue
    for (let i = 0; i < k; i++) {
      const yy = y - 3 - i * 2, xx = cx + dx - 5 + (i * 7 + dx) % 2
      x.fillStyle = COIN.o; x.fillRect(xx - 1, yy, 12, 3)
      x.fillStyle = COIN.m; x.fillRect(xx, yy, 10, 2)
      x.fillStyle = COIN.g; x.fillRect(xx, yy, 6, 2); x.fillStyle = COIN.h; x.fillRect(xx + 1, yy, 2, 2)
      x.fillStyle = COIN.d; x.fillRect(xx + 5, yy, 1, 2); x.fillRect(xx + 8, yy, 1, 2)
      if (i === k - 1) { x.fillStyle = COIN.o; x.fillRect(xx, yy - 2, 10, 2); x.fillStyle = COIN.g; x.fillRect(xx + 1, yy - 1, 8, 1); x.fillStyle = COIN.h; x.fillRect(xx + 2, yy - 1, 4, 1) }
    }
  }
}

export function pile(x, cx, y, n, z) {
  const c = document.createElement('canvas'); c.width = 36; c.height = 40; drawPile(c.getContext('2d'), 18, 38, n)
  x.drawImage(c, cx - 4 * z, y - 38 * z, 36 * z, 40 * z)
}

const CARS = [['#b3382f', '#7a231d'], ['#d9d4c6', '#9b968a'], ['#2f5d8a', '#1d3c5c'], ['#1f1f24', '#0f0f12'], ['#c9a23c', '#8a6c22']]
function drawCar(x, cx, y, dir, [c, d], dark) {
  const f = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(dir > 0 ? cx + a : cx + 30 - a - w, y - b - h, w, h) }
  f(0, 3, 30, 6, c); f(0, 3, 30, 2, d); f(6, 9, 16, 5, c); f(8, 9, 6, 4, '#1b2430'); f(15, 9, 5, 4, '#26364a'); f(6, 13, 15, 1, '#ffffff33')
  for (const w of [4, 21]) { f(w, 0, 6, 6, '#0c0c0e'); f(w + 2, 2, 2, 2, '#8b8d94') }
  f(29, 5, 1, 2, '#fff3c0'); f(0, 5, 1, 2, '#ff5040')
  if (dark > 0.5) { for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(255,236,170,${(0.26 * (1 - i / 18)).toFixed(3)})`; const h = 1 + i / 3; x.fillRect(dir > 0 ? cx + 30 + i : cx - 1 - i, y - 6, 1, h) } }
}

// players: [{ id, name, avatar, rank, t, lights, share (0..1 of the best), me, place, sad }]
export function mountCity(root, { theme, onTap, onMove, zoom = 2 } = {}) {
  const PX = zoom // screen pixels per art pixel
  root.innerHTML = '<div class="sky" aria-hidden="true"></div><canvas class="city-cv" aria-hidden="true"></canvas><div class="city-tags"></div>'
  const skyEl = root.querySelector('.sky'), cv = root.querySelector('.city-cv'), tags = root.querySelector('.city-tags')
  const ctx = cv.getContext('2d')
  let W = 0, H = 0, ground = 0, fog = null, sky, far, mid, players = [], cam = 0, vel = 0, target = null, pace = 1, raf = 0, last = 0, acc = 0, drag = null
  let th = TONES[theme] || TONES.nuit, dark = DARK[theme] ?? 1
  const parts = [], heights = new Map(), shake = { t: 0 }
  const month = new Date().getMonth(), winter = month === 11 || month <= 1
  const flakes = winter ? Array.from({ length: 46 }, () => [Math.random(), Math.random(), 0.35 + Math.random() * 0.8, Math.random() * 6]) : []
  let cars = [], nextCar = 1500
  const still = reduceMotion()

  function resize() {
    const w = Math.max(80, Math.round(root.clientWidth / PX)), h = Math.max(120, Math.round(root.clientHeight / PX))
    if (w === W && h === H) return
    W = w; H = h; cv.width = W; cv.height = H; ground = H - STREET
    sky = mountSky(skyEl, theme, 7, { city: false, horizon: (ground / H) })
    fog = ctx.createLinearGradient(0, ground * 0.35, 0, ground); fog.addColorStop(0, th.fog.replace(/[\d.]+\)$/, '0)')); fog.addColorStop(1, th.fog.replace(/[\d.]+\)$/, (m) => parseFloat(m) * 2.4 + ')'))
    const span = Math.max(W * 1.6, W + players.length * LOT * 0.5)
    far = skyline(Math.ceil(span), Math.round(H * 0.42), 21, th.far, th.far, th.win, theme === 'jour' ? 0.04 : 0.05, H * 0.16, H * 0.4)
    mid = skyline(Math.ceil(span), Math.round(H * 0.34), 5, th.mid, th.edge, th.win, theme === 'jour' ? 0.12 : 0.14, H * 0.08, H * 0.3)
  }
  const worldW = () => Math.max(W, players.length * LOT + 24)
  const lotX = (i) => (worldW() - players.length * LOT) / 2 + i * LOT + LOT / 2
  const clamp = (v) => Math.max(0, Math.min(worldW() - W, v))
  const camFor = (i) => clamp(lotX(i) - W / 2)

  function set(list) {
    players = list.map((p) => ({ ...p, seed: seedOf(p.id) }))
    W = 0; resize()
    tags.innerHTML = ''
    for (const p of players) {
      const b = document.createElement('button')
      b.className = 'ctag' + (p.me ? ' me' : '') + (p.place === 1 && p.share > 0 ? ' first' : '')
      b.dataset.pid = p.id
      b.innerHTML = '<i></i><b></b><span></span>'
      b.children[0].textContent = p.place; b.children[1].textContent = p.name; b.children[2].textContent = p.label
      tags.append(b); p.el = b
    }
    place(); draw(performance.now()); kick()
  }

  function place() {
    players.forEach((p, i) => { p.x = lotX(i); p.el.style.transform = `translate(${Math.round((p.x - cam) * PX)}px,0) translateX(-50%)` })
  }

  function coinsOf(p) { return p.share > 0 ? Math.max(2, Math.round(p.share * 26)) : 0 }

  function drawLot(p, t) {
    const x0 = Math.round(p.x - cam)
    if (x0 < -70 || x0 > W + 70) return
    const b = hq(p.rank, p.t, { theme, seed: p.seed, lights: p.lights })
    let dy = 0
    if (p.rise != null) { dy = Math.round((1 - p.rise) * b.top) }
    const ox = x0 - HQ_W / 2 + (p.jolt > 0 ? Math.round(Math.sin(t * 0.09) * p.jolt * 2) : 0)
    const at = (x, y) => [x0 + x, ground - y]
    // search beams behind the tower
    if (b.beams && dark > 0.4) for (const [k, [bx, by]] of b.beams.entries()) {
      const a = (k ? 1 : -1) * (0.28 + Math.sin(t * 0.0004 + k * 2) * 0.22), [sx, sy] = at(bx, by)
      ctx.globalAlpha = 0.1 * dark; ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.sin(a - 0.06) * 180, sy - Math.cos(a - 0.06) * 180); ctx.lineTo(sx + Math.sin(a + 0.06) * 180, sy - Math.cos(a + 0.06) * 180); ctx.fill(); ctx.globalAlpha = 1
    }
    if (b.dragon) dragonBody(x0, b, t, false)
    if (dy < b.top) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, ground); ctx.clip(); ctx.drawImage(b.img, ox, ground - HQ_H + dy); ctx.restore() }
    if (dy) return
    // moving details
    if (b.fire) { const [fx, fy] = at(...b.fire); for (let i = 0; i < 4; i++) { const h = 3 + Math.floor((Math.sin(t * 0.012 + i * 2) + 1) * 2.5); ctx.fillStyle = ['#ff6a2a', '#ff9a3c', '#ffd36b', '#ff7a2c'][i]; ctx.fillRect(Math.round(fx - 3 + i * 1.7), fy - h, 2, h) } glow(fx, fy - 2, 17, '255,150,60', 0.2 * dark) }
    if (b.bulbs) for (const [i, [bx, by]] of b.bulbs.entries()) { const [sx, sy] = at(bx, by); const on = (Math.floor(t / 600) + i) % 5 !== 0; ctx.fillStyle = on ? ['#ffe08a', '#ff8f70', '#8fe0c0'][i % 3] : '#5a4a3a'; ctx.fillRect(sx, sy, 2, 2) }
    if (b.neon) { const n = b.neon, flick = Math.sin(t * 0.003 + p.seed) > -0.92; for (let i = 0; i < 4; i++) { const [sx, sy] = at(n.x, n.y + i * 6); ctx.fillStyle = flick ? (i % 2 ? '#7ff0ff' : n.c) : '#4a2a34'; ctx.fillRect(sx, sy - 4, 4, 1); ctx.fillRect(sx, sy, 4, 1); ctx.fillRect(sx + (i % 2 ? 3 : 0), sy - 4, 1, 5) } if (flick) glow(at(n.x + 2, 0)[0], ground - n.y - 12, 20, '255,95,126', 0.1 * dark) }
    if (b.beacon) { const [sx, sy] = at(...b.beacon); const on = Math.floor(t / 900 + p.seed) % 2; ctx.fillStyle = on ? '#ff4a3a' : '#5a1a18'; ctx.fillRect(sx, sy, 2, 2); if (on) glow(sx + 1, sy, 8, '255,70,50', 0.25 * dark) }
    if (b.smoke && Math.random() < 0.05) { const [sx, sy] = at(...b.smoke); parts.push({ x: sx + cam, y: sy, vx: 3 + Math.random() * 3, vy: -9, life: 2.4, max: 2.4, c: '210,205,200', s: 2, smoke: true }) }
    if (b.heli) heli(x0, b, t)
    if (b.orb) { const [sx, sy] = at(...b.orb); glow(sx, sy, 24 + Math.sin(t * 0.002) * 3, '255,236,170', 0.3) }
    if (b.clouds) { for (let i = 0; i < 9; i++) { const cx = x0 - 46 + i * 11 + Math.sin(t * 0.0005 + i) * 3, cy = ground - 17 - ((i * 7) % 6), r = 7 + (i * 5) % 4; puff(cx, cy, r, theme) } dragonBody(x0, b, t, true) }
  }

  function glow(x, y, r, rgb, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2) }
  function puff(x, y, r) {
    const day = theme === 'jour'
    const c = { nuit: ['#a39a8c', '#6f675c'], aube: ['#ffd9bd', '#d9826e'], jour: ['#ffffff', '#c6d8e6'], crepuscule: ['#c9a8dc', '#7a5599'] }[theme]
    x = Math.round(x); y = Math.round(y)
    for (let j = -r; j <= r * 0.6; j++) { const w = Math.floor(Math.sqrt(r * r - j * j)); ctx.fillStyle = j > r * 0.1 ? c[1] : c[0]; ctx.globalAlpha = day ? 0.95 : 0.9; ctx.fillRect(x - w, y + j, w * 2, 1) }
    ctx.globalAlpha = 1
  }
  function heli(x0, b, t) {
    // lifts off, circles and lands: 24 s
    const k = (t / 24000 + 0.1) % 1; let hx = 0, hy = 0
    if (k > 0.45) { const u = (k - 0.45) / 0.55, e = Math.sin(u * Math.PI); hy = e * 20; hx = Math.sin(u * Math.PI * 2) * 40 }
    const x = Math.round(x0 + hx), y = Math.round(ground - b.heli[1] - hy), f = (a, c, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x + a, y - c - h, w, h) }
    f(-7, 2, 12, 6, '#20242c'); f(-6, 7, 9, 1, '#4b5563'); f(-6, 4, 4, 3, '#7fb2cf'); f(5, 5, 10, 2, '#20242c'); f(14, 5, 2, 4, '#20242c'); f(-7, 0, 13, 1, '#5b6370'); f(-4, 1, 1, 1, '#5b6370'); f(2, 1, 1, 1, '#5b6370'); f(-1, 8, 1, 2, '#5b6370')
    const w = hy > 0.5 ? (Math.floor(t / 40) % 2 ? 22 : 8) : 22; f(-1 - w / 2, 10, w, 1, '#aab2be'); if (Math.floor(t / 500) % 2) f(-7, 3, 1, 1, '#ff5040')
  }
  // a dragon winding around the palace: back half first, front half after
  function dragonBody(x0, b, t, front) {
    const n = 54, span = b.dragon.y1 - b.dragon.y0
    for (let i = n; i >= 0; i--) {
      const u = i / n, a = t * 0.0007 - u * 11, z = Math.cos(a)
      if ((z > 0) !== front) continue
      const y = b.dragon.y1 - u * span + Math.sin(t * 0.001 + i * 0.3) * 1.5, r = 24 + u * 10
      const x = Math.round(x0 + Math.sin(a) * r), yy = Math.round(ground - y), s = i === 0 ? 5 : Math.max(2, Math.round(4.4 - u * 2.6))
      ctx.fillStyle = front ? '#2fd49a' : '#167058'; ctx.fillRect(x - s, yy - s, s * 2, s * 2)
      ctx.fillStyle = front ? '#ffe29a' : '#8a6c32'; ctx.fillRect(x - s + 1, yy + s - 2, s * 2 - 2, 1)
      if (i % 3 === 0) { ctx.fillStyle = front ? '#ff7a4a' : '#8a3a24'; ctx.fillRect(x - 1, yy - s - 2, 2, 2) }
      if (i === 0) {
        const d = Math.cos(a) * (front ? 1 : -1) > 0 ? 1 : -1
        ctx.fillStyle = front ? '#35e0a4' : '#167058'; ctx.fillRect(x + (d > 0 ? 2 : -9), yy - 2, 7, 4)
        ctx.fillStyle = '#ffe29a'; ctx.fillRect(x - 3 * d, yy - 9, 1, 4); ctx.fillRect(x - 6 * d, yy - 8, 1, 4)
        ctx.fillStyle = '#fff'; ctx.fillRect(x + d * 2, yy - 3, 2, 2); ctx.fillStyle = '#c2202a'; ctx.fillRect(x + d * 3, yy - 3, 1, 1)
        ctx.fillStyle = '#ffd36b'; ctx.fillRect(x + d * 8, yy - 1 + Math.round(Math.sin(t * 0.006)), 5, 1)
      }
    }
  }

  function lamp(x, y) {
    const c = AMBIENT[theme][1]
    ctx.fillStyle = '#17141a'; ctx.fillRect(x, y - 40, 2, 40); ctx.fillRect(x - 1, y - 3, 4, 3); ctx.fillRect(x, y - 41, 9, 1); ctx.fillStyle = c; ctx.fillRect(x, y - 38, 1, 34)
    ctx.fillStyle = '#17141a'; ctx.fillRect(x + 6, y - 40, 6, 2); ctx.fillStyle = dark > 0.4 ? '#fff0bd' : '#d9dde2'; ctx.fillRect(x + 7, y - 38, 4, 1)
    if (dark > 0.4) { ctx.globalAlpha = 0.13 * dark; ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.moveTo(x + 7, y - 37); ctx.lineTo(x + 11, y - 37); ctx.lineTo(x + 24, y + 2); ctx.lineTo(x - 6, y + 2); ctx.fill(); ctx.globalAlpha = 1 }
  }

  function drawAvatar(p, t) {
    const x = Math.round(p.x - cam) - 22, y = ground + 13
    if (x < -40 || x > W + 40) return
    const hop = p.hop > 0 ? Math.round(Math.abs(Math.sin(p.hop * 9)) * 7 * p.hop) : 0
    const bob = Math.floor(t / 650 + p.seed) % 2
    const img = renderAvatar(p.avatar, p.rank, 1, { blink: Math.floor(t / 150 + p.seed * 3) % 29 === 0 })
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(x + 4, y - 1, 14, 2); ctx.fillRect(x + 6, y + 1, 10, 1)
    if (p.place === 1 && p.share > 0) glow(x + 11, y - 16, 26, '255,214,120', 0.2)
    ctx.drawImage(img, x, y - img.height + 1 - hop - bob)
    // the pile next to them
    drawPile(ctx, x + 40, y + 1, Math.round(coinsOf(p) * (p.fill ?? 1)))
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H)
    if (shake.t > 0) ctx.translate(Math.round((Math.random() - 0.5) * 4 * shake.t), Math.round((Math.random() - 0.5) * 4 * shake.t))
    ctx.drawImage(far, -Math.round(cam * 0.18), ground - far.height + 2)
    ctx.fillStyle = fog; ctx.fillRect(0, 0, W, ground)
    ctx.drawImage(mid, -Math.round(cam * 0.4) - 20, ground - mid.height + 2)
    for (const p of players) drawLot(p, t)
    // pavement, kerb, road
    ctx.fillStyle = th.walk[0]; ctx.fillRect(0, ground, W, 19); ctx.fillStyle = th.walk[2]; ctx.fillRect(0, ground, W, 1)
    ctx.fillStyle = th.walk[1]
    const o = Math.round(cam) % 16; for (let i = -1; i < W / 16 + 1; i++) { ctx.fillRect(i * 16 - o, ground + 1, 1, 7); ctx.fillRect(i * 16 + 8 - o, ground + 9, 1, 7) } ctx.fillRect(0, ground + 8, W, 1)
    ctx.fillStyle = th.walk[2]; ctx.fillRect(0, ground + 16, W, 1); ctx.fillStyle = th.walk[1]; ctx.fillRect(0, ground + 17, W, 2)
    ctx.fillStyle = th.road[0]; ctx.fillRect(0, ground + 19, W, STREET - 19); ctx.fillStyle = th.road[1]; ctx.fillRect(0, ground + 19, W, 2)
    if (winter) { ctx.fillStyle = theme === 'jour' ? '#eef4f8' : AMBIENT[theme][0]; for (let i = -1; i < W / 23 + 1; i++) { const sx = i * 23 - Math.round(cam) % 23; ctx.fillRect(sx, ground + 15, 11 + (i * 5 & 7), 1); ctx.fillRect(sx + 3, ground + 14, 5, 1) } }
    // reflection of the lights on the road
    for (let i = 0; i < players.length; i++) { const lx = Math.round(p0(i) - cam); if (lx > -30 && lx < W + 30) lamp(lx, ground + 12) }
    if (players.length) { const lx = Math.round(lotX(players.length - 1) + LOT / 2 - 6 - cam); if (lx < W + 30) lamp(lx, ground + 12) }
    for (const p of players) drawAvatar(p, t)
    for (const c of cars) drawCar(ctx, Math.round(c.x - cam), ground + 30, c.d, c.c, dark)
    // particles
    for (const q of parts) {
      const a = Math.max(0, q.life / q.max)
      if (q.coin) { const w = Math.max(1, Math.round(Math.abs(Math.sin(q.r)) * 5)); const x = Math.round(q.x - cam), y = Math.round(q.y); ctx.fillStyle = COIN.o; ctx.fillRect(x - w / 2 - 1, y - 3, w + 2, 7); ctx.fillStyle = COIN.g; ctx.fillRect(x - w / 2, y - 2, w, 5); ctx.fillStyle = COIN.h; ctx.fillRect(x - w / 2, y - 2, Math.max(1, w / 2), 2) } else { const s = q.smoke ? q.s + (1 - a) * 3 : q.s; ctx.fillStyle = `rgba(${q.c},${(a * (q.smoke ? 0.28 : 1)).toFixed(2)})`; ctx.fillRect(Math.round(q.x - cam - s / 2), Math.round(q.y - s / 2), s, s) }
    }
    if (winter) { ctx.fillStyle = theme === 'jour' ? '#ffffff' : '#e6e2da'; for (const f of flakes) { const x = ((f[0] * W + Math.sin(t * 0.0006 + f[3]) * 7 - cam * f[2] * 0.6) % W + W) % W, y = (f[1] * H + t * 0.014 * f[2]) % H; ctx.globalAlpha = 0.35 + f[2] * 0.45; ctx.fillRect(Math.round(x), Math.round(y), f[2] > 0.95 ? 2 : 1, f[2] > 0.95 ? 2 : 1) } ctx.globalAlpha = 1 }
  }
  const p0 = (i) => lotX(i) - LOT / 2 - 5

  function step(dt, t) {
    if (target != null) { const d = target - cam; cam += pace < 1 ? Math.sign(d) * Math.min(Math.abs(d), dt * 150 * pace) : d * (1 - Math.exp(-dt * 4.2)); if (Math.abs(d) < 0.4) { cam = target; target = null } } else if (!drag && Math.abs(vel) > 1) { cam = clamp(cam + vel * dt); vel *= Math.exp(-dt * 3.4) }
    nextCar -= dt * 1000
    if (nextCar < 0) { const d = Math.random() < 0.5 ? 1 : -1; if (cars.length < 2) cars.push({ d, x: d > 0 ? cam - 40 : cam + W + 40, v: 34 + Math.random() * 26, c: CARS[Math.floor(Math.random() * CARS.length)] }); nextCar = 3500 + Math.random() * 6500 }
    for (const c of cars) c.x += c.v * c.d * dt
    cars = cars.filter((c) => c.x > cam - 90 && c.x < cam + W + 90)
    for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.coin) { q.vy += 420 * dt; q.r += dt * 11; if (q.y > q.floor && q.vy > 0) { q.y = q.floor; q.vy *= -0.38; q.vx *= 0.6; if (Math.abs(q.vy) < 24) q.life = Math.min(q.life, 0.12) } } else if (!q.smoke) q.vy += 90 * dt }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1)
    for (const p of players) {
      if (p.hop > 0) p.hop = Math.max(0, p.hop - dt * 0.8)
      if (p.jolt > 0) p.jolt = Math.max(0, p.jolt - dt * 1.6)
      if (p.rise != null) { p.rise = Math.min(1, p.rise + dt * 0.8); if (Math.random() < 0.7) dust(p); if (p.rise >= 1) { p.rise = null; p.jolt = 1; shake.t = still ? 0 : 0.7 } }
      if (p.fill != null && p.fill < 1) p.fill = Math.min(1, p.fill + dt * 1.1)
    }
    if (shake.t > 0) shake.t = Math.max(0, shake.t - dt * 2.4)
  }
  function dust(p, n = 2) { for (let i = 0; i < n; i++) parts.push({ x: p.x + (Math.random() - 0.5) * 66, y: ground - Math.random() * 6, vx: (Math.random() - 0.5) * 40, vy: -14 - Math.random() * 20, life: 0.9, max: 0.9, c: '190,178,160', s: 3, smoke: true }) }

  function loop(t) {
    raf = 0
    if (!root.isConnected) return
    if (document.hidden || !visible) return
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; acc += dt
    step(dt, t)
    if (acc >= 0.03 || target != null || drag || Math.abs(vel) > 1) { acc = 0; twinkle(sky, t); draw(t); place(); onMove?.(cam) }
    if (!still || target != null || drag || parts.length) raf = requestAnimationFrame(loop)
  }
  function kick() { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(loop) } }
  let visible = true
  const io = new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) kick() }); io.observe(root)
  const onVis = () => { if (!document.hidden) kick() }
  document.addEventListener('visibilitychange', onVis)
  const ro = new ResizeObserver(() => { if (Math.round(root.clientWidth / PX) !== W || Math.round(root.clientHeight / PX) !== H) { resize(); cam = clamp(cam); draw(performance.now()); place() } }); ro.observe(root)

  // drag along the street with inertia, tap to open a player
  root.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { x: e.clientX, cam, lx: e.clientX, lt: performance.now(), moved: false, id: e.pointerId }; vel = 0; target = null; kick() })
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x
    if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; try { root.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } }
    if (!drag.moved) return
    let c = drag.cam - dx / PX; const m = worldW() - W
    if (c < 0) c *= 0.3; else if (c > m) c = m + (c - m) * 0.3
    cam = c
    const now = performance.now(); if (now > drag.lt) vel = vel * 0.6 + (-(e.clientX - drag.lx) / PX / ((now - drag.lt) / 1000)) * 0.4
    drag.lx = e.clientX; drag.lt = now
  })
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const d = drag; drag = null
    if (performance.now() - d.lt > 90) vel = 0
    if (cam !== clamp(cam)) target = clamp(cam)
    if (!d.moved && e.type === 'pointerup') {
      const r = root.getBoundingClientRect(), wx = (e.clientX - r.left) / PX + cam
      const p = players.find((q) => Math.abs(q.x - wx) < LOT / 2)
      if (p && !e.target.closest('.ctag')) { p.hop = 0.8; onTap?.(p.id) }
    }
    kick()
  }
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up)
  tags.addEventListener('click', (e) => { const b = e.target.closest('.ctag'); if (b) onTap?.(b.dataset.pid) })

  return {
    set,
    // glide to a player; from the far end on first view
    focus(id, now, speed = 1) { pace = speed; const i = players.findIndex((p) => p.id === id); if (i < 0) return; if (now || still) { cam = camFor(i); place(); draw(performance.now()) } else target = camFor(i); kick() },
    start(at) { cam = clamp(at === 'end' ? worldW() : 0); place() },
    get cam() { return cam }, set cam(v) { cam = clamp(v); place() },
    // coins rain on a pile, the owner jumps
    rain(id, amount) {
      const p = players.find((q) => q.id === id); if (!p) return
      p.hop = 1; p.jolt = 0.5
      if (amount > 0) { p.fill = 0; const n = Math.min(40, 8 + Math.round(Math.log10(amount + 1) * 9)); for (let i = 0; i < n; i++) parts.push({ coin: true, x: p.x + 18 + (Math.random() - 0.5) * 36, y: -10 - i * 9 - Math.random() * 20, vx: (Math.random() - 0.5) * 16, vy: 60, r: Math.random() * 6, floor: ground + 10, life: 3.2, max: 3.2 }) } else for (let i = 0; i < 10; i++) parts.push({ x: p.x + 18, y: ground, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 40, life: 0.8, max: 0.8, c: '217,138,122', s: 2 })
      kick()
    },
    // the new headquarters rises out of the ground
    rise(id) { const p = players.find((q) => q.id === id); if (!p) return; p.rise = 0; kick() },
    destroy() { cancelAnimationFrame(raf); raf = 0; io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis) },
  }
}

// a still picture of one headquarters with its owner, for sheets and cards
export function hqStill(rank, t, { theme = 'nuit', seed = 1, lights = 12, avatar = null, w = HQ_W, h = null } = {}) {
  const b = hq(rank, t, { theme, seed, lights })
  const H = h || Math.min(HQ_H, b.top + 12)
  const c = document.createElement('canvas'); c.width = w; c.height = H + (avatar ? 6 : 0)
  const x = c.getContext('2d')
  x.drawImage(b.img, Math.round(w / 2 - HQ_W / 2), H - HQ_H)
  if (avatar) { const a = renderAvatar(avatar, rank, 1); x.drawImage(a, Math.round(w / 2 - 32), c.height - a.height) }
  return c
}
