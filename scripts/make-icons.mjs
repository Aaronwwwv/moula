// Writes the app icons (a pixel gold coin stack on black) as PNG, no dependency.
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const PAL = { o: [58, 42, 16], h: [244, 219, 152], g: [217, 184, 110], m: [184, 148, 79], s: [138, 106, 50], d: [94, 70, 32] }
const BG = [10, 9, 8]
const EDGE = ['oggmmgmmgmmgso', 'ohmsmmsmmsmmdo', 'ossdssdssdssdo']
const TOP = ['..oooooooooo..', '.ohhhggggggso.', 'ohggmmmmmmggso', 'ogmmgmmmmmmmdo']

function art() {
  // 24 x 24 art grid: three stacks of coins, the middle one tallest
  const N = 24, g = Array.from({ length: N }, () => Array(N).fill(null))
  const put = (rows, x0, y0) => rows.forEach((r, y) => [...r].forEach((k, x) => { if (k !== '.' && g[y0 + y]?.[x0 + x] !== undefined) g[y0 + y][x0 + x] = PAL[k] }))
  const stack = (x0, n) => {
    const bottom = 20
    for (let i = 0; i < n; i++) put(EDGE, x0, bottom - 3 - i * 2)
    put(TOP, x0, bottom - 3 - (n - 1) * 2 - 3)
  }
  stack(-3, 3); stack(13, 4); stack(5, 6)
  return g
}

function png(size, pad) {
  const g = art(), N = 24
  const inner = size - pad * 2, s = Math.floor(inner / N), off = Math.floor((size - s * N) / 2)
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const ax = Math.floor((x - off) / s), ay = Math.floor((y - off) / s)
      const c = (ax >= 0 && ay >= 0 && ax < N && ay < N && g[ay][ax]) || BG
      const i = y * (size * 3 + 1) + 1 + x * 3
      raw[i] = c[0]; raw[i + 1] = c[1]; raw[i + 2] = c[2]
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icon-192.png', png(192, 18))
writeFileSync('public/icons/icon-512.png', png(512, 48))
writeFileSync('public/icons/icon-512-maskable.png', png(512, 104))
writeFileSync('public/icons/apple-touch-icon.png', png(180, 16))
console.log('icons ok')
