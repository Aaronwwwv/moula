// Level n is reached at 25 * n^2 euros of net earnings.
// 1: 25 €, 2: 100 €, 5: 625 €, 10: 2 500 €, 20: 10 000 €, 30: 22 500 €.
const K = 25

export function levelOf(total) {
  if (!(total > 0)) return 0
  return Math.floor(Math.sqrt(total / K))
}

export function threshold(level) { return K * level * level }

export function progress(total) {
  const lvl = levelOf(total)
  const a = threshold(lvl), b = threshold(lvl + 1)
  const t = total > 0 ? (total - a) / (b - a) : 0
  return { level: lvl, from: a, to: b, t: Math.max(0, Math.min(1, t)), left: Math.max(0, b - Math.max(0, total)) }
}

const TITLES = [
  [0, 'Fauché'],
  [1, 'Débrouillard'],
  [3, 'Hustler'],
  [5, 'Entrepreneur'],
  [8, 'Patron'],
  [12, 'Investisseur'],
  [15, 'Magnat'],
  [20, 'Tycoon'],
  [30, 'Légende'],
]

export function titleOf(level) {
  let t = TITLES[0][1]
  for (const [l, name] of TITLES) if (level >= l) t = name
  return t
}

const fmt0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const fmt2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

export function euros(v, { sign = false, cents = false } = {}) {
  const n = Number(v) || 0
  const s = (cents ? fmt2 : fmt0).format(Math.abs(n))
  const pre = n < 0 ? '−' : sign && n > 0 ? '+' : ''
  return pre + s + ' €'
}
