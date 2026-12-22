// Small pixel sprites drawn once at load: coins, the sky with its skyline.

function grid(rows, pal, scale) {
  const h = rows.length, w = rows[0].length
  const c = document.createElement('canvas')
  c.width = w * scale; c.height = h * scale
  const ctx = c.getContext('2d')
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = rows[y][x]
    if (k === '.') continue
    ctx.fillStyle = pal[k]
    ctx.fillRect(x * scale, y * scale, scale, scale)
  }
  return c
}

const GOLD = { o: '#3A2A10', h: '#F4DB98', g: '#D9B86E', m: '#B8944F', s: '#8A6A32', d: '#5E4620' }

// side of one coin in a stack (14 x 3)
const EDGE = [
  'oggmmgmmgmmgso',
  'ohmsmmsmmsmmdo',
  'ossdssdssdssdo',
]
// top face of the top coin (14 x 4)
const TOP = [
  '..oooooooooo..',
  '.ohhhggggggso.',
  'ohggmmmmmmggso',
  'ogmmgmmmmmmmdo',
]
// a falling coin seen from the front (6 x 6)
const DROP = [
  '.oooo.',
  'ohhggo',
  'ohgmso',
  'ogmmso',
  'ogssdo',
  '.oooo.',
]

export const sprites = {}

export function buildSprites(scale = 3) {
  sprites.edge = grid(EDGE, GOLD, scale).toDataURL()
  sprites.top = grid(TOP, GOLD, scale).toDataURL()
  sprites.drop = grid(DROP, GOLD, scale).toDataURL()
  sprites.scale = scale
  sprites.coinW = 14 * scale
}

// ---------- sky ----------
// Three stacked low-res canvases: gradient and stars, a blurred pixel sun,
// then the skyline. The sun sits between them so it glows behind the buildings.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const P = 3 // screen pixels per art pixel

export const SKIES = {
  nuit: {
    stops: ['#0A0908', '#120F0B', '#1F190F'],
    stars: 1, streaks: null,
    city: '#16120C', edge: '#221B11', win: ['#6E5A33', '#C9A96A'], winRate: 0.16,
    ground: '#0F0D0A', groundLine: '#2E2A20',
    sun: { x: 0.85, y: 0.26, r: 4, core: '#F0E6CC', mid: '#D8CBA8', glow: '#C9A96A', halo: 12, alpha: 0.5, blur: 3 },
  },
  aube: {
    stops: ['#24122E', '#4E1E3E', '#8E2F3F', '#D24E36', '#F28A45', '#FFC27A'],
    stars: 0.15, streaks: ['#FF9A5C', '#F4704A'],
    city: '#2B1013', edge: '#4D1E1C', win: ['#FF9C5A', '#FFD08A'], winRate: 0.07,
    ground: '#170A0A', groundLine: '#6A2A1E',
    sun: { x: 0.18, y: 0.66, r: 13, core: '#FFF0B8', mid: '#FFC163', glow: '#FF6A36', halo: 34, alpha: 0.85, blur: 4 },
  },
  jour: {
    stops: ['#2A64A8', '#3F7FC0', '#68A2D6', '#9CC8E8', '#CFE6F2'],
    stars: 0, streaks: ['#E8F3FA', '#BFDCEF'],
    city: '#2A3A50', edge: '#3E5270', win: ['#7FA4C8', '#CFE0EE'], winRate: 0.1,
    ground: '#0C1016', groundLine: '#3A4A60',
    sun: { x: 0.84, y: 0.3, r: 6, core: '#FFFDF0', mid: '#FFF1B8', glow: '#FFF6D6', halo: 22, alpha: 0.7, blur: 4 },
  },
  crepuscule: {
    stops: ['#0D0A22', '#21143F', '#3F1D5C', '#6E2A6E', '#B0437A', '#E8707A'],
    stars: 0.55, streaks: ['#C25486', '#8E3A7E'],
    city: '#140A1E', edge: '#2A1640', win: ['#F7C26B', '#FF8FA0'], winRate: 0.12,
    ground: '#0B0710', groundLine: '#3C2456',
    sun: { x: 0.07, y: 0.66, r: 12, core: '#FFD6A8', mid: '#FF8F7A', glow: '#D9488A', halo: 30, alpha: 0.8, blur: 9 },
  },
}

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

const skies = new Map() // painted once per theme, seed and size
export function mountSky(root, themeId = 'nuit', seed = 7, { city: withCity = true, horizon = null } = {}) {
  const th = SKIES[themeId] || SKIES.nuit
  root.innerHTML = '<canvas class="s-bg"></canvas><canvas class="s-sun"></canvas><canvas class="s-city"></canvas>'
  const [bg, sun, city] = root.querySelectorAll('canvas')
  const w = Math.max(40, Math.ceil(root.clientWidth / P))
  const h = Math.max(40, Math.ceil(root.clientHeight / P))
  for (const c of [bg, sun, city]) { c.width = w; c.height = h }
  const base = horizon ? Math.round(h * horizon) : h - 12
  const key = [themeId in SKIES ? themeId : 'nuit', seed, withCity, horizon, w, h].join()
  sun.style.opacity = th.sun.alpha; sun.style.filter = `blur(${th.sun.blur}px)`
  // the pixels are read back only by a sky that twinkles
  const result = (stars) => { const c = bg.getContext('2d'); let px = null; return { ctx: c, stars, w, get base() { return (px ||= c.getImageData(0, 0, w, h)) } } }
  const hit = skies.get(key)
  if (hit) { [bg, sun, city].forEach((c, i) => c.getContext('2d').drawImage(hit.layers[i], 0, 0)); return result(hit.stars) }
  let r = seed
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647)

  // gradient, dithered between quantised levels (gradient ends at the horizon)
  const ctx = bg.getContext('2d')
  const stops = th.stops.map(rgb)
  const L = (stops.length - 1) * 4
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = Math.min(1, y / base)
    const f = t * L, lo = Math.floor(f)
    const lvl = (f - lo > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? lo + 1 : lo) / L
    const g = Math.min(stops.length - 1.0001, lvl * (stops.length - 1)), gi = Math.floor(g), gf = g - gi
    const a = stops[gi], b = stops[gi + 1]
    const i = (y * w + x) * 4
    img.data[i] = a[0] + (b[0] - a[0]) * gf
    img.data[i + 1] = a[1] + (b[1] - a[1]) * gf
    img.data[i + 2] = a[2] + (b[2] - a[2]) * gf
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  // thin cloud streaks, dithered at their ends
  if (th.streaks) {
    for (let k = 0; k < 5; k++) {
      const y = Math.floor(base * (0.35 + rnd() * 0.5))
      const x0 = Math.floor(rnd() * w * 0.8) - 10, len = 18 + Math.floor(rnd() * w * 0.4)
      ctx.fillStyle = th.streaks[k % 2]
      for (let x = x0; x < x0 + len; x++) {
        const edge = Math.min(x - x0, x0 + len - x) / 8
        if (edge >= 1 || (BAYER[(y & 3) * 4 + (x & 3)] / 16) < edge) ctx.fillRect(x, y, 1, 1)
        if (x > x0 + 4 && x < x0 + len - 10 && ((x + y) & 1)) ctx.fillRect(x, y + 1, 1, 1)
      }
    }
  }

  // sun: crisp disc and a dithered halo, softened once by a CSS blur
  const s = th.sun, sc = sun.getContext('2d')
  const cx = Math.floor(w * s.x), cy = Math.floor(base * s.y)
  const [gr, gg, gb] = rgb(s.glow)
  for (let y = cy - s.halo; y <= cy + s.halo; y++) for (let x = cx - s.halo; x <= cx + s.halo; x++) {
    const d = Math.hypot(x - cx, y - cy)
    if (d > s.halo) continue
    const k = 1 - (d - s.r) / (s.halo - s.r)
    if (d > s.r + 2 && k * k * 0.9 < (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) continue
    sc.fillStyle = d <= s.r * 0.6 ? s.core : d <= s.r ? s.mid : `rgb(${gr},${gg},${gb})`
    sc.fillRect(x, y, 1, 1)
  }

  // skyline
  const cc = city.getContext('2d')
  let x = withCity ? 0 : w
  while (x < w) {
    const bw = 5 + Math.floor(rnd() * 9)
    const bh = 8 + Math.floor(rnd() * (h * 0.32))
    cc.fillStyle = th.city; cc.fillRect(x, base - bh, bw, bh + 12)
    cc.fillStyle = th.edge; cc.fillRect(x, base - bh, 1, bh + 12); cc.fillRect(x, base - bh, bw, 1)
    for (let wy = base - bh + 2; wy < base - 1; wy += 3) for (let wx = x + 2; wx < x + bw - 1; wx += 2) {
      if (rnd() < th.winRate) { cc.fillStyle = rnd() < 0.7 ? th.win[0] : th.win[1]; cc.fillRect(wx, wy, 1, 1) }
    }
    if (rnd() < 0.25) { cc.fillStyle = th.city; cc.fillRect(x + Math.floor(bw / 2), base - bh - 3, 1, 3) }
    x += bw + (rnd() < 0.3 ? 1 : 0)
  }
  if (withCity) {
    cc.fillStyle = th.ground; cc.fillRect(0, base, w, h - base)
    cc.fillStyle = th.groundLine; cc.fillRect(0, base, w, 1)
  }

  const stars = []
  const n = Math.floor((w * h / 260) * th.stars)
  for (let i = 0; i < n; i++) stars.push([Math.floor(rnd() * w), Math.floor(rnd() * (base * 0.45)), rnd() * 6.28])
  if (skies.size > 24) skies.clear()
  skies.set(key, { stars, layers: [bg, sun, city].map((c) => { const k = document.createElement('canvas'); k.width = w; k.height = h; k.getContext('2d').drawImage(c, 0, 0); return k }) })
  return result(stars)
}

export function twinkle(sky, t) {
  if (!sky.stars.length) return false
  const { ctx, stars, base, w } = sky
  ctx.putImageData(base, 0, 0)
  ctx.fillStyle = '#F0E6CC'
  // the sky turns: one art pixel to the right every 4 seconds
  const drift = t * 0.00025
  for (const [x, y, ph] of stars) {
    ctx.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 0.0012 + ph))
    ctx.fillRect(Math.floor(x + drift) % w, y, 1, 1)
  }
  ctx.globalAlpha = 1
  return true
}

// ---------- pixel pictograms: reactions, trophies, flame ----------
const PICTO = {
  feu: [['....r.....', '....rr....', '...rrr..r.', '.r.rorr.r.', '.rrroorrr.', 'rrroyoorr.', 'rroyyyoorr', 'rroywyyorr', '.rroywyor.', '..rrooor..'], { r: '#e2482d', o: '#ff8a3c', y: '#ffc94f', w: '#fff3c4' }],
  sous: [['..oooooo..', '.ohhhhggo.', 'ohhggggmmo', 'ohgmhhgmmo', 'ohgmhggmdo', 'oggmhhgmdo', 'oggmhggmdo', 'ogmmhhmddo', '.ommmmddo.', '..oooooo..'], { o: '#3a2a10', h: '#f8e2a0', g: '#dcb964', m: '#b8944f', d: '#7a5c2a' }],
  roi: [['..........', 'y...y...y.', 'yy.yyy.yy.', 'yhyyhyyhy.', 'yhhyhyhhy.', 'yhhhhhhhy.', 'yrhhbhhry.', 'yhhhhhhhy.', 'ddddddddd.', '..........'], { y: '#c9962e', h: '#ffd667', r: '#d23a3a', b: '#3c8fd6', d: '#8a6420' }],
  oeil: [['..........', '..kkkkkk..', '.kwwwwwwk.', 'kwwwbbwwwk', 'kwwbkhbwwk', 'kwwbkkbwwk', 'kwwwbbwwwk', '.kwwwwwwk.', '..kkkkkk..', '..........'], { k: '#1b1a22', w: '#f4efe2', b: '#3c8fd6', h: '#ffffff' }],
  coupe: [['oooooooooooo', 'oyhhyyyyyyso', 'oyhyyyyyyyso', '.oyhyyyyyso.', 'o.oyhyyyso.o', '.oooyhyysooo', '....oyyso...', '.....oso....', '.....oso....', '....oyyso...', '...oddddso..', '...oooooooo.'], { o: '#4a3310', y: '#d9a93e', h: '#ffe9a6', s: '#9a7024', d: '#6d5a3a' }],
  gel: [['..........', '....cc....', '.c..cc..c.', '..c.cc.c..', '...cwwc...', 'ccccwwcccc', '...cwwc...', '..c.cc.c..', '.c..cc..c.', '....cc....'], { c: '#7cc7e8', w: '#eafaff' }],
}
const pictoCache = {}
export function picto(name, scale = 2, dim = false) {
  const k = name + scale + dim
  if (!pictoCache[k]) { const [rows, pal] = PICTO[name]; const p = dim ? Object.fromEntries(Object.keys(pal).map((c, i) => [c, ['#3a3630', '#4a453d', '#575147', '#635c51', '#2f2b26'][i % 5]])) : pal; const w = Math.max(...rows.map((r) => r.length)); pictoCache[k] = grid(rows.map((r) => r.padEnd(w, '.')), p, scale).toDataURL() }
  return pictoCache[k]
}
