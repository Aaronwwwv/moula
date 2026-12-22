import '@fontsource/syne/700.css'
import '@fontsource/syne/800.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/silkscreen/400.css'
import './style.css'

import { state, me, game, story, totalOf } from './state.js'
import { $, esc, icon, avatarSrc, toast, layers, still, fail } from './ui/kit.js'
import { euros, levelOf, titleOf, progress } from './levels.js'
import { hqStill, seedOf } from './world/city.js'
import { buildSprites, mountSky, sprites, picto } from './sprites.js'
import { resolved, applyTheme } from './themes.js'
import { tafOf } from './game.js'
import { play } from './sound.js'
import { setGo } from './nav.js'
import { local } from './notify.js'
import { keepAddress, offerInstall } from './install.js'
import { viewVille, unmountVille, celebrate, forgetCam } from './views/ville.js'
import { viewDuel } from './views/duel.js'
import { viewFeed, REACTS } from './views/feed.js'
import { viewMoi } from './views/moi.js'
import { openAdd } from './views/add.js'
import { openLigue } from './views/ligue.js'
import { openRanks, recapReady } from './views/overlays.js'
import { wire, reboot, takeInvite } from './views/accueil.js'

const app = document.getElementById('app')
history.scrollRestoration = 'manual'
buildSprites(3)
applyTheme()

// ---------- shell ----------
const TABS = [['ville', 'Building2', 'Ville'], ['duel', 'Swords', 'Duel'], null, ['fil', 'ScrollText', 'Fil'], ['moi', 'User', 'Moi']]
const VIEWS = { ville: viewVille, duel: viewDuel, fil: viewFeed, moi: viewMoi }

function shell() {
  unmountVille(); forgetCam(); scrollTo(0, 0)
  state.tab = 'ville'
  document.body.classList.add('in')
  app.innerHTML = `<div class="shell">
    <header class="top"><div class="top-l"><b>${esc(state.store.league.name)}</b><span id="live"></span></div>
      <div class="top-r"><button class="flamebtn" id="flame"></button><button class="info-btn" id="info" aria-label="Rangs et règles">${icon('Info', 18)}</button><button class="info-btn" id="gear" aria-label="Réglages de la ligue">${icon('Settings', 18)}</button></div></header>
    <main id="view"></main>
    <nav class="tabbar" aria-label="Navigation"><i class="ind" aria-hidden="true"></i>${TABS.map((t) => (t ? `<button class="tab" data-tab="${t[0]}">${icon(t[1], 21)}<span>${t[2]}</span></button>` : `<button class="add" id="add" aria-label="Ajouter un montant">${icon('Plus', 28)}</button>`)).join('')}</nav></div>`
  $('#info').onclick = openRanks
  $('#gear').onclick = () => openLigue()
  $('#flame').onclick = () => go('duel')
  $('.tabbar').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); else if (e.target.closest('#add')) openAdd() }
  live(); render(true); keepAddress(); offerInstall(); warm()
  // home screen shortcut on Android
  if (new URLSearchParams(location.search).has('add')) { history.replaceState(null, '', location.pathname); setTimeout(openAdd, 700) }
}
// Draws the characters and buildings of the other tabs in small steps, so
// that the first visit is instant.
function warm() {
  const s = state.store, jobs = []
  for (const [k, n] of [['feu', 2], ['feu', 5], ['gel', 2], ['coupe', 1], ['sous', 2], ['roi', 2], ['oeil', 2]]) jobs.push(() => { picto(k, n); picto(k, n, true) })
  for (const p of s.players) {
    const all = totalOf(p.id), t = progress(all)
    jobs.push(() => avatarSrc(p.avatar, t.level, 2, { crop: 'head' }), () => avatarSrc(p.avatar, t.level, 4, {}), () => avatarSrc(p.avatar, t.level, 4, { flip: true }),
      () => hqStill(t.level, t.t, { theme: resolved(), seed: seedOf(p.id), lights: s.entries.filter((e) => e.player_id === p.id).length }))
  }
  const step = () => { if (state.store !== s || !jobs.length) return; if (!document.hidden) jobs.shift()(); setTimeout(step, 90) }
  setTimeout(step, 1600)
}
function go(tab, anchor) {
  if (tab === 'ligue') return openLigue(anchor)
  if (!$('.shell')) return
  if (state.tab === tab) { scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); return }
  play('tap')
  if (state.tab === 'ville') unmountVille()
  state.tab = tab; render(true)
}
setGo(go)

function render(fresh) {
  const v = $('#view'); if (!v || !me()) return
  for (const b of document.querySelectorAll('.tab')) { const on = b.dataset.tab === state.tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current') }
  $('.tabbar').dataset.at = state.tab
  if (fresh) { scrollTo(0, 0); v.className = 'v-' + state.tab; v.onclick = null }
  VIEWS[state.tab](v, fresh)
  if (fresh && !still()) v.classList.add('enter'); else v.classList.remove('enter')
  const f = game().flame(), mine = tafOf(me())[game().today] != null
  $('#flame').innerHTML = `<img src="${picto('feu', 2, !f.n)}" alt=""><b>${f.n}</b>`; $('#flame').setAttribute('aria-label', `Flamme : ${f.n} jour${f.n > 1 ? 's' : ''}`)
  $('[data-tab="duel"]').classList.toggle('dot', !mine || !!recapReady())
}
function live() {
  const el = $('#live'); if (!el) return
  const s = state.store, w = s.waiting || 0
  el.className = s.mode === 'local' ? '' : s.online ? 'on' : 'off'
  el.textContent = s.mode === 'local' ? 'sur ce téléphone' : w ? `${w} en attente` : s.online ? 'en direct' : 'hors ligne'
}

// ---------- what happens in the league ----------
let queue = 0
function onEvent(ev) {
  if (!$('.shell')) return
  const s = state.store
  if (ev.kind === 'sync') {
    render(false); live()
  }
  if (ev.kind === 'status') live()
  if (ev.kind === 'refused') fail(ev.op.t === 'add' ? 'Montant refusé par le serveur, il a été retiré' : 'Modification refusée par le serveur')
  if (ev.kind === 'entry-added' && ev.entry.player_id !== state.cfg.me) {
    const at = Math.min(4, queue++) * 900; setTimeout(() => { queue--; friend(ev.entry) }, at)
  }
  if (ev.kind === 'reaction' && ev.from !== state.cfg.me && Object.hasOwn(REACTS, ev.v)) {
    const e = s.entries.find((x) => x.id === ev.target)
    if (e?.player_id === state.cfg.me) { play('react'); toast(`<img src="${picto(ev.v, 3)}" alt=""><span><b>${esc(s.player(ev.from)?.name)}</b> · ${euros(e.amount, { sign: true })} ${esc(e.business)}</span>`, { onTap: () => go('fil') }) }
  }
  if (ev.kind === 'taf' && ev.from !== state.cfg.me && ev.day === game().today) toast(`${face(ev.from)}<span><b>${esc(s.player(ev.from)?.name)}</b> a publié son taf</span>`, { onTap: () => go('duel') })
  if (ev.kind === 'away') {
    const n = ev.events.filter((e) => e.kind === 'entry-added' && e.entry.player_id !== state.cfg.me)
    if (n.length === 1) friend(n[0].entry)
    else if (n.length) { const sum = n.reduce((a, e) => a + e.entry.amount, 0); toast(`<span><b>${n.length} montants</b> depuis ta dernière visite <b class="gold">${euros(sum, { sign: true })}</b></span>`, { ms: 5000, onTap: () => go('fil') }) }
  }
}
const face = (id) => `<img src="${avatarSrc(state.store.player(id)?.avatar, levelOf(totalOf(id)), 2, { crop: 'head' })}" alt="">`
function friend(e) {
  const p = state.store?.player(e.player_id); if (!p) return
  const x = story().get(e.id), more = x?.rank != null ? 'Rang ' + titleOf(x.rank) : x?.passed?.includes(state.cfg.me) ? 'Passe devant toi' : x?.passed?.length && x.place === 1 ? 'Prend la tête' : ''
  if (document.hidden) local(`${p.name} ${euros(e.amount, { sign: true })}`, e.business + (more ? ' · ' + more : ''))
  play(e.amount > 0 ? 'coin' : 'back')
  toast(`${face(p.id)}<span><b>${esc(p.name)}</b> <b class="${e.amount < 0 ? 'neg' : 'gold'}">${euros(e.amount, { sign: true })}</b><small>${esc(e.business)}${more ? ` · <b>${esc(more)}</b>` : ''}</small></span>`, { ms: 4200, onTap: () => go('fil') })
  if (state.tab === 'ville' && !layers()) celebrate(p.id, e.amount)
}

// ---------- clock: theme by the hour, new day, week closing ----------
const repaint = () => { if ($('.shell')) { if (state.tab === 'ville') unmountVille(); render(state.tab === 'ville'); $('#view').classList.remove('enter') } else if ($('.welcome')) reboot() }
addEventListener('moula:theme', repaint)
addEventListener('moula:refresh', () => $('.shell') && render(false))
let day = ''
setInterval(() => {
  if (document.hidden) return
  if (applyTheme()) repaint()
  const d = $('.shell') ? game().today : ''
  if (d && day && d !== day) render(false)
  day = d || day
}, 30000)
addEventListener('hashchange', () => { if (location.hash.includes('join=') && takeInvite(location.hash)) reboot() })

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {})
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'push-open' && $('.shell') && !layers()) go('fil') })
navigator.clearAppBadge?.().catch?.(() => {})

// ---------- launch ----------
// Coins land on a pile while the counter runs at uneven speeds. The full version
// plays once a day; the other openings are short.
function launch() {
  wire(shell, onEvent)
  takeInvite(location.hash)
  const ready = reboot().catch(() => {})
  if (still()) return
  const today = new Date().toDateString(), full = localStorage.getItem('moula.seen') !== today
  localStorage.setItem('moula.seen', today)
  const el = document.createElement('div')
  el.className = 'loader'
  el.innerHTML = `<div class="sky"></div><div class="ld-in"><div class="ld-pile"><img class="ld-spin" src="${sprites.drop}" alt=""></div><div class="ld-pct">0</div><div class="ld-bar"><i></i></div></div>`
  document.body.append(el)
  mountSky(el.querySelector('.sky'), resolved(), 3)
  const pile = el.querySelector('.ld-pile'), spin = el.querySelector('.ld-spin'), pct = el.querySelector('.ld-pct'), bar = el.querySelector('.ld-bar i')
  const N = 10, CH = 18, out = (t) => 1 - (1 - t) ** 3, io = (t) => -(Math.cos(Math.PI * t) - 1) / 2
  const steps = full ? [[0, 50, 420, out], [50, 75, 800, io], [75, 97, 340, out], [97, 100, 220, out]] : [[0, 62, 200, out], [62, 97, 260, io], [97, 97, 1, out], [97, 100, 120, out]]
  let coins = 0, ok = false, i = 0, t0 = performance.now(), gone = false
  const born = t0
  ready.then(() => { ok = true })
  const set = (v) => {
    pct.textContent = Math.floor(v); bar.style.transform = `scaleX(${v / 100})`
    while (coins < Math.floor(v / N)) { const c = document.createElement('div'); c.className = 'c'; c.style.cssText = `bottom:${coins * CH}px;background-image:url(${sprites.edge})`; pile.insertBefore(c, spin); coins++; if (coins === N) { c.style.backgroundImage = `url(${sprites.top})`; c.classList.add('last') } spin.style.transform = `translateY(${-coins * CH}px)` }
  }
  const finish = () => { if (gone) return; gone = true; el.classList.add('out'); setTimeout(() => el.remove(), 640) }
  const frame = (now) => {
    if (gone) return
    if (now - born > 9000) return finish() // the screen behind explains what is wrong
    const [a, b, d, ease] = steps[i]
    if (i === 3 && !ok) { t0 = now; return requestAnimationFrame(frame) }
    const k = Math.min(1, (now - t0) / d); set(a + (b - a) * ease(k))
    if (k >= 1) { if (i === 3) { spin.style.opacity = 0; setTimeout(finish, full ? 240 : 60); return } i++; t0 = now }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  el.addEventListener('click', () => { if (ok) finish() })
}
launch()
