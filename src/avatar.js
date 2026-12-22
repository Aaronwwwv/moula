// Pixel art avatar renderer. Every avatar is a 20 x 32 art-pixel grid,
// drawn part by part (legs, torso, arms, head) into buffers, then stamped together
// with dark seams, outlined and scaled with no smoothing.
// Rendered canvases are cached by config + gear tier + scale + frame.

const W = 20
const H = 32
const PAD = 1 // room for the outline
const OUTLINE = '#0B0907'

// [base, shadow, highlight]
export const OPTIONS = {
  skin: [
    { id: 'blanche', label: 'Blanche', c: ['#F3CDAE', '#DDAE8B', '#FBE0C8'] },
    { id: 'halee', label: 'Hâlée', c: ['#E8B78C', '#CB956A', '#F5CEA8'] },
    { id: 'mate', label: 'Mate', c: ['#D3A06F', '#B38052', '#E6B98B'] },
    { id: 'metisse', label: 'Métisse', c: ['#C48A5E', '#A46E47', '#D9A37A'] },
    { id: 'noire', label: 'Noire', c: ['#7A4C31', '#5E3922', '#93613F'] },
  ],
  hairColor: [
    { id: 'noir', label: 'Noirs', c: ['#26201C', '#15110E', '#3D3530'] },
    { id: 'brun', label: 'Bruns', c: ['#5B3A22', '#3F2716', '#7A5433'] },
    { id: 'chatain', label: 'Châtains', c: ['#8A5F3B', '#664327', '#AE8055'] },
    { id: 'blond', label: 'Blonds', c: ['#D6AE5A', '#B08938', '#EDCF8C'] },
    { id: 'roux', label: 'Roux', c: ['#B9532A', '#8A381A', '#DE7B45'] },
    { id: 'platine', label: 'Platine', c: ['#C4C6CB', '#94979F', '#EBECEF'] },
  ],
  hair: [
    { id: 'court', label: 'Court' },
    { id: 'boucles', label: 'Bouclés' },
    { id: 'degrade', label: 'Dégradé' },
    { id: 'milong', label: 'Mi-long' },
    { id: 'rase', label: 'Rasé' },
    { id: 'afro', label: 'Afro' },
    { id: 'tresses', label: 'Tresses' },
    { id: 'chignon', label: 'Chignon' },
    { id: 'meches', label: 'Mèches' },
  ],
  beard: [
    { id: 'aucune', label: 'Aucune' },
    { id: 'bouc', label: 'Bouc' },
    { id: 'courte', label: 'Courte' },
    { id: 'moustache', label: 'Moustache' },
    { id: 'longue', label: 'Longue' },
  ],
  top: [
    { id: 'denimtears', label: 'Denim Tears' },
    { id: 'nike', label: 'Sweat Nike' },
    { id: 'manteau', label: 'Manteau' },
    { id: 'costard', label: 'Costard' },
    { id: 'chemise', label: 'Chemise' },
    { id: 'polo', label: 'Polo' },
    { id: 'varsity', label: 'Varsity' },
    { id: 'doudoune', label: 'Doudoune' },
    { id: 'cuir', label: 'Cuir' },
    { id: 'foot', label: 'Maillot foot' },
    { id: 'essentials', label: 'Essentials' },
    { id: 'tee', label: 'Tee blanc' },
    { id: 'gilet', label: 'Gilet costume' },
  ],
  bottom: [
    { id: 'classe', label: 'Class' },
    { id: 'jogging', label: 'Jogging' },
    { id: 'jean', label: 'Jean' },
    { id: 'jeannoir', label: 'Jean noir' },
    { id: 'cargo', label: 'Cargo' },
    { id: 'baggy', label: 'Baggy' },
    { id: 'short', label: 'Short' },
  ],
  shoes: [
    { id: 'ralph', label: 'Ralph Lauren' },
    { id: 'nike', label: 'Nike' },
    { id: 'jordan', label: 'Jordan' },
    { id: 'costume', label: 'Costume' },
    { id: 'airforce', label: 'Air Force' },
    { id: 'tn', label: 'TN' },
    { id: 'mocassins', label: 'Mocassins' },
    { id: 'bottes', label: 'Bottes' },
  ],
  hat: [
    { id: 'aucun', label: 'Aucun' },
    { id: 'casquette', label: 'Casquette' },
    { id: 'bonnet', label: 'Bonnet' },
    { id: 'bob', label: 'Bob' },
    { id: 'durag', label: 'Durag' },
  ],
  glasses: [
    { id: 'aucune', label: 'Aucune' },
    { id: 'vue', label: 'Vue' },
    { id: 'soleil', label: 'Soleil' },
    { id: 'sport', label: 'Sport' },
  ],
  extra: [
    { id: 'aucun', label: 'Aucun' },
    { id: 'sacoche', label: 'Sacoche' },
    { id: 'montre', label: 'Montre' },
    { id: 'airpods', label: 'AirPods' },
    { id: 'chaine', label: 'Chaîne' },
  ],
}

export const CATEGORIES = [
  { key: 'skin', label: 'Peau' },
  { key: 'hairColor', label: 'Cheveux' },
  { key: 'hair', label: 'Coupe' },
  { key: 'beard', label: 'Barbe' },
  { key: 'hat', label: 'Chapeau' },
  { key: 'glasses', label: 'Lunettes' },
  { key: 'top', label: 'Haut' },
  { key: 'bottom', label: 'Bas' },
  { key: 'shoes', label: 'Pompes' },
  { key: 'extra', label: 'Extra' },
]

export const DEFAULT_AVATAR = {
  skin: 'metisse', hairColor: 'noir', hair: 'boucles', beard: 'bouc',
  top: 'denimtears', bottom: 'jean', shoes: 'jordan',
  hat: 'aucun', glasses: 'aucune', extra: 'aucun',
}

const KEYS = Object.keys(OPTIONS)
const OPTIONAL = new Set(['hat', 'glasses', 'extra']) // first option is "none"

export function randomAvatar() {
  const a = {}
  for (const k of KEYS) {
    const list = OPTIONS[k]
    const bare = OPTIONAL.has(k) && Math.random() < 0.55
    a[k] = list[bare ? 0 : Math.floor(Math.random() * list.length)].id
  }
  return a
}

// Known keys only: extra data such as `x` stays out so cache keys stay small.
export function normalize(cfg) {
  const out = { ...DEFAULT_AVATAR }
  if (cfg && typeof cfg === 'object') {
    for (const k of KEYS) {
      if (OPTIONS[k].some((o) => o.id === cfg[k])) out[k] = cfg[k]
    }
  }
  return out
}

// Apply a new look while carrying over the player data stored under `x`.
export function withLook(oldAvatar, look) {
  return { ...normalize(look), ...(oldAvatar?.x ? { x: oldAvatar.x } : {}) }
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
function px(b, x, y, c) { if (c && x >= 0 && x < W && y >= 0 && y < H) b[y * W + x] = c }
function rect(b, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(b, x + i, y + j, c) }
function dots(b, c, list) { for (const [x, y] of list) px(b, x, y, c) }
// rows of characters, each looked up in a palette map ('.' or unknown = empty)
function art(b, x, y, rows, map) {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) px(b, x + i, y + j, map[row[i]]) })
}
const tones = ([c, s, h]) => ({ c, s, h, d: mix(s, OUTLINE, 0.45) })

// Paste a part over the picture. `seam` darkens what sits right around the part,
// which separates arms from torso and chin from neck without a hard black line.
function stamp(b, part, { dx = 0, dy = 0, seam = 0, seamFrom = 0 } = {}) {
  if (seam) {
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && part[y * W + x]
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (at(x, y) || !(at(x - 1, y) || at(x + 1, y) || at(x, y - 1))) continue
      const X = x + dx, Y = y + dy
      if (X < 0 || X >= W || Y < seamFrom || Y >= H) continue
      const i = Y * W + X
      if (b[i]) b[i] = mix(b[i], OUTLINE, seam)
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (part[y * W + x]) px(b, x + dx, y + dy, part[y * W + x])
}

// ---------- legs ----------
// `leg(i, j, side)` may recolor a leg cell: i = row under the waist (0..3), j = column, side 0 left / 1 right
const BOTTOMS = {
  classe: {
    pal: ['#3A3A41', '#24242A', '#54545D'],
    waist(b) { rect(b, 6, 22, 8, 1, '#1B1614'); px(b, 9, 22, '#C9A96A'); px(b, 10, 22, '#A8874A') },
    leg: (i, j) => (j === 1 && i < 3 ? '#4A4A52' : null), // pressed crease
  },
  jogging: {
    pal: ['#7E8088', '#5E6068', '#9A9CA3'],
    waist(b) { px(b, 9, 22, '#E9E6DE'); px(b, 10, 23, '#E9E6DE'); px(b, 6, 22, '#E9E6DE'); px(b, 6, 23, '#E9E6DE'); px(b, 13, 22, '#CFCBC1'); px(b, 13, 23, '#CFCBC1') },
    leg: (i, j, side) => (i === 3 ? '#4C4E55' : (side ? j === 2 : j === 0) ? (side ? '#CFCBC1' : '#E9E6DE') : null),
  },
  jean: {
    pal: ['#3B5B8D', '#2A4269', '#5578AC'],
    waist(b) { px(b, 9, 22, '#C9A96A'); px(b, 7, 23, '#2A4269'); px(b, 12, 23, '#2A4269'); px(b, 10, 23, '#2A4269') },
    leg: (i, j) => (i === 3 ? '#6A8BBE' : j === 1 && (i === 1 || i === 2) ? '#5578AC' : null),
  },
  jeannoir: {
    pal: ['#2B2B31', '#1A1A1F', '#42424A'],
    waist(b) { px(b, 9, 22, '#B9BDC6'); px(b, 7, 23, '#1A1A1F'); px(b, 12, 23, '#1A1A1F') },
    leg: (i, j) => (i === 2 && j < 2 ? '#5A5A63' : i === 3 ? '#1A1A1F' : null),
  },
  cargo: {
    pal: ['#6B6B47', '#4B4B30', '#87875D'], wide: true,
    waist(b) { rect(b, 6, 22, 8, 1, '#4B4B30'); px(b, 9, 22, '#A9A67A') },
    leg: (i, j, side) => {
      const out = side ? 3 - j : j
      if (i === 1 && out < 2) return '#9A9A6E' // pocket flap
      if (i === 2 && out < 2) return '#5A5A3A'
      return i === 3 ? '#4B4B30' : null
    },
  },
  baggy: {
    pal: ['#86A3C6', '#617FA5', '#AAC2DD'], wide: true, long: true,
    waist(b) { px(b, 9, 22, '#C9A96A'); px(b, 7, 23, '#617FA5'); px(b, 12, 23, '#617FA5') },
    leg: (i, j) => ((i === 3 && j === 1) || (i === 2 && j === 2) ? '#617FA5' : i === 1 && j === 1 ? '#C2D5EA' : null),
  },
  short: {
    pal: ['#B9A27A', '#937E59', '#D3BF99'], bare: 1,
    waist(b) { px(b, 9, 22, '#F1EEE6'); px(b, 9, 23, '#F1EEE6') },
    leg: () => '#A58E67',
  },
}

// Shoe sprites, toe on the right, last row on the ground.
const SHOES = {
  ralph: { rows: ['wwWw', 'gggg'], map: { w: '#F1EEE6', W: '#1F2C4A', g: '#B9B2A1' } },
  nike: { rows: ['kww.', 'wkkw', 'gggg'], map: { w: '#F4F2EC', k: '#16161A', g: '#A9A59B' } },
  jordan: { rows: ['krr.', 'wrwr', 'kkkk'], map: { r: '#B3212E', w: '#F1EEE6', k: '#1A1A1D' } },
  costume: { rows: ['kkhk', 'ssss'], map: { k: '#2A2220', h: '#6B5D55', s: '#0F0C0B' } },
  airforce: { rows: ['wwg.', 'wggw', 'ssss'], map: { w: '#FFFFFF', g: '#C3C7CF', s: '#DCDFE5' } },
  tn: { rows: ['kb..', 'kbcc', 'wkwk'], map: { k: '#15171F', b: '#2B5BD7', c: '#59B7F2', w: '#E8EDF5' } },
  mocassins: { rows: ['mhhm', 'dddd'], map: { m: '#7A4526', h: '#B27445', d: '#40210F' } },
  bottes: { rows: ['tss.', 'htt.', 'hhtt', 'dddd'], map: { t: '#B8813F', h: '#D6A35E', s: '#5B3A1C', d: '#33211A' } },
}

// Per pose: x offset of each leg row (22..27), rows the foot is lifted, foot direction.
const STAND = { legs: [{ off: [0, 0, 0, 0, 0, 0] }, { off: [0, 0, 0, 0, 0, 0] }] }
const LEGS = {
  walk1: { side: true, legs: [{ off: [0, 0, 0, -1, -1, -2], lift: 1, far: true }, { off: [0, 0, 0, 1, 1, 2] }] },
  walk2: { side: true, legs: [{ off: [0, 0, 1, 1, 1, 1] }, { off: [0, 0, -1, -1, -1, -2], lift: 2, far: true }] },
}

function drawLegs(b, cfg, skin, pose) {
  const spec = BOTTOMS[cfg.bottom], stance = LEGS[pose] || STAND
  const shoe = SHOES[cfg.shoes]
  const t = tones(spec.pal), sk = tones(skin)
  const width = spec.wide ? 4 : 3
  const order = stance.legs[0].far ? [0, 1] : [1, 0]
  for (const side of order) {
    const leg = buffer(), { off, lift = 0, far } = stance.legs[side]
    const x0 = side ? 11 : spec.wide ? 5 : 6
    const last = 5 - lift
    for (let r = 2; r <= last; r++) for (let j = 0; j < width; j++) {
      const i = r - 2, bare = spec.bare && i >= spec.bare
      const tone = j === 0 ? 'h' : j === width - 1 ? 's' : 'c'
      let c = bare ? sk[tone] : (spec.leg(i, j, side) || t[tone])
      if (bare && r === last) c = '#E9E6DE' // sock
      px(leg, x0 + j + off[r], 22 + r, c)
    }
    // foot: outward when standing, both to the right when walking
    const right = stance.side || side === 1
    const fx = (stance.side ? x0 + (spec.wide && !side ? 1 : 0) : side ? 11 : 5) + off[last]
    const rows = right ? shoe.rows : shoe.rows.map((s) => [...s].reverse().join(''))
    art(leg, fx, 30 - lift - rows.length, rows, shoe.map)
    // long hems fall over the shoe
    if (spec.long) for (let j = 0; j < width; j++) {
      px(leg, x0 + j + off[last], 22 + last, j === 0 ? t.h : j === width - 1 ? t.s : t.c)
      px(leg, x0 + j + off[last], 23 + last, t.s)
    }
    if (far) for (let k = 0; k < leg.length; k++) if (leg[k]) leg[k] = mix(leg[k], OUTLINE, 0.28)
    stamp(b, leg, { seam: 0.4, seamFrom: 24 })
  }
  rect(b, 6, 22, 8, 2, t.c)
  rect(b, 6, 22, 1, 2, t.h); rect(b, 13, 22, 1, 2, t.s)
  px(b, 9, 23, t.s)
  spec.waist(b)
}

// ---------- tops ----------
// torso covers x 5..14, y 13..21. `sleeve(i, j)`: i = 0 shoulder .. 7 cuff, j = 0 outer / 1 inner.
// `arm` = sleeve palette when different, `short` = first bare slice.
function hood(b, t) {
  rect(b, 6, 12, 8, 1, t.s); px(b, 6, 12, t.c)
  rect(b, 7, 13, 6, 1, t.d); px(b, 6, 13, t.h); px(b, 13, 13, t.s)
}
function ribs(b, y, a, c) { for (let x = 5; x < 15; x++) px(b, x, y, x % 2 ? a : c) }
function shirtCollar(b, skin, w, s) {
  px(b, 7, 12, w); px(b, 12, 12, s)
  px(b, 8, 13, w); px(b, 11, 13, w); px(b, 9, 13, skin[1]); px(b, 10, 13, skin[1])
}

const TOPS = {
  denimtears: {
    pal: ['#3D5F92', '#2A4570', '#5A7FB3'],
    draw(b, t) {
      hood(b, t)
      const w = '#F4F1E8', g = '#B9B7AC'
      // cotton wreath
      art(b, 7, 15, ['.wgwg.', 'g....w', 'w....g', '.gwgw.'], { w, g })
      dots(b, w, [[6, 20], [12, 20]]); dots(b, g, [[7, 20], [13, 20]])
      rect(b, 5, 21, 10, 1, t.s)
    },
    sleeve: (i, j) => ((i === 2 || i === 5) ? (j ? '#B9B7AC' : '#F4F1E8') : null),
  },
  nike: {
    pal: ['#2C2C30', '#1B1B1E', '#45454C'],
    draw(b, t) {
      hood(b, t)
      px(b, 8, 14, '#E9E6DE'); px(b, 11, 14, '#E9E6DE')
      art(b, 8, 15, ['....ww', 'w.ww..', 'ww....'], { w: '#FFFFFF' })
      art(b, 7, 18, ['.dddd.', 'dccccd', 'dccccd'], t)
      rect(b, 5, 21, 10, 1, t.d)
    },
    sleeve: (i) => (i === 7 ? '#141416' : null),
  },
  manteau: {
    pal: ['#B5864F', '#8E6335', '#CFA36C'], long: true,
    draw(b, t) {
      rect(b, 7, 12, 6, 1, '#2B2621')
      rect(b, 9, 13, 2, 5, '#2B2621'); px(b, 9, 14, '#40392F'); px(b, 9, 16, '#40392F')
      art(b, 7, 12, ['h....s', 'hh..cs', '.hd.ds', '..d.d.', '..d.d.'], t)
      rect(b, 10, 18, 1, 7, t.d)
      dots(b, '#4A3118', [[8, 18], [8, 20], [12, 18], [12, 20]])
      rect(b, 6, 21, 2, 1, t.s); rect(b, 12, 21, 1, 1, t.d)
    },
    sleeve: (i, j) => (i === 6 ? (j ? '#8E6335' : '#A5773F') : null),
  },
  costard: {
    pal: ['#272B36', '#171A21', '#3E4453'],
    draw(b, t) {
      shirtCollar(b, [null, '#F2F0EA'], '#F2F0EA', '#CFCBC1')
      rect(b, 8, 13, 4, 1, '#F2F0EA'); rect(b, 9, 14, 2, 3, '#F2F0EA')
      art(b, 9, 13, ['rR', 'rR', 'rR', 'rR', '.R'], { r: '#B02B38', R: '#841B26' })
      art(b, 7, 13, ['h....h', 'hh..hh', '.h..h.', '.h..h.', '..hd..'], t)
      rect(b, 10, 18, 1, 4, t.d)
      px(b, 9, 19, '#8B91A3'); px(b, 9, 21, '#8B91A3')
      px(b, 13, 15, '#F2F0EA')
      px(b, 7, 19, t.d); px(b, 12, 19, t.d)
    },
    sleeve: (i) => (i === 7 ? '#F2F0EA' : null),
  },
  chemise: {
    pal: ['#ECE8DF', '#C6C1B5', '#FFFFFF'],
    draw(b, t, skin) {
      shirtCollar(b, skin, '#FFFFFF', '#D8D3C7')
      px(b, 8, 14, t.s); px(b, 11, 14, t.s); px(b, 9, 14, '#FFFFFF')
      rect(b, 10, 14, 1, 8, t.s)
      dots(b, '#8E897D', [[9, 15], [9, 17], [9, 19]])
      rect(b, 12, 15, 2, 1, t.s); px(b, 12, 16, '#FFFFFF')
      dots(b, t.s, [[7, 19], [7, 20], [12, 20]])
    },
    sleeve: (i) => (i === 6 ? '#C6C1B5' : null),
  },
  polo: {
    pal: ['#22335A', '#151F38', '#38507F'], short: 5,
    draw(b, t, skin) {
      rect(b, 7, 12, 6, 1, t.h)
      art(b, 8, 13, ['hSSh', '.cw.', '..s.', '..w.'], { ...t, S: skin[1], w: '#E9E6DE' })
      px(b, 12, 15, '#E2C37F'); px(b, 12, 16, '#A8874A')
    },
    sleeve: (i) => (i === 4 ? '#E9E6DE' : null),
  },
  varsity: {
    pal: ['#7D1F2E', '#57121E', '#A33244'], arm: ['#EADFC6', '#C3B594', '#F8F1E0'],
    draw(b, t) {
      ribs(b, 21, '#F0E7D0', '#57121E')
      rect(b, 7, 12, 6, 1, '#57121E'); px(b, 7, 12, '#F0E7D0'); px(b, 12, 12, '#F0E7D0')
      rect(b, 9, 13, 2, 1, '#F4F2EC')
      rect(b, 10, 14, 1, 7, t.d)
      dots(b, '#F0E7D0', [[9, 15], [9, 17], [9, 19]])
      art(b, 11, 15, ['.g.', 'ggg', 'G.G'], { g: '#EBC765', G: '#B8923F' })
      px(b, 7, 19, t.s); px(b, 6, 18, t.s); px(b, 12, 19, t.s)
    },
    sleeve: (i, j) => (i === 7 ? '#57121E' : i === 6 ? (j ? '#57121E' : '#7D1F2E') : null),
  },
  doudoune: {
    pal: ['#2F6B4C', '#1D4731', '#529970'],
    draw(b, t) {
      rect(b, 6, 11, 8, 2, t.c); rect(b, 6, 11, 8, 1, t.h); px(b, 13, 12, t.s)
      for (let y = 13; y < 22; y += 3) {
        rect(b, 5, y, 9, 1, t.h); px(b, 14, y, t.c)
        rect(b, 5, y + 1, 9, 1, t.c)
        rect(b, 5, y + 2, 10, 1, t.s)
      }
      rect(b, 10, 12, 1, 10, t.d)
      px(b, 9, 13, '#D9DDE3')
      px(b, 12, 16, '#F2F0EA'); px(b, 13, 16, '#B3212E')
    },
    sleeve: (i, j, t) => (i === 7 ? t.d : i % 3 === 2 ? t.s : i % 3 === 0 ? (j ? t.c : t.h) : null),
  },
  cuir: {
    pal: ['#27242A', '#141216', '#5B5762'],
    draw(b, t) {
      px(b, 7, 12, t.h); px(b, 12, 12, t.c)
      art(b, 6, 13, ['hhhwWhhc', '.hhwWhc.', '.dhwWcd.', '..dhcd..'], { ...t, w: '#EFEBE2', W: '#CFCABE' })
      dots(b, '#C9CDD6', [[10, 17], [10, 18], [10, 19], [10, 20]])
      dots(b, '#C9CDD6', [[7, 18], [12, 18]])
      rect(b, 5, 21, 10, 1, t.s); px(b, 8, 21, '#C9CDD6')
      px(b, 6, 18, t.h)
    },
    sleeve: (i, j) => (i === 7 ? (j ? '#141216' : '#C9CDD6') : i === 3 && !j ? '#8A8592' : null),
  },
  foot: {
    pal: ['#1E2F66', '#131E44', '#34498F'], short: 4,
    draw(b, t, skin) {
      art(b, 8, 13, ['WSSW', 'WrRW', 'WrRW', 'WrRW', 'WrRW', 'WrRW', 'WrRW', 'WrRW', 'WrRW'], { W: '#F2F0EA', r: '#D22B3A', R: '#A81D2B', S: skin[1] })
      rect(b, 7, 12, 6, 1, '#F2F0EA')
      px(b, 12, 15, '#EBC765'); px(b, 13, 15, '#EBC765'); px(b, 12, 16, '#A8874A')
      px(b, 7, 15, '#F2F0EA')
    },
    sleeve: (i) => (i === 3 ? '#D22B3A' : null),
  },
  essentials: {
    pal: ['#D8CBB2', '#B2A387', '#EBE1CD'],
    draw(b, t) {
      hood(b, t)
      px(b, 8, 14, '#F7F1E3'); px(b, 11, 14, '#F7F1E3'); px(b, 11, 15, '#F7F1E3')
      art(b, 7, 16, ['kKkkKk'], { k: '#5A5040', K: '#9A8B70' })
      art(b, 7, 18, ['.ssss.', 'schccs', 'sccccs'], t)
      rect(b, 5, 21, 10, 1, t.s)
    },
    sleeve: (i, j) => (i === 7 ? '#B2A387' : null),
  },
  tee: {
    pal: ['#F0EEE8', '#C9C6BE', '#FFFFFF'], short: 4,
    draw(b, t, skin) {
      rect(b, 7, 12, 6, 1, t.s)
      art(b, 8, 13, ['sSSs', '.ss.'], { ...t, S: skin[1] })
      dots(b, t.s, [[7, 18], [8, 19], [12, 17], [11, 18], [12, 20]])
    },
    sleeve: (i) => (i === 3 ? '#C9C6BE' : null),
  },
  gilet: {
    pal: ['#4A4D57', '#30323A', '#666A76'], arm: ['#ECE8DF', '#C6C1B5', '#FFFFFF'],
    draw(b, t) {
      rect(b, 5, 13, 1, 9, '#ECE8DF'); rect(b, 14, 13, 1, 9, '#C6C1B5')
      shirtCollar(b, [null, '#ECE8DF'], '#FFFFFF', '#C6C1B5')
      art(b, 8, 13, ['wrRw', 'wrRw', 'wrRw', '.rR.', '.r..'], { w: '#F2F0EA', r: '#3C6FB5', R: '#28508A' })
      art(b, 7, 13, ['h....h', 'h....c', 'h....c', '.h..c.', '.ch.c.'], t)
      rect(b, 10, 18, 1, 4, t.d)
      dots(b, '#D9B86E', [[9, 18], [9, 20]])
      px(b, 9, 21, t.d);
      rect(b, 12, 17, 2, 1, t.s); px(b, 7, 19, t.s)
    },
    sleeve: (i) => (i === 6 ? '#C6C1B5' : null),
  },
}

function drawTorso(b, spec, skin) {
  const t = tones(spec.pal), h = spec.long ? 12 : 9
  rect(b, 8, 12, 4, 1, skin[1]) // neck
  rect(b, 5, 13, 10, h, t.c)
  rect(b, 5, 13, 9, 1, t.h)
  rect(b, 5, 14, 2, h - 1, t.h); rect(b, 13, 14, 2, h - 1, t.s)
  rect(b, 5, 12 + h, 10, 1, t.s)
  const keep = b.slice()
  spec.draw(b, t, skin)
  // keep the throat visible inside every collar
  for (let x = 8; x < 12; x++) if (keep[12 * W + x] === skin[1]) px(b, x, 12, skin[1])
}

// ---------- arms ----------
// Left arm path, slice by slice: [outer x, outer y, inner x, inner y]. The right arm is the mirror.
const down = (xs, y0) => xs.map((x, i) => [x, y0 + i, x + 1, y0 + i])
const up = (xs, y0) => xs.map((x, i) => [x, y0 - i, x + 1, y0 - i])
const ARM_DOWN = down([3, 3, 3, 3, 3, 3, 3, 3, 3, 3], 13)
const ARM_SAD = down([4, 3, 3, 3, 3, 3, 3, 3, 4, 4], 14)
const ARM_UP = up([3, 2, 2, 1, 1, 1, 1, 1, 1, 1], 13)
const ARM_FLEX = [[4, 13, 4, 14], [3, 13, 3, 14], [2, 13, 2, 14], [1, 13, 1, 14], [1, 12, 2, 12], ...up([1, 1, 1, 1, 1], 12)]
const ARM_SWING = down([3, 3, 3, 2, 2, 1, 1, 1, 1, 1], 13)
const ARM_PHONE = [[3, 13, 4, 13], [3, 14, 4, 14], [2, 15, 3, 15], [2, 16, 3, 16], [1, 15, 1, 16], ...up([1, 1, 1], 14), ...up([1, 1], 11)]
const ARMS = {
  idle: [ARM_DOWN, ARM_DOWN], win: [ARM_UP, ARM_UP], sad: [ARM_SAD, ARM_SAD], flex: [ARM_FLEX, ARM_FLEX],
  walk1: [ARM_SWING, ARM_SWING], walk2: [ARM_DOWN, ARM_DOWN], phone: [ARM_DOWN, ARM_PHONE],
}
const SHOULDER = { win: [[4, 14], [3, 14]], flex: [[3, 12], [3, 11]] } // extra cells filling the joint

function drawArm(b, spec, skin, side, pose, watch) {
  const path = ARMS[pose][side], layer = buffer()
  const t = tones(spec.arm || spec.pal), sk = tones(skin)
  const put = (x, y, c) => px(layer, side ? W - 1 - x : x, y, c)
  for (const [x, y] of SHOULDER[pose] || []) put(x, y, pose === 'flex' ? t.h : t.c)
  path.forEach(([ox, oy, ix, iy], i) => {
    const hand = i >= 8, bare = hand || (spec.short && i >= spec.short)
    const m = bare ? sk : t
    let o = side ? m.s : m.h, n = m.c
    if (hand && i === 9) { o = side ? m.s : m.c; n = side ? m.c : m.s }
    if (!bare) { o = spec.sleeve(i, 0, t) || o; n = spec.sleeve(i, 1, t) || n }
    if (watch && i === 7) { o = watch[0]; n = watch[1] }
    put(ox, oy, o); put(ix, iy, n)
  })
  if (pose === 'phone' && side) {
    // phone held up beside the face, screen lit
    art(layer, 16, 7, ['kkk', 'bbk', 'Bbk', 'bbk', 'kkk'], { k: '#23252C', b: '#8FE3FF', B: '#EAFBFF' })
    px(layer, 18, 10, sk.c); px(layer, 18, 11, sk.s); px(layer, 17, 11, sk.c); px(layer, 16, 10, sk.c)
  }
  stamp(b, layer, { seam: 0.4, seamFrom: pose === 'idle' || pose === 'sad' ? 15 : 0 })
}

// ---------- head ----------
// Hair sprites start at x = 3 (14 columns, head is columns 3..10). First number = top row.
const HAIR = {
  court: [2, [
    '....cchccc....',
    '...chhchccs...',
    '..chhcccccss..',
    '..ccs....ccs..',
    '..s........s..']],
  boucles: [1, [
    '....hc.hc.c...',
    '...hcshcschs..',
    '..hcschcscccs.',
    '.hcshcchcshcs.',
    '.ccsc.h..ccss.',
    '.cs........cs.',
    '..s........s..']],
  degrade: [2, [
    '....chhccc....',
    '...chhccccs...',
    '..fcccccccsg..',
    '..ff......gg..',
    '..f........g..',
    '..f........g..']],
  milong: [2, [
    '....cchccc....',
    '..chhhccccss..',
    '.chhcccccccss.',
    '.hccs....sccs.',
    '.hcs......scs.',
    '.hc........cs.',
    '.hc........cs.',
    '.cc........cs.',
    '.hc........cs.',
    '.cs........ss.',
    '..s........s..']],
  rase: [3, [
    '....bHbbbb....',
    '...bbbbbbbB...',
    '...b......B...']],
  afro: [0, [
    '....chcccc....',
    '..chhchcchcs..',
    '.chhchcccccss.',
    'chchccchccccss',
    'chcchccccchcss',
    'cchcs....scsss',
    'chcs......scss',
    'ccs........sss',
    '.cs........ss.']],
  tresses: [2, [
    '....hshshs....',
    '...hschschs...',
    '..hschschscs..',
    '.hcs.c..c.scs.',
    '.sc........hs.',
    '.hs........sc.',
    '.sc........hs.',
    '.hs........sc.',
    '.sc........hs.',
    '.hs........sc.',
    '.sc........hs.',
    '.gg........gg.']],
  chignon: [0, [
    '.....hhcs.....',
    '.....ccss.....',
    '....cddddc....',
    '...hchchccs...',
    '..hcchchccss..',
    '..cs......ss..',
    '..s........s..']],
  meches: [2, [
    '....chcccc....',
    '..chhcschccs..',
    '.chhccsshhccs.',
    '.hhccs..hcccs.',
    '.hcc......ccs.',
    '..cc......cs..',
    '..s........s..']],
}

// Hats: hair above row `line` is hidden (all of it for loose styles when `tight`).
const HATS = {
  casquette: {
    line: 5, top: 1, map: { c: '#1F2C4A', s: '#141D33', h: '#3A4E7C', w: '#F4F2EC', b: '#2A3A61', d: '#0E1424' },
    rows: ['....chhccs....', '...hwcccwcs...', '...hwwcwwcs...', '..chwcwcwcss..', '..bbbbbbbbbs..', '..dddddddddd..'],
  },
  bonnet: {
    line: 5, top: 1, map: { c: '#2C6E70', s: '#1B4B4E', h: '#4C9A98', a: '#3F8785', b: '#245E60', w: '#E9C46A' },
    rows: ['....chcccs....', '...chhcccss...', '..chhcccccss..', '..ssssssssss..', '..habawwbabs..', '..habawwbabs..'],
  },
  bob: {
    line: 5, top: 1, map: { c: '#CDBB94', s: '#A08E68', h: '#E5D7B6', d: '#75664A', k: '#3E4A3A' },
    rows: ['....chhccs....', '...chhcccss...', '...chcccccs...', '...kkkkkkkk...', '..hhccccccss..', '.hhccccccccss.', '.dd........dd.'],
  },
  durag: {
    line: 6, tight: true, top: 2, map: { c: '#2B2438', s: '#18131F', h: '#6B5C8C', d: '#0F0C14' },
    rows: ['....chhcss....', '...chhccscs...', '..chhcccsccs..', '..sssddddsss..', '..c........cc.', '...........chs', '............cs', '............h.'],
  },
}

function drawHairAndHat(b, cfg, hair, skin) {
  const t = tones(hair)
  const buzz = mix(hair[0], skin[0], 0.35), fade = mix(hair[0], skin[0], 0.45)
  const map = { ...t, f: fade, g: cfg.hair === 'tresses' ? '#E2C37F' : mix(fade, '#000000', 0.15), b: buzz, B: mix(buzz, '#000000', 0.15), H: mix(buzz, '#FFFFFF', 0.15) }
  const [top, rows] = HAIR[cfg.hair]
  const hat = HATS[cfg.hat]
  if (!hat) return art(b, 3, top, rows, map)
  const loose = cfg.hair === 'afro' || cfg.hair === 'boucles'
  if (!(hat.tight && loose)) art(b, 3, top, rows.map((r, i) => (top + i <= hat.line ? '' : r)), map)
  // soft shadow cast on the forehead
  const y = hat.top + hat.rows.length
  for (let x = 6; x < 14; x++) if (cfg.hat !== 'durag' && b[y * W + x]) b[y * W + x] = mix(b[y * W + x], OUTLINE, 0.22)
  art(b, 3, hat.top, hat.rows, hat.map)
}

function drawFace(b, cfg, skin, hair, blink, pose, level) {
  const f = buffer(), turned = pose === 'walk1' || pose === 'walk2' || pose === 'phone'
  const INK = '#1A1411', LIP = mix(skin[1], '#7A2B28', 0.6)
  const brow = mix(hair[1], skin[1], 0.35)
  const white = mix(skin[2], '#FFFFFF', 0.55)
  // cheeks, nose
  const blush = mix(skin[0], '#D8574A', 0.2)
  px(f, 7, 9, blush); px(f, 12, 9, blush)
  px(f, 9, 8, skin[2]); px(f, 9, 9, skin[1]); px(f, 10, 9, skin[1])
  // brows and eyes
  if (pose === 'sad') dots(f, brow, [[8, 6], [11, 6], [7, 7], [12, 7]])
  else dots(f, brow, [[7, 6], [8, 6], [11, 6], [12, 6]])
  if (blink) dots(f, INK, [[7, 8], [8, 8], [11, 8], [12, 8]])
  else if (pose === 'sad') { dots(f, INK, [[8, 8], [11, 8]]); dots(f, white, [[7, 8], [12, 8]]) }
  else if (pose === 'win') dots(f, INK, [[7, 8], [8, 7], [11, 7], [12, 8]])
  else { dots(f, INK, [[8, 7], [8, 8], [11, 7], [11, 8]]); dots(f, white, [[7, 8], [12, 8]]) }
  // beard
  const [c, s, h] = hair
  if (cfg.beard === 'bouc') {
    dots(f, mix(c, skin[1], 0.4), [[9, 9], [10, 9]]); dots(f, c, [[8, 10], [11, 10], [9, 11], [10, 11]])
  } else if (cfg.beard === 'moustache') {
    dots(f, c, [[8, 9], [9, 9], [10, 9]]); px(f, 11, 9, s)
  } else if (cfg.beard === 'courte' || cfg.beard === 'longue') {
    rect(f, 6, 9, 1, 3, c); rect(f, 13, 9, 1, 3, s)
    rect(f, 7, 10, 6, 2, c); px(f, 12, 11, s); px(f, 7, 10, h)
    dots(f, s, [[9, 9], [10, 9]])
    if (cfg.beard === 'longue') {
      dots(f, c, [[8, 9], [11, 9]])
      art(f, 6, 11, ['chchccss', '.chccss.', '.cchcss.', '..chs...'], { c, s, h })
    }
  }
  // mouth
  if (pose === 'win') {
    art(f, 8, 10, ['kwwk', '.rr.'], { k: '#5A1F1C', w: '#FFFFFF', r: '#8E2F2B' })
  } else if (pose === 'sad') {
    dots(f, LIP, [[9, 10], [10, 10]]); dots(f, LIP, [[8, 11], [11, 11]])
  } else {
    dots(f, LIP, [[9, 10], [10, 10]])
    if (pose === 'flex') px(f, 11, 9, LIP) // smirk
  }
  drawGlasses(f, cfg.glasses === 'aucune' && level >= 4 ? 'rang' : cfg.glasses)
  // a turned head only shifts the features by one pixel, clipped to the skull
  const dx = turned ? 1 : 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W - dx; x++) {
    const v = f[y * W + x]
    if (v && (!dx || y > 11 || b[y * W + x + dx])) px(b, x + dx, y, v)
  }
  if (pose === 'phone') { // screen light on the cheek
    for (const y of [8, 9]) b[y * W + 13] = mix(b[y * W + 13], '#8FE3FF', 0.22)
  }
}

function drawGlasses(b, id) {
  if (id === 'vue') {
    art(b, 6, 6, ['.kk..kk.', 'kg.kk.gk', 'kg....gk', '.kk..kk.'], { k: '#3A2A20', g: '#DCEBF2' })
  } else if (id === 'soleil') {
    art(b, 6, 6, ['ggg..ggg', 'wccggwcc', 'cbb..cbb', '.aa..aa.'], { g: '#D9B45C', a: '#4E665A', b: '#2A3833', c: '#161D1A', w: '#9FB8AC' })
  } else if (id === 'sport') {
    art(b, 6, 6, ['wwwwwwww', 'wopppvvw', '.opp.vv.'], { w: '#F2F4F8', o: '#FFB03A', p: '#F2557A', v: '#7B5BE0' })
  } else if (id === 'rang') {
    art(b, 6, 7, ['kgkkkkgk', 'kkk..kkk'], { k: '#0E0E10', g: '#6C7C8E' })
  }
}

function drawHead(b, cfg, skin, hair, blink, pose, level) {
  const t = tones(skin), turned = pose === 'walk1' || pose === 'walk2' || pose === 'phone'
  rect(b, 6, 4, 8, 7, skin[0]); rect(b, 7, 11, 6, 1, skin[1])
  rect(b, 6, 5, 1, 5, skin[2]); rect(b, 13, 5, 1, 6, skin[1]); px(b, 6, 10, skin[0])
  // ears
  px(b, 5, 7, t.c); px(b, 5, 8, t.s)
  if (!turned) { px(b, 14, 7, t.s); px(b, 14, 8, t.d) }
  drawFace(b, cfg, skin, hair, blink, pose, level)
  drawHairAndHat(b, cfg, hair, skin)
  if (turned && cfg.hat === 'casquette') { rect(b, 14, 5, 3, 1, '#2A3A61'); rect(b, 14, 6, 3, 1, '#0E1424') }
  if (cfg.extra === 'airpods') {
    px(b, 5, 8, '#FFFFFF'); px(b, 5, 9, '#DFE3EA')
    if (!turned) { px(b, 14, 8, '#FFFFFF'); px(b, 14, 9, '#C9CED8') }
  }
  if (level >= 6) {
    art(b, 6, 0, ['g..hg..g', 'hgrggbgs', 'sggggggs'], { g: '#E2C37F', h: '#FBE7B4', s: '#A8874A', r: '#D22B3A', b: '#3C8FD9' })
  }
}

// ---------- accessories on the torso ----------
function drawChains(b, cfg, level) {
  if (cfg.extra === 'chaine') {
    // hangs lower when the gold rank chain is there too
    const rows = ['S....s', '.S..s.', '..Ss..', '..ps..']
    art(b, 7, 13, level >= 3 ? ['S....s', ...rows] : rows, { S: '#D3DAE6', s: '#7C8597', p: '#FFFFFF' })
  }
  if (level >= 3) {
    const y = 13
    art(b, 7, y, ['G....g', '.G..g.', '..Gg..', '..hg..'], { G: '#E2C37F', g: '#A8874A', h: '#FBE7B4' })
  }
}

function drawBag(b) {
  const k = '#17171B'
  dots(b, '#3A3A42', [[13, 13], [12, 14], [12, 15], [11, 16], [10, 17], [9, 18], [8, 19]])
  art(b, 5, 18, ['.kkkk.', 'khhhkk', 'kgkkkk', 'kkkkks'], { k: '#2A2A31', h: '#4C4C57', g: '#D9B45C', s: k })
}

// ---------- assembly ----------
export const POSES = ['idle', 'win', 'sad', 'walk1', 'walk2', 'phone', 'flex']

function build(cfg, level, blink, pose) {
  const b = buffer(), body = buffer(), head = buffer()
  const skin = pick('skin', cfg.skin).c
  const hair = pick('hairColor', cfg.hairColor).c
  const top = TOPS[cfg.top]
  drawLegs(b, cfg, skin, pose)
  drawTorso(body, top, skin)
  drawChains(body, cfg, level)
  if (cfg.extra === 'sacoche') drawBag(body)
  drawHead(head, cfg, skin, hair, blink, pose, level)
  stamp(body, head, { dy: pose === 'sad' ? 1 : 0, seam: 0.35 })
  drawArm(body, top, skin, 0, pose, cfg.extra === 'montre' ? ['#EDF1F7', '#3A4150'] : null)
  drawArm(body, top, skin, 1, pose, level >= 2 ? ['#E2C37F', '#A8874A'] : null)
  // the stride is the low point of the walk: everything above the legs drops one pixel
  stamp(b, body, { dy: pose === 'walk1' ? 1 : 0, seam: 0.3, seamFrom: 22 })
  return b
}

const CACHE_MAX = 400
const cache = new Map()

// Returns a canvas of (W + 2) * scale by (H + 2) * scale pixels.
export function renderAvatar(cfgIn, level = 0, scale = 4, { blink = false, crop = null, pose = 'idle', flip = false } = {}) {
  const cfg = normalize(cfgIn)
  if (!POSES.includes(pose)) pose = 'idle'
  const key = [...KEYS.map((k) => cfg[k]), gearTier(level), scale, !!blink, crop || '', pose, !!flip].join('|')
  const hit = cache.get(key)
  if (hit) { cache.delete(key); cache.set(key, hit); return hit } // most recent last
  const b = build(cfg, level, blink, pose)
  const GW = W + PAD * 2, GH = H + PAD * 2
  // outline grid
  const grid = new Array(GW * GH).fill(null)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) grid[(y + PAD) * GW + (flip ? W - 1 - x : x) + PAD] = b[y * W + x]
  const out = grid.slice()
  const n = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && grid[y * GW + x]
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (!grid[y * GW + x] && (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1))) out[y * GW + x] = OUTLINE
  }
  // optional crop to the head (rows 0..14)
  const rows = crop === 'head' ? 15 : GH
  const c = document.createElement('canvas')
  c.width = GW * scale
  c.height = rows * scale
  const ctx = c.getContext('2d')
  for (let y = 0; y < rows; y++) for (let x = 0; x < GW; x++) {
    const col = out[y * GW + x]
    if (!col) continue
    ctx.fillStyle = col
    ctx.fillRect(x * scale, y * scale, scale, scale)
  }
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value)
  cache.set(key, c)
  return c
}

function gearTier(level) { return level >= 6 ? 4 : level >= 4 ? 3 : level >= 3 ? 2 : level >= 2 ? 1 : 0 }

export function avatarURL(cfg, level, scale, opts) {
  return renderAvatar(cfg, level, scale, opts).toDataURL()
}

export const GEAR_STEPS = [
  { level: 2, label: 'Montre' },
  { level: 3, label: 'Chaîne' },
  { level: 4, label: 'Lunettes' },
  { level: 6, label: 'Couronne' },
]
