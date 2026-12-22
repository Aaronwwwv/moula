// Ranks by net earnings in euros. The level is the rank index.
export const RANKS = [
  [0, 'Broke'],
  [1500, 'Hustler'],
  [2500, 'Grinder'],
  [4500, 'Elite'],
  [15000, 'Bossman'],
  [40000, 'Gazo'],
  [100000, 'Dragon céleste'],
]
// the headquarters of each rank
export const PLACES = ['Le coin de rue', 'Le food truck', 'La boutique', 'L’immeuble', 'La tour', 'Le gratte-ciel d’or', 'Le palais céleste']
export const MAX_LEVEL = RANKS.length - 1
export const TITLES = RANKS.map((r, i) => [i, r[1]])

export function levelOf(total) {
  let l = 0
  for (let i = 0; i < RANKS.length; i++) if (total >= RANKS[i][0]) l = i
  return l
}

export function threshold(level) { return RANKS[Math.min(level, MAX_LEVEL)][0] }

export function progress(total) {
  const lvl = levelOf(total)
  if (lvl === MAX_LEVEL) return { level: lvl, from: threshold(lvl), to: null, t: 1, left: 0, max: true }
  const a = threshold(lvl), b = threshold(lvl + 1)
  const t = total > 0 ? (total - a) / (b - a) : 0
  return { level: lvl, from: a, to: b, t: Math.max(0, Math.min(1, t)), left: Math.ceil(Math.max(0, b - Math.max(0, total))), max: false }
}

export function titleOf(level) { return RANKS[Math.min(level, MAX_LEVEL)][1] }

const fmt0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const fmt2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

export function euros(v, { sign = false, cents = false } = {}) {
  const n = Number(v) || 0
  const s = (cents ? fmt2 : fmt0).format(cents ? Math.abs(n) : Math.floor(Math.abs(n) + 1e-6))
  if (!cents && Math.abs(n) < 1) return '0 €'
  const pre = n < 0 ? '−' : sign && n > 0 ? '+' : ''
  return pre + s + ' €'
}
