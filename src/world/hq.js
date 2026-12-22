// Headquarters painter: one building per rank, painted once on small canvases.
// Two layers per building: the solid body (tinted by the light of the theme)
// and the lights (never tinted: windows, neon, lamps).
// The origin is the middle of the lot on the ground. All units are art pixels.

export const LOT = 92
export const HQ_W = 88
export const HQ_H = 214
const MID = HQ_W / 2

// light of each theme, multiplied over the solid layers
export const AMBIENT = {
  nuit: ['#a39aa0', '#8b7a6c'],
  aube: ['#ffc7a0', '#c98476'],
  jour: ['#ffffff', '#c3d0e2'],
  crepuscule: ['#dcb0dc', '#9a78bd'],
}
export const DARK = { nuit: 1, aube: 0.55, jour: 0.12, crepuscule: 0.9 }

function rng(seed) { let r = (seed % 2147483646) + 1; return () => ((r = (r * 16807) % 2147483647) / 2147483647) }

function layer(w = HQ_W, h = HQ_H) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return [c, c.getContext('2d')]
}

function tools(ctx) {
  // y counts up from the ground, like floors
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(MID + x, HQ_H - y - h, w, h) }
  const P = (x, y, c) => R(x, y, 1, 1, c)
  // checker dither to blend two tones
  const D = (x, y, w, h, c, m = 2) => { ctx.fillStyle = c; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j) % m === 0) ctx.fillRect(MID + x + i, HQ_H - y - h + j, 1, 1) }
  // block lit from the left: bright edge, dark right side with a dithered passage
  const B = (x, y, w, h, [base, dark, hi], side = Math.max(2, Math.round(w * 0.22))) => {
    R(x, y, w, h, base); R(x + w - side, y, side, h, dark); D(x + w - side - 2, y, 2, h, dark)
    R(x, y, 1, h, hi); R(x, y + h - 1, w - side, 1, hi)
  }
  return { R, P, D, B }
}

function bricks(t, x, y, w, h, c, rnd) {
  for (let j = 0; j < h; j += 3) for (let i = (j / 3) % 2 ? 0 : 3; i < w - 2; i += 6) if (rnd() < 0.5) t.R(x + i, y + j, 2 + Math.floor(rnd() * 2), 1, c)
}

// a window: dark glass on the solid layer, light on the light layer when lit
function win(s, l, x, y, w, h, lit, warm, glass = '#1d2430') {
  s.R(x, y, w, h, glass)
  s.R(x, y + h - 1, w, 1, '#0d1016')
  if (!lit) { s.P(x, y + h - 2, '#4a5870'); return }
  l.R(x, y, w, h - 1, warm)
  l.R(x, y, w, 1, '#a8703a')
  if (w > 2) l.P(x + w - 1, y + h - 2, '#fff2c4')
}
const WARM = ['#f2c063', '#ffd98a', '#e59a4a', '#f7cf7c']

// ---------- rank 0: cardboard, tarp and a barrel fire ----------
function broke(s, l, t, rnd, o) {
  // wooden fence behind
  for (let x = -40; x < 38; x += 6) { const h = 18 + Math.floor(rnd() * 4); s.B(x, 0, 5, h, ['#5a4430', '#3e2e20', '#74593f'], 2); s.P(x + 2, h - 4, '#2a1f15') }
  s.R(-41, 11, 80, 2, '#453424')
  // posters
  s.R(-36, 6, 7, 9, '#b9ad92'); s.R(-35, 11, 5, 2, '#8e3a30'); s.R(-35, 8, 4, 1, '#6b6250')
  // tarp tent
  for (let i = 0; i < 20; i++) { const w = 40 - i * 1.7; s.R(Math.round(-10 - w / 2), i, Math.round(w), 1, i % 5 === 4 ? '#24568a' : '#2f6ca8') }
  for (let i = 0; i < 20; i++) { const w = 40 - i * 1.7; s.R(Math.round(-10 + w / 2 - w * 0.3), i, Math.round(w * 0.3), 1, '#1f4a78') }
  for (let i = 0; i < 14; i++) s.R(-14 - Math.round((14 - i) * 0.35), i, Math.round((14 - i) * 0.9) + 2, 1, '#120f14')
  s.R(-12, 20, 3, 2, '#8a97a6')
  // boxes, more of them as money comes in
  const box = (x, y, w, h) => { s.B(x, y, w, h, ['#b98a55', '#8c6439', '#d7a970'], 3); s.R(x + Math.floor(w / 2) - 1, y + h - 4, 2, 4, '#e0c79a') }
  box(-38, 0, 12, 9)
  if (t > 0.15) box(-35, 9, 9, 7)
  if (t > 0.4) box(-26, 0, 8, 7)
  if (t > 0.7) box(24, 0, 12, 10)
  if (t > 0.88) box(26, 10, 9, 7)
  if (t > 0.55) { s.R(-3, 20, 1, 8, '#7d8794'); s.R(-6, 27, 7, 1, '#7d8794'); s.R(-5, 25, 5, 1, '#7d8794') }
  // barrel
  s.B(12, 0, 9, 11, ['#6b4a3a', '#452d24', '#8d6550'], 3); s.R(12, 3, 9, 1, '#3a251d'); s.R(12, 7, 9, 1, '#3a251d')
  l.R(14, 9, 1, 1, '#ff9a3c'); l.R(17, 5, 1, 1, '#ff7a2c')
  o.fire = [16.5, 11]
  o.top = 26
}

// ---------- rank 1: the food truck ----------
function hustler(s, l, t, rnd, o) {
  // back wall with graffiti
  s.B(-42, 0, 82, 26, ['#6d6874', '#4b4753', '#85808c'], 10); bricks(s, -42, 0, 74, 25, '#5a5561', rnd)
  s.R(-39, 14, 9, 2, '#c4577a'); s.R(-37, 11, 9, 2, '#4fb3a5'); s.R(-35, 17, 5, 2, '#d8b04a')
  // truck
  s.R(-26, 3, 50, 3, '#1b1a1f')
  s.B(-27, 5, 40, 28, ['#e0a83c', '#b07a22', '#f8d27a'], 5)
  s.R(-27, 12, 40, 2, '#f4ead2'); s.R(-27, 10, 40, 1, '#b3382f')
  s.B(13, 5, 12, 20, ['#e0a83c', '#b07a22', '#f8d27a'], 3)
  s.R(16, 15, 8, 8, '#273241'); s.R(17, 19, 3, 3, '#7b93ab'); s.R(24, 7, 2, 3, '#d8d4c8'); l.R(24, 8, 1, 1, '#fff0b8')
  // hatch and awning
  s.R(-22, 15, 26, 11, '#2a1c14'); l.R(-21, 16, 24, 9, '#ffcf77'); l.D(-21, 16, 24, 4, '#e79a45'); l.R(-21, 16, 24, 1, '#b26a2c')
  s.R(-15, 16, 3, 6, '#3a2a20'); s.R(-6, 16, 4, 4, '#3a2a20')
  for (let i = 0; i < 7; i++) { s.R(-24 + i * 4, 25, 4, 5, i % 2 ? '#f6efdf' : '#c23b32'); s.R(-24 + i * 4, 24, 4, 1, i % 2 ? '#cfc6b2' : '#8e2620') }
  s.R(-23, 13, 28, 2, '#8b5b34')
  for (const x of [-18, 14]) { s.R(x, 0, 8, 8, '#141318'); s.R(x + 2, 2, 4, 4, '#8d8f98'); s.P(x + 3, 4, '#d5d8de') }
  // roof sign
  s.B(-20, 33, 22, 8, ['#322a36', '#211b25', '#4d4252'], 3)
  for (let i = 0; i < 4; i++) l.R(-17 + i * 4 + (i > 1 ? 1 : 0), 35, 3, 4, i % 2 ? '#ff6f91' : '#ffd36b')
  // menu, stools, crates
  s.R(-38, 0, 8, 12, '#4a3524'); s.R(-37, 2, 6, 9, '#1c2320'); s.R(-36, 8, 4, 1, '#d8d4c8'); s.R(-36, 6, 3, 1, '#a9b0a8'); s.R(-36, 4, 4, 1, '#a9b0a8')
  if (t > 0.25) { s.R(29, 0, 1, 7, '#6d6f78'); s.R(27, 7, 5, 2, '#b3382f') }
  if (t > 0.6) { s.R(36, 0, 1, 7, '#6d6f78'); s.R(34, 7, 5, 2, '#b3382f') }
  // string lights between two posts
  s.R(-42, 0, 1, 46, '#3a3038'); s.R(39, 0, 1, 46, '#3a3038')
  o.bulbs = []
  for (let i = 0; i <= 16; i++) { const x = -41 + i * 5; const y = Math.round(45 - Math.sin((i / 16) * Math.PI) * 7); s.R(x, y, 5, 1, '#2b242b'); if (i > 0 && i < 16 && (t > 0.4 || i % 2)) o.bulbs.push([x, y - 2]) }
  o.smoke = [6, 34]
  o.top = 47
}

// ---------- rank 2: the corner shop ----------
function grinder(s, l, t, rnd, o) {
  const up = 2 + (t > 0.5 ? 1 : 0), fh = 14
  const w = 62, x0 = -31, base = 24, h = base + up * fh
  const pal = ['#9a4c3a', '#6c2f28', '#bd6a4f']
  s.B(x0, 0, w, h, pal, 12); bricks(s, x0 + 1, base, w - 12, h - base - 1, '#7f3b30', rnd)
  // cornice
  s.B(x0 - 2, h, w + 4, 4, ['#d9c8a4', '#a08e6c', '#f2e5c6'], 12); for (let i = 0; i < w; i += 5) s.R(x0 + i, h - 2, 2, 2, '#b9a884')
  // shop front
  s.R(x0 + 2, 0, w - 4, base - 4, '#241c1e')
  s.R(x0 + 4, 3, 24, 15, '#131a22'); l.R(x0 + 5, 4, 22, 13, '#ffd587'); l.D(x0 + 5, 4, 22, 5, '#ea9f4e'); l.R(x0 + 5, 4, 22, 1, '#b86f34')
  for (const [i, c] of [[7, '#6a3d2a'], [12, '#305d6b'], [17, '#7a2b38'], [22, '#4d6230']]) { l.R(x0 + i, 5, 3, 4, c); l.R(x0 + i, 11, 3, 3, c) }
  l.R(x0 + 5, 10, 22, 1, '#8b5a30')
  s.R(x0 + 31, 0, 11, 18, '#3a2a26'); l.R(x0 + 33, 3, 7, 13, '#ffca72'); l.R(x0 + 33, 3, 7, 3, '#c67c3a'); s.P(x0 + 41, 8, '#e2c37f')
  s.R(x0 + 45, 3, 13, 15, '#131a22'); l.R(x0 + 46, 4, 11, 13, '#ffd587'); l.R(x0 + 48, 5, 7, 7, '#a4532f'); l.R(x0 + 50, 12, 3, 2, '#a4532f')
  // awning
  for (let i = 0; i < 16; i++) { const c = i % 2 ? '#efe6d2' : '#1f6b5c'; s.R(x0 - 1 + i * 4, 19, 4, 5, c); s.R(x0 - 1 + i * 4, 18, 3, 1, i % 2 ? '#c2b79f' : '#154b41') }
  // floors
  let k = 0
  for (let f = 0; f < up; f++) for (let i = 0; i < 4; i++) {
    const x = x0 + 5 + i * 14, y = base + 3 + f * fh
    s.R(x - 1, y - 1, 9, 1, '#d9c8a4'); s.R(x - 1, y + 9, 9, 1, '#6c2f28')
    win(s, l, x, y, 7, 9, o.lit(k++), WARM[(i + f) % 4]); s.R(x + 3, y, 1, 9, '#5b2a24')
  }
  // vertical neon
  s.R(x0 + w, base + 4, 8, 28, '#1a151c'); s.R(x0 + w - 1, base + 26, 2, 1, '#555')
  o.neon = { x: x0 + w + 2, y: base + 6, h: 24, c: '#ff5f7e' }
  // roof
  s.B(-22, h + 4, 12, 3, ['#4b3b33', '#33271f', '#6a564b'], 3); s.B(-21, h + 7, 10, 11, ['#8a5f3e', '#5e3f28', '#aa7a52'], 3); s.R(-21, h + 11, 10, 1, '#4a3120'); s.R(-19, h + 18, 6, 2, '#5b4230'); s.R(-17, h + 20, 2, 1, '#5b4230')
  if (t > 0.3) { s.B(10, h + 4, 11, 6, ['#8f939c', '#62666f', '#b5b9c2'], 3); s.R(12, h + 6, 5, 2, '#4a4d55') }
  o.smoke = [18, h + 10]
  o.top = h + 22
}

// ---------- rank 3: the brick building with a fire escape ----------
function elite(s, l, t, rnd, o) {
  const floors = 6 + Math.round(t * 3), fh = 12, base = 18
  const x0 = -28, w = 56, h = base + floors * fh
  s.B(x0, 0, w, h, ['#7a5a4a', '#4d372f', '#9b7762'], 13); bricks(s, x0 + 1, base, w - 14, h - base, '#664839', rnd)
  s.B(x0 - 1, 0, w + 2, base, ['#c8b48c', '#8f7d5c', '#e6d5b0'], 13); s.R(x0 - 2, base, w + 4, 2, '#e6d5b0'); s.R(x0 - 2, base - 1, w + 4, 1, '#7c6b4c')
  for (let i = 0; i < 3; i++) s.R(x0, 5 + i * 5, w - 12, 1, '#ab976f')
  // lobby
  s.R(-9, 0, 18, 15, '#2b211c'); l.R(-7, 0, 14, 12, '#ffd587'); l.R(-7, 0, 14, 3, '#cf8a43'); s.R(-1, 0, 2, 13, '#2b211c'); s.R(-12, 15, 24, 2, '#7d1f2b'); s.R(-12, 14, 24, 1, '#561019')
  l.R(-14, 9, 2, 3, '#ffe9a8'); l.R(12, 9, 2, 3, '#ffe9a8')
  win(s, l, -24, 4, 7, 9, o.lit(0), WARM[1]); win(s, l, 17, 4, 7, 9, o.lit(1), WARM[0])
  let k = 2
  for (let f = 0; f < floors; f++) for (let i = 0; i < 5; i++) {
    const x = x0 + 4 + i * 10, y = base + 4 + f * fh
    s.R(x - 1, y - 1, 8, 1, '#c8b48c'); s.R(x, y + 7, 6, 1, '#4d372f')
    win(s, l, x, y, 6, 7, o.lit(k++), WARM[(i * 3 + f) % 4])
  }
  // fire escape on the left
  for (let f = 0; f < floors - 1; f++) {
    const y = base + 2 + f * fh
    s.R(x0 - 1, y, 20, 1, '#17161a'); s.R(x0 - 1, y + 4, 20, 1, '#26242a'); for (let i = 0; i < 20; i += 4) s.R(x0 - 1 + i, y, 1, 5, '#26242a')
    for (let i = 0; i < 11; i++) s.P(x0 + 2 + (f % 2 ? 12 - i : i), y + i, '#17161a')
  }
  s.B(x0 - 3, h, w + 6, 4, ['#c8b48c', '#8f7d5c', '#e6d5b0'], 14); s.R(x0 - 1, h - 2, w + 2, 2, '#8f7d5c')
  // roof terrace
  s.R(-22, h + 4, 16, 1, '#5b4230'); for (const x of [-21, -16, -11]) { s.R(x, h + 5, 4, 3, '#3f6b3c'); s.R(x + 1, h + 8, 2, 2, '#5a8c50') }
  s.R(2, h + 4, 1, 12, '#6b4a34'); s.R(-4, h + 15, 13, 2, '#c23b32'); s.R(-2, h + 17, 9, 1, '#e6675a')
  s.B(14, h + 4, 10, 8, ['#6a6f78', '#464a52', '#8d929b'], 3)
  o.beacon = [18, h + 13]
  o.top = h + 20
}

// ---------- rank 4: the glass tower with its helipad ----------
function bossman(s, l, t, rnd, o) {
  const floors = 13 + Math.round(t * 4), fh = 8, base = 20
  const x0 = -25, w = 50, h = base + floors * fh
  s.B(x0 - 5, 0, w + 10, base, ['#2c3340', '#1a1f29', '#4a5568'], 13); s.R(x0 - 6, base, w + 12, 2, '#6b7890')
  l.R(x0 - 2, 2, 17, 14, '#ffdf9c'); l.R(x0 - 2, 2, 17, 4, '#d9984e'); l.R(8, 2, 17, 14, '#ffdf9c'); l.R(8, 2, 17, 4, '#d9984e')
  for (let i = 0; i < 4; i++) { s.R(x0 + 2 + i * 4, 2, 1, 14, '#2c3340'); }
  s.R(-7, 0, 13, 17, '#12161d'); l.R(-5, 0, 9, 14, '#fff0c0'); l.R(-5, 0, 9, 3, '#e0a65c'); s.R(-1, 0, 1, 14, '#12161d')
  // curtain wall
  s.B(x0, base + 2, w, h - base - 2, ['#33506b', '#1c2e42', '#6f97b8'], 14)
  s.D(x0 + 2, base + 2, 12, h - base - 3, '#456a8a', 3)
  let k = 0
  for (let f = 0; f < floors; f++) {
    const y = base + 3 + f * fh
    s.R(x0, y - 1, w, 1, '#16222f')
    for (let i = 0; i < 9; i++) {
      const x = x0 + 2 + i * 5.3 | 0
      const on = o.lit(k++)
      if (on) { l.R(x, y, 4, 6, i % 3 ? '#ffe0a0' : '#cfe7f2'); l.R(x, y, 4, 2, i % 3 ? '#d99c52' : '#7fa8c0') }
      else s.R(x, y + 4, 2, 1, '#8fb4d0')
    }
  }
  // reflection band
  for (let i = 0; i < h - base - 6; i++) if (i % 2 === 0) s.R(x0 + 6 + Math.floor(i / 5) % 26, base + 4 + i, 3, 1, 'rgba(190,220,240,0.22)')
  s.B(x0 - 1, h, w + 2, 5, ['#3b4657', '#242c39', '#6b7890'], 14)
  // helipad
  s.R(-6, h + 5, 12, 5, '#2c3340'); s.B(-20, h + 10, 40, 3, ['#59657a', '#363f4f', '#8b98ae'], 10)
  o.pad = [0, h + 13]
  l.R(-20, h + 12, 2, 1, '#7dff9a'); l.R(18, h + 12, 2, 1, '#7dff9a')
  if (t > 0.35) { o.heli = [0, h + 13] }
  o.beacon = [-17, h + 7]
  o.top = h + 28
}

// ---------- rank 5: the gold art deco tower ----------
function gazo(s, l, t, rnd, o) {
  const G = ['#c4984a', '#7c5a26', '#f3d58e'], K = ['#2a2420', '#171311', '#4a4038']
  const tiers = [[60, 46], [46, 44], [32, 30 + Math.round(t * 10)], [18, 16]]
  let y = 0, k = 0
  tiers.forEach(([w, h], n) => {
    const x = -w / 2
    s.B(x, y, w, h, K, Math.round(w * 0.24))
    const cols = Math.floor(w / 8)
    for (let i = 0; i <= cols; i++) { const xx = Math.round(x + 1 + i * ((w - 4) / cols)); s.R(xx, y, 2, h, i > cols * 0.74 ? G[1] : G[0]); s.R(xx, y, 1, h, i > cols * 0.74 ? G[0] : G[2]) }
    for (let i = 0; i < cols; i++) for (let j = n ? 3 : 24; j < h - 5; j += 8) {
      const xx = Math.round(x + 4 + i * ((w - 4) / cols))
      const on = o.lit(k++)
      if (on) { l.R(xx, y + j, 3, 5, '#ffe3a0'); l.R(xx, y + j, 3, 1, '#c98b3e') } else s.R(xx, y + j, 3, 5, '#0e0c0b')
    }
    s.B(x - 2, y + h - 3, w + 4, 3, G, 10)
    // fan ornament on the setback
    if (n < 3) for (let i = 0; i < 5; i++) { s.R(Math.round(x + 1 + i * 1.5), y + h, 1, 4 - Math.abs(i - 2), G[2]); s.R(Math.round(x + w - 8 + i * 1.5), y + h, 1, 4 - Math.abs(i - 2), G[0]) }
    y += h
  })
  // entrance
  s.R(-13, 0, 26, 21, '#171311'); for (let i = 0; i < 6; i++) { s.R(-13 + i * 2, 21 + i * 1, 26 - i * 4, 1, G[i % 2 ? 0 : 2]) }
  l.R(-9, 0, 18, 17, '#ffe7ab'); l.R(-9, 0, 18, 5, '#dca052'); s.R(-1, 0, 2, 17, G[1]); s.R(-9, 12, 18, 1, G[0])
  s.R(-5, 0, 10, 1, '#8e1f2a')
  // crown and spire
  for (let i = 0; i < 9; i++) s.R(-8 + i, y + i, 17 - i * 2, 1, i % 2 ? G[0] : G[2])
  s.R(0, y + 9, 1, 14, G[2]); s.R(-1, y + 9, 3, 3, G[0])
  o.beacon = [0, y + 23]
  o.beams = [[-26, 47], [26, 47]]
  o.top = y + 24
}

// ---------- rank 6: the celestial palace ----------
function dragon(s, l, t, rnd, o) {
  const J = ['#1f7a68', '#114a43', '#48b498'], V = ['#9c2b2b', '#611619', '#c9493e'], G = ['#d9a94e', '#8d6426', '#ffe09a']
  const lift = 26
  // stairs in the clouds
  for (let i = 0; i < lift; i += 3) { const w = 22 - i * 0.25; s.R(Math.round(-w / 2), i, Math.round(w), 2, '#d9cdb4'); s.R(Math.round(-w / 2), i + 2, Math.round(w), 1, '#8d8068') }
  s.B(-34, lift - 5, 68, 5, ['#cfc3a8', '#8b7f68', '#f3ead4'], 16)
  let y = lift, k = 0
  const tiers = [[58, 29], [49, 27], [40, 25], [31, 23], [22, 20], [13, 17]]
  tiers.forEach(([w, h], n) => {
    const x = -w / 2
    s.B(x, y, w, h - 7, V, Math.round(w * 0.22))
    const cols = Math.max(2, Math.floor(w / 9))
    for (let i = 0; i <= cols; i++) s.R(Math.round(x + i * ((w - 2) / cols)), y, 2, h - 7, i > cols * 0.75 ? G[1] : G[0])
    for (let i = 0; i < cols; i++) {
      const xx = Math.round(x + 3 + i * ((w - 2) / cols)), ww = Math.max(3, Math.floor(w / cols) - 4)
      if (n === 0 && i === Math.floor(cols / 2)) { l.R(xx - 1, y, ww + 2, h - 9, '#fff0c0'); l.R(xx - 1, y, ww + 2, 3, '#e8a552'); continue }
      if (o.lit(k++)) { l.R(xx, y + 4, ww, h - 14, '#ffd98a'); l.R(xx, y + 4, ww, 1, '#d08a3c'); s.R(xx, y + 4, ww, h - 14, '#5b1a1a') } else s.R(xx, y + 4, ww, h - 14, '#2c0c10')
    }
    // curved roof
    const ry = y + h - 7
    for (let j = 0; j < 7; j++) {
      const rw = w + 14 - j * 3.4
      s.R(Math.round(-rw / 2), ry + j, Math.round(rw), 1, j % 2 ? J[0] : J[1]); s.R(Math.round(rw / 2 - rw * 0.25), ry + j, Math.round(rw * 0.25), 1, J[1])
      if (j > 3) s.R(Math.round(-rw / 2), ry + j, Math.round(rw * 0.4), 1, J[2])
    }
    s.R(Math.round(-(w + 14) / 2), ry, w + 14, 1, G[0])
    for (const d of [-1, 1]) { const ex = d * (w + 14) / 2; s.R(Math.round(ex) - (d > 0 ? 0 : 1), ry + 1, 2, 1, G[2]); s.R(Math.round(ex + d) - (d > 0 ? 0 : 1), ry + 2, 2, 2, G[2]) }
    l.R(Math.round(-(w + 10) / 2), ry - 3, 2, 3, '#ff8a4a'); l.R(Math.round((w + 10) / 2) - 2, ry - 3, 2, 3, '#ff8a4a')
    y += h
  })
  s.R(-2, y, 4, 3, G[0]); s.R(-1, y + 3, 2, 5, G[2]); l.R(-2, y + 8, 4, 4, '#fff3c4'); l.R(-1, y + 7, 2, 6, '#ffffff')
  o.orb = [0, y + 10]
  o.clouds = true
  o.dragon = { y0: lift + 14, y1: y + 6 }
  o.top = y + 16
}

const PAINT = [broke, hustler, grinder, elite, bossman, gazo, dragon]
const cache = new Map()

// lights: how many windows are lit (one per entry), seed: stable per player
export function hq(rank, t = 0, { theme = 'nuit', seed = 1, lights = 12 } = {}) {
  const step = Math.round(t * 20) / 20
  const key = [rank, step, theme, seed, lights].join('|')
  const hit = cache.get(key); if (hit) return hit
  const [solid, sc] = layer(), [glow, gc] = layer()
  const rnd = rng(seed * 97 + rank * 13)
  // window order is a stable shuffle, so a new entry lights one more window
  const order = []
  const lr = rng(seed * 31 + 7)
  for (let i = 0; i < 240; i++) order.push(lr())
  const o = { lit: (i) => order[i % 240] < Math.min(0.92, 0.12 + lights * 0.028) }
  PAINT[Math.min(6, rank)](tools(sc), tools(gc), step, rnd, o)
  // light of the hour: multiplied from the sky side down to the street
  const [hi, lo] = AMBIENT[theme] || AMBIENT.nuit
  const [mask, mc] = layer(); mc.drawImage(solid, 0, 0)
  const g = sc.createLinearGradient(0, HQ_H - o.top, 0, HQ_H); g.addColorStop(0, hi); g.addColorStop(1, lo)
  sc.globalCompositeOperation = 'multiply'; sc.fillStyle = g; sc.fillRect(0, 0, HQ_W, HQ_H)
  sc.globalCompositeOperation = 'destination-in'; sc.drawImage(mask, 0, 0)
  // one-pixel dark outline so the building stands out from the skyline
  const [out, oc] = layer()
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) oc.drawImage(solid, dx, dy)
  oc.globalCompositeOperation = 'source-in'; oc.fillStyle = '#0b0810'; oc.fillRect(0, 0, HQ_W, HQ_H)
  oc.globalCompositeOperation = 'source-over'; oc.drawImage(solid, 0, 0)
  oc.globalAlpha = theme === 'jour' ? 0.72 : 1; oc.drawImage(glow, 0, 0); oc.globalAlpha = 1
  const res = { img: out, ...o, rank }
  if (cache.size > 90) cache.clear()
  cache.set(key, res)
  return res
}
