// Pixel art avatar renderer. Every avatar is a 20 x 32 art-pixel grid,
// drawn layer by layer into a buffer, then outlined and scaled with no smoothing.
// Rendered canvases are cached by config + level + frame.

const W = 20
const H = 32
const PAD = 1 // room for the outline
const OUTLINE = '#0B0907'

// [base, shadow, highlight]
export const OPTIONS = {
  skin: [
    { id: 'blanche', label: 'Blanche', c: ['#F3CDAE', '#DDAE8B', '#FBE0C8'] },
    { id: 'metisse', label: 'Métisse', c: ['#C48A5E', '#A46E47', '#D9A37A'] },
    { id: 'noire', label: 'Noire', c: ['#7A4C31', '#5E3922', '#93613F'] },
  ],
  hairColor: [
    { id: 'noir', label: 'Noirs', c: ['#26201C', '#15110E', '#3D3530'] },
    { id: 'brun', label: 'Bruns', c: ['#5B3A22', '#3F2716', '#7A5433'] },
    { id: 'blond', label: 'Blonds', c: ['#D6AE5A', '#B08938', '#EDCF8C'] },
  ],
  hair: [
    { id: 'court', label: 'Court' },
    { id: 'boucles', label: 'Bouclés' },
    { id: 'degrade', label: 'Dégradé' },
    { id: 'milong', label: 'Mi-long' },
    { id: 'rase', label: 'Rasé' },
  ],
  beard: [
    { id: 'aucune', label: 'Aucune' },
    { id: 'bouc', label: 'Bouc' },
    { id: 'courte', label: 'Courte' },
  ],
  top: [
    { id: 'denimtears', label: 'Denim Tears' },
    { id: 'nike', label: 'Sweat Nike' },
    { id: 'manteau', label: 'Manteau' },
    { id: 'costard', label: 'Costard' },
    { id: 'chemise', label: 'Chemise' },
    { id: 'polo', label: 'Polo' },
  ],
  bottom: [
    { id: 'classe', label: 'Classe' },
    { id: 'jogging', label: 'Jogging' },
    { id: 'jean', label: 'Jean' },
  ],
  shoes: [
    { id: 'ralph', label: 'Ralph Lauren' },
    { id: 'nike', label: 'Nike' },
    { id: 'jordan', label: 'Jordan' },
    { id: 'costume', label: 'Costume' },
  ],
}

export const CATEGORIES = [
  { key: 'skin', label: 'Peau' },
  { key: 'hairColor', label: 'Cheveux' },
  { key: 'hair', label: 'Coupe' },
  { key: 'beard', label: 'Barbe' },
  { key: 'top', label: 'Haut' },
  { key: 'bottom', label: 'Bas' },
  { key: 'shoes', label: 'Pompes' },
]

export const DEFAULT_AVATAR = {
  skin: 'metisse', hairColor: 'noir', hair: 'boucles', beard: 'bouc',
  top: 'denimtears', bottom: 'jean', shoes: 'jordan',
}

export function randomAvatar() {
  const a = {}
  for (const k of Object.keys(OPTIONS)) {
    const list = OPTIONS[k]
    a[k] = list[Math.floor(Math.random() * list.length)].id
  }
  return a
}

export function normalize(cfg) {
  const out = { ...DEFAULT_AVATAR }
  if (cfg && typeof cfg === 'object') {
    for (const k of Object.keys(OPTIONS)) {
      if (OPTIONS[k].some((o) => o.id === cfg[k])) out[k] = cfg[k]
    }
  }
  return out
}

const pick = (k, id) => (OPTIONS[k].find((o) => o.id === id) || OPTIONS[k][0])

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t)
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t)
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t)
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)
}

// ---------- buffer helpers ----------
function buffer() { return new Array(W * H).fill(null) }
function px(b, x, y, c) { if (x >= 0 && x < W && y >= 0 && y < H) b[y * W + x] = c }
function rect(b, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(b, x + i, y + j, c) }
// light from the top left: left column lit, right column and bottom row in shadow
function shaded(b, x, y, w, h, [base, shadow, hi]) {
  rect(b, x, y, w, h, base)
  for (let j = 0; j < h - 1; j++) px(b, x, y + j, hi)
  for (let j = 0; j < h; j++) px(b, x + w - 1, y + j, shadow)
  for (let i = 0; i < w; i++) px(b, x + i, y + h - 1, shadow)
}

// ---------- layers ----------
function drawBottom(b, id) {
  const pal = {
    classe: ['#3A3A41', '#24242A', '#4F4F57'],
    jogging: ['#7E8088', '#5E6068', '#9A9CA3'],
    jean: ['#3B5B8D', '#2A4269', '#5578AC'],
  }[id]
  shaded(b, 6, 22, 8, 2, pal)
  shaded(b, 6, 24, 3, 4, pal)
  shaded(b, 11, 24, 3, 4, pal)
  if (id === 'classe') { px(b, 7, 25, '#5C5C65'); px(b, 12, 25, '#5C5C65'); px(b, 7, 26, '#5C5C65'); px(b, 12, 26, '#5C5C65') }
  if (id === 'jogging') {
    for (let y = 22; y < 27; y++) { px(b, 6, y, '#E9E6DE'); px(b, 13, y, '#E9E6DE') }
    rect(b, 6, 27, 3, 1, '#4C4E55'); rect(b, 11, 27, 3, 1, '#4C4E55')
  }
  if (id === 'jean') { px(b, 9, 22, '#C9A96A'); px(b, 10, 23, '#2A4269'); px(b, 8, 26, '#6A8BBE'); px(b, 12, 25, '#6A8BBE') }
}

function drawShoes(b, id) {
  const L = [5, 28], R = [11, 28]
  if (id === 'jordan') {
    for (const [x] of [L, R]) {
      rect(b, x, 27, 4, 1, '#B3212E')
      rect(b, x, 28, 4, 1, '#F1EEE6'); px(b, x + 1, 28, '#B3212E')
      rect(b, x, 29, 4, 1, '#1A1A1D')
      px(b, x + 3, 27, '#1A1A1D')
    }
    return
  }
  const pal = {
    ralph: { up: '#F1EEE6', sole: '#C9C3B4', mark: '#1F2C4A' },
    nike: { up: '#F4F2EC', sole: '#BDB9AF', mark: '#16161A' },
    costume: { up: '#1B1716', sole: '#0E0C0B', mark: '#5A4E46' },
  }[id]
  for (const [x, y] of [L, R]) {
    rect(b, x, y, 4, 1, pal.up)
    rect(b, x, y + 1, 4, 1, pal.sole)
    px(b, x, y, id === 'costume' ? '#4A403B' : '#FFFFFF')
  }
  if (id === 'nike') { px(b, 6, 28, pal.mark); px(b, 7, 28, pal.mark); px(b, 12, 28, pal.mark); px(b, 13, 28, pal.mark) }
  if (id === 'ralph') { px(b, 7, 28, pal.mark); px(b, 12, 28, pal.mark) }
  if (id === 'costume') { px(b, 6, 28, pal.mark); px(b, 12, 28, pal.mark) }
}

function torsoAndSleeves(b, pal, opts = {}) {
  shaded(b, 5, 13, 10, opts.long ? 12 : 9, pal)
  shaded(b, 3, 13, 2, 8, pal)
  shaded(b, 15, 13, 2, 8, pal)
}

function drawTop(b, id, skin) {
  if (id === 'denimtears') {
    const pal = ['#3D5F92', '#2A4570', '#5A7FB3']
    torsoAndSleeves(b, pal)
    rect(b, 7, 12, 6, 1, pal[1]) // hood at the neck
    const W1 = '#EFECE2'
    // cotton wreaths
    for (const [x, y] of [[7, 15], [12, 15], [9, 18], [12, 19], [7, 20], [3, 15], [16, 18], [4, 19]]) px(b, x, y, W1)
    for (const [x, y] of [[8, 15], [11, 15], [10, 18], [13, 19], [8, 20]]) px(b, x, y, '#C9C4B6')
    px(b, 8, 14, W1); px(b, 11, 14, W1)
    rect(b, 7, 21, 6, 1, pal[1])
  } else if (id === 'nike') {
    const pal = ['#2C2C30', '#1B1B1E', '#414147']
    torsoAndSleeves(b, pal)
    rect(b, 7, 12, 6, 1, '#1B1B1E')
    px(b, 8, 14, '#E9E6DE'); px(b, 8, 15, '#E9E6DE'); px(b, 11, 14, '#E9E6DE'); px(b, 11, 15, '#E9E6DE')
    for (const [x, y] of [[10, 17], [11, 18], [12, 17], [13, 16]]) px(b, x, y, '#F4F2EC')
    rect(b, 7, 19, 6, 1, '#202024')
    rect(b, 3, 20, 2, 1, '#141416'); rect(b, 15, 20, 2, 1, '#141416')
  } else if (id === 'manteau') {
    const pal = ['#B5864F', '#936838', '#CDA06A']
    torsoAndSleeves(b, pal, { long: true })
    // open front showing a dark knit
    rect(b, 9, 13, 2, 5, '#2B2621')
    px(b, 8, 13, '#7D5A30'); px(b, 11, 13, '#7D5A30'); px(b, 8, 14, '#7D5A30'); px(b, 11, 14, '#7D5A30')
    px(b, 8, 19, '#5A3E20'); px(b, 8, 21, '#5A3E20')
    rect(b, 6, 23, 3, 1, '#936838'); rect(b, 11, 23, 3, 1, '#936838')
  } else if (id === 'costard') {
    const pal = ['#23262E', '#15171C', '#363A45']
    torsoAndSleeves(b, pal)
    rect(b, 9, 13, 2, 4, '#F2F0EA')
    rect(b, 9, 14, 2, 4, '#8E1F2A'); px(b, 9, 14, '#B02B38')
    px(b, 8, 14, '#3D424E'); px(b, 11, 14, '#3D424E'); px(b, 8, 15, '#3D424E'); px(b, 11, 15, '#3D424E')
    px(b, 10, 19, '#555B6A'); px(b, 10, 21, '#555B6A')
    px(b, 3, 20, '#F2F0EA'); px(b, 16, 20, '#F2F0EA')
  } else if (id === 'chemise') {
    const pal = ['#ECE8DF', '#C6C1B5', '#FFFFFF']
    torsoAndSleeves(b, pal)
    px(b, 8, 13, '#FFFFFF'); px(b, 11, 13, '#FFFFFF'); px(b, 9, 13, skin[1]); px(b, 10, 13, skin[1])
    for (let y = 15; y < 22; y += 2) px(b, 10, y, '#9C978B')
    px(b, 12, 15, '#C6C1B5'); px(b, 13, 15, '#C6C1B5')
  } else if (id === 'polo') {
    const pal = ['#1F2D4C', '#141D33', '#2F4168']
    torsoAndSleeves(b, pal)
    rect(b, 8, 13, 4, 1, '#2F4168'); px(b, 9, 13, skin[1]); px(b, 10, 13, skin[1])
    px(b, 10, 14, '#E9E6DE'); px(b, 10, 16, '#E9E6DE')
    px(b, 12, 15, '#C9A96A')
    rect(b, 3, 18, 2, 1, '#141D33'); rect(b, 15, 18, 2, 1, '#141D33')
    // short sleeves: forearms in skin
    rect(b, 3, 19, 2, 2, skin[0]); px(b, 4, 19, skin[1]); px(b, 16, 19, skin[1]); rect(b, 15, 19, 2, 2, skin[0]); px(b, 16, 20, skin[1])
  }
}

function drawHead(b, skin) {
  rect(b, 8, 12, 4, 1, skin[1]) // neck
  shaded(b, 6, 4, 8, 8, skin)
  px(b, 5, 7, skin[1]); px(b, 14, 7, skin[1]); px(b, 5, 8, skin[1]); px(b, 14, 8, skin[1])
  // hands
  rect(b, 3, 21, 2, 1, skin[0]); px(b, 4, 21, skin[1])
  rect(b, 15, 21, 2, 1, skin[0]); px(b, 16, 21, skin[1])
}

function drawFace(b, skin, hair, blink) {
  const brow = hair[1]
  px(b, 7, 6, brow); px(b, 8, 6, brow); px(b, 11, 6, brow); px(b, 12, 6, brow)
  if (blink) {
    px(b, 8, 7, '#1A1411'); px(b, 11, 7, '#1A1411')
  } else {
    px(b, 8, 7, '#1A1411'); px(b, 8, 8, '#1A1411'); px(b, 11, 7, '#1A1411'); px(b, 11, 8, '#1A1411')
    px(b, 7, 8, mix(skin[0], '#FFFFFF', 0.25))
  }
  px(b, 9, 9, skin[1]) // nose shade
  px(b, 9, 10, '#7A3B30'); px(b, 10, 10, '#7A3B30')
}

function drawBeard(b, id, hair) {
  if (id === 'bouc') {
    px(b, 8, 10, hair[0]); px(b, 11, 10, hair[0])
    rect(b, 9, 11, 2, 1, hair[0])
    px(b, 9, 9, hair[1]); px(b, 10, 9, hair[1])
  } else if (id === 'courte') {
    rect(b, 6, 9, 1, 3, hair[0]); rect(b, 13, 9, 1, 3, hair[1])
    rect(b, 7, 11, 6, 1, hair[0])
    px(b, 7, 10, hair[0]); px(b, 8, 10, hair[0]); px(b, 11, 10, hair[0]); px(b, 12, 10, hair[0])
    px(b, 9, 9, hair[1]); px(b, 10, 9, hair[1])
  }
}

function drawHair(b, id, hair, skin) {
  const [c, s, h] = hair
  if (id === 'court') {
    rect(b, 7, 2, 6, 1, c); rect(b, 6, 3, 8, 1, c); rect(b, 5, 4, 10, 1, c)
    rect(b, 5, 5, 3, 1, c); rect(b, 12, 5, 3, 1, c)
    rect(b, 5, 6, 1, 1, s); rect(b, 14, 6, 1, 1, s)
    px(b, 8, 3, h); px(b, 9, 3, h); px(b, 7, 4, h)
    px(b, 13, 4, s); px(b, 14, 5, s)
  } else if (id === 'boucles') {
    for (const x of [7, 9, 11, 13]) px(b, x, 1, c)
    rect(b, 6, 2, 8, 1, c); rect(b, 5, 3, 10, 1, c); rect(b, 4, 4, 12, 1, c)
    rect(b, 4, 5, 4, 1, c); px(b, 9, 5, c); rect(b, 11, 5, 5, 1, c)
    rect(b, 4, 6, 2, 1, c); rect(b, 14, 6, 2, 1, c)
    px(b, 5, 7, c); px(b, 14, 7, s)
    // curl texture
    for (let y = 1; y < 7; y++) for (let x = 4; x < 16; x++) {
      const i = y * W + x
      if (b[i] === c) {
        if ((x + y * 2) % 4 === 0) b[i] = h
        else if ((x * 3 + y) % 5 === 0 || x >= 13) b[i] = s
      }
    }
  } else if (id === 'degrade') {
    const fade = mix(c, skin[0], 0.45)
    rect(b, 7, 2, 6, 1, c); rect(b, 6, 3, 8, 1, c); rect(b, 6, 4, 8, 1, c)
    px(b, 8, 2, h); px(b, 9, 3, h); px(b, 7, 3, h)
    rect(b, 5, 4, 1, 4, fade); rect(b, 14, 4, 1, 4, mix(fade, '#000000', 0.15))
    rect(b, 6, 5, 1, 1, fade); rect(b, 13, 5, 1, 1, fade)
    px(b, 12, 3, s); px(b, 13, 4, s)
  } else if (id === 'milong') {
    rect(b, 7, 2, 6, 1, c); rect(b, 5, 3, 10, 1, c); rect(b, 4, 4, 12, 1, c)
    rect(b, 4, 5, 4, 1, c); rect(b, 12, 5, 4, 1, c)
    rect(b, 4, 6, 2, 6, c); rect(b, 14, 6, 2, 6, s)
    px(b, 6, 6, c)
    px(b, 7, 3, h); px(b, 8, 3, h); px(b, 5, 4, h); px(b, 4, 7, h); px(b, 4, 9, h)
  } else if (id === 'rase') {
    const buzz = mix(c, skin[0], 0.35)
    rect(b, 7, 3, 6, 1, buzz); rect(b, 6, 4, 8, 1, buzz)
    px(b, 6, 5, buzz); px(b, 13, 5, buzz)
    px(b, 8, 3, mix(buzz, '#FFFFFF', 0.15))
  }
}

function drawGear(b, level) {
  const G = '#E2C37F', Gs = '#A8874A'
  if (level >= 3) { px(b, 16, 20, G); px(b, 15, 20, Gs) } // watch
  if (level >= 5) { // chain
    for (const [x, y] of [[7, 13], [8, 14], [9, 15], [10, 15], [11, 14], [12, 13]]) px(b, x, y, G)
    px(b, 9, 16, Gs); px(b, 10, 16, G)
  }
  if (level >= 8) { // shades
    rect(b, 7, 7, 2, 2, '#0E0E10'); rect(b, 10, 7, 3, 2, '#0E0E10'); px(b, 9, 7, '#0E0E10')
    px(b, 7, 7, '#5D6B7A'); px(b, 10, 7, '#5D6B7A')
  }
  if (level >= 15) { // crown
    rect(b, 7, 0, 6, 1, G); px(b, 7, 0, Gs)
    for (const x of [7, 9, 10, 12]) px(b, x, 0, G)
    px(b, 9, 0, '#B3212E')
  }
}

function build(cfg, level, blink) {
  const b = buffer()
  const skin = pick('skin', cfg.skin).c
  const hair = pick('hairColor', cfg.hairColor).c
  drawBottom(b, cfg.bottom)
  drawShoes(b, cfg.shoes)
  drawTop(b, cfg.top, skin)
  drawHead(b, skin)
  drawFace(b, skin, hair, blink)
  drawBeard(b, cfg.beard, hair)
  drawHair(b, cfg.hair, hair, skin)
  drawGear(b, level)
  return b
}

const cache = new Map()

// Returns a canvas of (W + 2) * scale by (H + 2) * scale pixels.
export function renderAvatar(cfgIn, level = 0, scale = 4, { blink = false, crop = null } = {}) {
  const cfg = normalize(cfgIn)
  const key = JSON.stringify(cfg) + '|' + gearTier(level) + '|' + scale + '|' + blink + '|' + (crop || '')
  const hit = cache.get(key)
  if (hit) return hit
  const b = build(cfg, level, blink)
  const GW = W + PAD * 2, GH = H + PAD * 2
  // outline grid
  const grid = new Array(GW * GH).fill(null)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) grid[(y + PAD) * GW + x + PAD] = b[y * W + x]
  const out = grid.slice()
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (grid[y * GW + x]) continue
    const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < GW && yy < GH && grid[yy * GW + xx] && grid[yy * GW + xx] !== OUTLINE
    if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) out[y * GW + x] = OUTLINE
  }
  // optional crop to the head (rows 0..14)
  const y0 = 0, y1 = crop === 'head' ? 15 : GH
  const c = document.createElement('canvas')
  c.width = GW * scale
  c.height = (y1 - y0) * scale
  const ctx = c.getContext('2d')
  for (let y = y0; y < y1; y++) for (let x = 0; x < GW; x++) {
    const col = out[y * GW + x]
    if (!col) continue
    ctx.fillStyle = col
    ctx.fillRect(x * scale, (y - y0) * scale, scale, scale)
  }
  cache.set(key, c)
  return c
}

function gearTier(level) { return level >= 15 ? 4 : level >= 8 ? 3 : level >= 5 ? 2 : level >= 3 ? 1 : 0 }

export function avatarURL(cfg, level, scale, opts) {
  return renderAvatar(cfg, level, scale, opts).toDataURL()
}

export const GEAR_STEPS = [
  { level: 3, label: 'Montre' },
  { level: 5, label: 'Chaîne' },
  { level: 8, label: 'Lunettes' },
  { level: 15, label: 'Couronne' },
]
