// Themes: chosen by hand, or "auto" which follows the hour of the day.
const KEY = 'moula.theme'

export const THEMES = [
  { id: 'nuit', label: 'Nuit', hours: '21 h – 6 h', paper: '#0a0908' },
  { id: 'aube', label: 'Aube', hours: '6 h – 9 h', paper: '#120908' },
  { id: 'jour', label: 'Jour', hours: '9 h – 18 h', paper: '#0a0d12' },
  { id: 'crepuscule', label: 'Crépuscule', hours: '18 h – 21 h', paper: '#0c0912' },
]

export function themeForHour(h) {
  if (h >= 6 && h < 9) return 'aube'
  if (h >= 9 && h < 18) return 'jour'
  if (h >= 18 && h < 21) return 'crepuscule'
  return 'nuit'
}

export function choice() {
  const c = localStorage.getItem(KEY)
  return c === 'auto' || THEMES.some((t) => t.id === c) ? c : 'auto'
}
export function setChoice(c) { localStorage.setItem(KEY, c) }
export function resolved() {
  const c = choice()
  return c === 'auto' ? themeForHour(new Date().getHours()) : c
}

// Applies the theme to <html> and the browser bar. Returns true if it changed.
export function applyTheme() {
  const id = resolved()
  const root = document.documentElement
  if (root.dataset.theme === id) return false
  root.dataset.theme = id
  const t = THEMES.find((x) => x.id === id)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.paper)
  return true
}
