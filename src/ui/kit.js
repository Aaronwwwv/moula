// Small interface kit: icons, toasts, bottom sheets with drag, counters.
import {
  createElement, Trophy, ScrollText, Plus, User, Users, Bell, Share2, Share, Download, Copy, X, Trash2, LogOut, Shuffle, Check, Link, Database,
  ArrowLeft, RefreshCw, Info, UserPlus, Settings, Building2, Swords, Lock, Delete, Pencil, Play, Shirt, Target, ChevronRight, CloudOff, Volume2, Calendar, StickyNote, ImageDown, Flame,
} from 'lucide'
import { normalize, renderAvatar } from '../avatar.js'
import { play } from '../sound.js'

export const $ = (s, r = document) => r.querySelector(s)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const ICONS = { Trophy, ScrollText, Plus, User, Users, Bell, Share2, Share, Download, Copy, X, Trash2, LogOut, Shuffle, Check, Link, Database, ArrowLeft, RefreshCw, Info, UserPlus, Settings, Building2, Swords, Lock, Delete, Pencil, Play, Shirt, Target, ChevronRight, CloudOff, Volume2, Calendar, StickyNote, ImageDown, Flame }
const iconCache = {}
export function icon(name, size = 18) {
  const k = name + size
  if (!iconCache[k]) {
    const el = createElement(ICONS[name])
    el.setAttribute('width', size); el.setAttribute('height', size); el.setAttribute('aria-hidden', 'true')
    iconCache[k] = el.outerHTML
  }
  return iconCache[k]
}
const urls = new Map()
export function avatarSrc(cfg, level, scale, opts = {}) {
  const k = JSON.stringify(normalize(cfg)) + level + '|' + scale + JSON.stringify(opts)
  if (!urls.has(k)) { if (urls.size > 500) urls.clear(); urls.set(k, renderAvatar(cfg, level, scale, opts).toDataURL()) }
  return urls.get(k)
}
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- dates in words ----------
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
export function shortDay(key) { const [, m, d] = key.split('-').map(Number); return (d === 1 ? '1er' : d) + ' ' + ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][m - 1] }
export function dayLabel(key, today, yesterday) {
  if (key === today) return "aujourd'hui"
  if (key === yesterday) return 'hier'
  const d = new Date(key + 'T12:00:00Z')
  return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + (key.slice(0, 4) !== today.slice(0, 4) ? ' ' + key.slice(0, 4) : '')
}
export const monthLabel = (m) => MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4)

// ---------- toasts ----------
export function toast(html, { ms = 3000, onTap, cls = '' } = {}) {
  let box = $('.toasts')
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box) }
  while (box.children.length > 2) box.firstChild.remove()
  const t = document.createElement(onTap ? 'button' : 'div')
  t.className = 'toast ' + cls; t.innerHTML = html
  box.append(t)
  const go = () => { if (t.classList.contains('out')) return; t.classList.add('out'); setTimeout(() => t.remove(), 380) }
  if (onTap) t.addEventListener('click', () => { onTap(); go() })
  setTimeout(go, ms)
}
export const fail = (msg) => { play('error'); toast(esc(msg), { cls: 'bad', ms: 3600 }) }

// ---------- layers: sheets and full screens share the back button and Escape ----------
// One history entry stands for "something is open", whatever the number of layers,
// so opening a sheet right after closing another never loses the back button.
const stack = []
let held = false, ignore = 0, idle = 0
function hold() { if (!held) { held = true; history.pushState({ layer: 1 }, '') } }
function pushLayer(close) { clearTimeout(idle); stack.push(close); hold(); document.getElementById('app').inert = true }
function dropLayer(close) {
  const i = stack.indexOf(close); if (i < 0) return
  stack.splice(i, 1)
  if (stack.length) return
  document.getElementById('app').inert = false
  clearTimeout(idle); idle = setTimeout(() => { if (!stack.length && held) { held = false; ignore++; history.back() } }, 250)
}
addEventListener('popstate', () => {
  if (ignore) { ignore--; return }
  if (!held) return
  held = false; stack[stack.length - 1]?.()
  if (stack.length) hold()
})
addEventListener('keydown', (e) => { if (e.key === 'Escape') stack[stack.length - 1]?.() })
export const layers = () => stack.length

// Full screen layer: rank up, recap, race.
export function screen(cls, html, { onClose } = {}) {
  const el = document.createElement('div')
  el.className = 'screen ' + cls; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1
  el.innerHTML = html; document.body.append(el)
  const back = document.activeElement
  let done = false
  const close = () => { if (done) return; done = true; dropLayer(close); el.classList.add('out'); onClose?.(); setTimeout(() => el.remove(), 480); back?.focus?.({ preventScroll: true }) }
  pushLayer(close); el.focus({ preventScroll: true })
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close() })
  return { el, close }
}

// Bottom sheet: drag down anywhere at the top of its scroll to dismiss.
export function sheet(html, { onMount, onClose, cls = '', label = '' } = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'sheet-wrap'
  wrap.innerHTML = `<div class="sheet-bg"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1"><div class="grip"></div>${html}</div>`
  document.body.append(wrap)
  const el = wrap.querySelector('.sheet'), bg = wrap.querySelector('.sheet-bg'), back = document.activeElement
  play('open')
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')))
  let done = false
  const close = () => {
    if (done) return; done = true
    dropLayer(close); play('close')
    el.style.transform = ''; bg.style.opacity = ''
    wrap.classList.remove('open'); wrap.classList.add('closing')
    onClose?.(); setTimeout(() => wrap.remove(), 420); back?.focus?.({ preventScroll: true })
  }
  pushLayer(close); el.focus({ preventScroll: true })
  bg.addEventListener('click', () => close())
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close() })
  // drag: closes past a quarter of the height or on a quick flick
  let d = null
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 || e.target.closest('input, textarea, .nodrag')) return
    let n = e.target; while (n && n !== el) { if (n.scrollTop > 0) return; n = n.parentElement }
    d = { y: e.touches[0].clientY, x: e.touches[0].clientX, t: performance.now(), top: el.scrollTop, on: false, dy: 0 }
  }, { passive: true })
  el.addEventListener('touchmove', (e) => {
    if (!d) return
    const dy = e.touches[0].clientY - d.y, dx = e.touches[0].clientX - d.x
    if (!d.on) { if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { d = null; return } if (dy < -4 || d.top > 0) { d = null; return } if (dy < 7) return; d.on = true; wrap.classList.add('drag') }
    if (e.cancelable) e.preventDefault()
    d.dy = Math.max(0, dy - 7); el.style.transform = `translate(-50%, ${d.dy}px)`; bg.style.opacity = String(1 - d.dy / el.offsetHeight)
  }, { passive: false })
  const end = () => { if (!d) return; const { on, dy, t } = d; d = null; wrap.classList.remove('drag'); if (!on) return; const v = dy / (performance.now() - t); if (dy > el.offsetHeight * 0.25 || (v > 0.5 && dy > 30)) close(); else { el.style.transform = ''; bg.style.opacity = '' } }
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
  onMount?.(el, close)
  return close
}

// ---------- counters ----------
export function countUp(el, from, to, fmt, ms = 900) {
  if (still() || from === to) { el.textContent = fmt(to); return }
  const t0 = performance.now(), id = (el._n = (el._n || 0) + 1)
  const f = (t) => { if (el._n !== id || !el.isConnected) return; const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4; el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); else el.textContent = fmt(to) }
  requestAnimationFrame(f)
}
export async function copy(text, ok) { try { await navigator.clipboard.writeText(text); toast(ok) } catch { fail('Copie impossible') } }

// a full stop before something that cannot be undone
export function confirmSheet(title, text, action, onYes, danger = true) {
  sheet(`<h2 class="sheet-title">${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ''}
    <div class="row2"><button class="btn" data-close>Annuler</button><button class="btn ${danger ? 'red' : 'primary'}" id="yes">${esc(action)}</button></div>`,
  { label: title, onMount(el, close) { el.querySelector('#yes').onclick = () => { close(); onYes() } } })
}
