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
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

export function paintSky(canvas, seed = 7) {
  const P = 3
  const w = Math.max(40, Math.ceil(canvas.clientWidth / P))
  const h = Math.max(40, Math.ceil(canvas.clientHeight / P))
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  const top = [10, 9, 8], bot = [31, 25, 15]
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = y / h
    const th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16
    // two-tone dither between bands of the gradient
    const bands = 6
    const f = t * bands, lo = Math.floor(f), frac = f - lo
    const k = (frac > th ? lo + 1 : lo) / bands
    const i = (y * w + x) * 4
    img.data[i] = top[0] + (bot[0] - top[0]) * k
    img.data[i + 1] = top[1] + (bot[1] - top[1]) * k
    img.data[i + 2] = top[2] + (bot[2] - top[2]) * k
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  // skyline
  let r = seed
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647)
  const base = h - 12
  let x = 0
  while (x < w) {
    const bw = 5 + Math.floor(rnd() * 9)
    const bh = 8 + Math.floor(rnd() * (h * 0.32))
    ctx.fillStyle = '#16120C'
    ctx.fillRect(x, base - bh, bw, bh + 12)
    ctx.fillStyle = '#1F1910'
    ctx.fillRect(x, base - bh, 1, bh + 12)
    for (let wy = base - bh + 2; wy < base - 1; wy += 3) for (let wx = x + 2; wx < x + bw - 1; wx += 2) {
      if (rnd() < 0.16) { ctx.fillStyle = rnd() < 0.7 ? '#6E5A33' : '#C9A96A'; ctx.fillRect(wx, wy, 1, 1) }
    }
    if (rnd() < 0.25) { ctx.fillStyle = '#16120C'; ctx.fillRect(x + Math.floor(bw / 2), base - bh - 3, 1, 3) }
    x += bw + (rnd() < 0.3 ? 1 : 0)
  }
  // ground
  ctx.fillStyle = '#0F0D0A'; ctx.fillRect(0, base, w, h - base)
  ctx.fillStyle = '#2E2A20'; ctx.fillRect(0, base, w, 1)
  const stars = []
  for (let i = 0; i < Math.floor(w * h / 260); i++) stars.push([Math.floor(rnd() * w), Math.floor(rnd() * (h * 0.5)), rnd() * 6.28])
  return { ctx, w, h, stars, base: ctx.getImageData(0, 0, w, h) }
}

export function twinkle(sky, t) {
  const { ctx, stars, base } = sky
  ctx.putImageData(base, 0, 0)
  ctx.fillStyle = '#F0E6CC'
  for (const [x, y, ph] of stars) {
    ctx.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 0.0012 + ph))
    ctx.fillRect(x, y, 1, 1)
  }
  ctx.globalAlpha = 1
}
