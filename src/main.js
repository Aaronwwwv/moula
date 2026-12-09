import '@fontsource/syne/700.css'
import '@fontsource/syne/800.css'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/silkscreen/400.css'
import './style.css'

import {
  createElement, Trophy, ScrollText, Plus, User, Users, Bell, Share2, Copy, X, Trash2,
  LogOut, Shuffle, Check, Link, Database, ArrowLeft, RefreshCw, Info, UserPlus,
} from 'lucide'
import { OPTIONS, CATEGORIES, DEFAULT_AVATAR, normalize, renderAvatar, randomAvatar, GEAR_STEPS } from './avatar.js'
import { levelOf, progress, titleOf, euros, threshold, TITLES } from './levels.js'
import {
  loadConfig, saveConfig, clearConfig, connect, inviteLink, parseInvite,
  createLocalLeague, createOnlineLeague, totals, dayKey, toKey,
} from './store.js'
import { buildSprites, sprites, mountSky, twinkle } from './sprites.js'
import { THEMES, choice, setChoice, resolved, applyTheme, themeForHour } from './themes.js'
import SCHEMA from '../supabase/schema.sql?raw'

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const ICONS = { Trophy, ScrollText, Plus, User, Users, Bell, Share2, Copy, X, Trash2, LogOut, Shuffle, Check, Link, Database, ArrowLeft, RefreshCw, Info, UserPlus }
const iconCache = {}
function icon(name, size = 18) {
  const k = name + size
  if (!iconCache[k]) {
    const el = createElement(ICONS[name])
    el.setAttribute('width', size); el.setAttribute('height', size); el.setAttribute('aria-hidden', 'true')
    iconCache[k] = el.outerHTML
  }
  return iconCache[k]
}
const urlCache = new Map()
function avatarSrc(cfg, level, scale, opts = {}) {
  const k = JSON.stringify(normalize(cfg)) + level + scale + JSON.stringify(opts)
  let u = urlCache.get(k)
  if (!u) { u = renderAvatar(cfg, level, scale, opts).toDataURL(); urlCache.set(k, u) }
  return u
}
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return "à l'instant"
  if (s < 3600) return Math.floor(s / 60) + ' min'
  if (s < 86400) return Math.floor(s / 3600) + ' h'
  const d = new Date(iso)
  return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 4) + '.'
}
function dayLabel(key) {
  const today = toKey(new Date())
  const y = new Date(); y.setDate(y.getDate() - 1)
  if (key === today) return "aujourd'hui"
  if (key === toKey(y)) return 'hier'
  const d = new Date(key + 'T12:00:00')
  return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]
}

// ---------- state ----------
const state = {
  cfg: loadConfig(),
  store: null,
  tab: 'arene',
  period: 'tout',
  heights: new Map(),
  draft: null, // avatar being edited
  cat: 'skin',
}
const app = document.getElementById('app')
{ const amb = document.createElement('div'); amb.className = 'ambient'; amb.setAttribute('aria-hidden', 'true'); amb.innerHTML = '<i></i><i></i>'; document.body.prepend(amb) }
buildSprites(3)
applyTheme()

// ---------- coin sound ----------
let actx
function ching() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)()
    const t = actx.currentTime
    for (const [f, at, len] of [[988, 0, 0.08], [1319, 0.08, 0.32]]) {
      const o = actx.createOscillator(), g = actx.createGain()
      o.type = 'square'; o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + at)
      g.gain.exponentialRampToValueAtTime(0.06, t + at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + len)
      o.connect(g).connect(actx.destination); o.start(t + at); o.stop(t + at + len + 0.02)
    }
  } catch { /* no audio */ }
}

// ---------- toasts ----------
function toast(html, ms = 3200) {
  let box = $('.toasts')
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.append(box) }
  const t = document.createElement('div')
  t.className = 'toast'; t.innerHTML = html
  box.append(t)
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400) }, ms)
}

// ---------- sheets ----------
function sheet(html, { onMount, cls = '' } = {}) {
  const wrap = document.createElement('div')
  wrap.className = 'sheet-wrap'
  wrap.innerHTML = `<div class="sheet-bg"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grip"></div>${html}</div>`
  document.body.append(wrap)
  requestAnimationFrame(() => wrap.classList.add('open'))
  const close = () => {
    wrap.classList.remove('open'); wrap.classList.add('closing')
    document.removeEventListener('keydown', onKey)
    setTimeout(() => wrap.remove(), 420)
  }
  const onKey = (e) => { if (e.key === 'Escape') close() }
  document.addEventListener('keydown', onKey)
  wrap.querySelector('.sheet-bg').addEventListener('click', close)
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close() })
  onMount?.(wrap.querySelector('.sheet'), close)
  return close
}

// ---------- notifications ----------
async function notifySystem(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) reg.showNotification(title, { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'moula-' + Date.now() })
    else new Notification(title, { body })
  } catch { /* ignore */ }
}
function pushNtfy(title, body) {
  const topic = state.store?.league?.ntfy_topic
  if (!topic || state.store.mode !== 'supabase' || localStorage.getItem('moula.ntfy') === 'off') return
  fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'POST', body, headers: { Title: title } }).catch(() => {})
}

// =====================================================================
// Boot
// =====================================================================
async function boot() {
  const inv = parseInvite(location.hash)
  if (inv) {
    history.replaceState(null, '', location.pathname)
    const same = state.cfg && state.cfg.league === inv.league && state.cfg.url === inv.url
    if (!same) { state.cfg = { mode: 'supabase', ...inv, me: null }; saveConfig(state.cfg) }
  }
  if (!state.cfg) return renderWelcome()
  if (!document.querySelector(".loader")) app.innerHTML = `<div class="loading"><img src="${sprites.drop}" alt=""><span>Connexion</span></div>`
  try {
    state.store = await connect(state.cfg)
  } catch (e) {
    return renderError(e.message)
  }
  state.store.on(onStoreEvent)
  if (!state.cfg.me || !state.store.player(state.cfg.me)) return renderWho()
  renderShell()
}

function onStoreEvent(ev) {
  if (ev.kind === 'entry-added') {
    const e = ev.entry
    if (e.player_id !== state.cfg.me) {
      const p = state.store.player(e.player_id)
      const name = p?.name || 'Quelqu’un'
      const verb = e.amount >= 0 ? 'encaisse' : 'dépense'
      toast(`<img class="t-av" src="${avatarSrc(p?.avatar, 0, 2, { crop: 'head' })}" alt=""><span><b>${esc(name)}</b> ${verb} <b class="gold">${euros(e.amount, { sign: true })}</b><br><small>${esc(e.business)}</small></span>`)
      if (document.hidden) notifySystem(`${name} ${euros(e.amount, { sign: true })}`, e.business + (e.note ? ' · ' + e.note : ''))
      if (state.tab === 'arene') setTimeout(() => celebrate(e.player_id, e.amount), 60)
    }
  }
  if (ev.kind === 'sync' && $('.shell')) renderView()
  if (ev.kind === 'status') renderLive()
}

// =====================================================================
// Welcome / onboarding
// =====================================================================
function renderWelcome() {
  const crew = [
    { skin: 'metisse', hairColor: 'noir', hair: 'boucles', beard: 'bouc', top: 'denimtears', bottom: 'jean', shoes: 'jordan' },
    { skin: 'blanche', hairColor: 'brun', hair: 'degrade', beard: 'aucune', top: 'costard', bottom: 'classe', shoes: 'costume' },
    { skin: 'noire', hairColor: 'noir', hair: 'rase', beard: 'courte', top: 'nike', bottom: 'jogging', shoes: 'nike' },
  ]
  app.innerHTML = `
  <div class="welcome">
    <div class="w-top">
      <div class="sky" aria-hidden="true"></div>
      <div class="w-crew">${crew.map((c, i) => `<img class="bob" style="--d:${i * 0.37}s" src="${avatarSrc(c, [3, 8, 5][i], 4)}" alt="">`).join('')}</div>
    </div>
    <div class="w-body">
      <h1 class="logo">MOULA</h1>
      <p class="w-sub">Chaque euro gagné sur un nouveau business fait monter ta pile.</p>
      <div class="w-actions">
        <button class="btn primary" data-go="create">${icon('Database')}Créer une ligue</button>
        <button class="btn" data-go="join">${icon('Link')}Rejoindre avec un lien</button>
        <button class="btn ghost" data-go="local">Essayer sur ce téléphone</button>
      </div>
    </div>
  </div>`
  startSky($('.welcome .sky'))
  app.querySelector('.w-actions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]'); if (!b) return
    if (b.dataset.go === 'create') renderCreate()
    if (b.dataset.go === 'join') renderJoin()
    if (b.dataset.go === 'local') renderLocal()
  })
}

function page(title, body) {
  stopSky()
  app.innerHTML = `<div class="form-page"><button class="icon-btn back" data-back aria-label="Retour">${icon('ArrowLeft', 20)}</button><h1>${title}</h1>${body}</div>`
  $('[data-back]').addEventListener('click', () => (state.store ? renderShell() : renderWelcome()))
}

function renderLocal() {
  page('Ligue locale', `
    <p class="muted">Tout reste sur ce téléphone. Pratique pour tester avant de passer en ligne.</p>
    <label class="field"><span>Nom de la ligue</span><input id="lname" maxlength="32" value="La déterre"></label>
    <button class="btn primary wide" id="go">Créer</button>`)
  $('#go').addEventListener('click', async () => {
    const code = await createLocalLeague($('#lname').value.trim() || 'Ligue')
    state.cfg = { mode: 'local', league: code, me: null }; saveConfig(state.cfg)
    boot()
  })
}

function renderJoin() {
  page('Rejoindre', `
    <label class="field"><span>Lien d’invitation</span><textarea id="inv" rows="4" placeholder="https://…#join=…"></textarea></label>
    <p class="err" id="err"></p>
    <button class="btn primary wide" id="go">Rejoindre</button>`)
  $('#go').addEventListener('click', () => {
    const inv = parseInvite($('#inv').value)
    if (!inv) { $('#err').textContent = 'Lien invalide.'; return }
    state.cfg = { mode: 'supabase', ...inv, me: null }; saveConfig(state.cfg)
    boot()
  })
}

// Accepts the API URL, the dashboard link or the bare project id.
// With nothing usable, reads the project id inside the anon key.
function projectUrl(raw, key) {
  const v = String(raw || '').trim()
  let m = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i)
  if (m) return `https://${m[1].toLowerCase()}.supabase.co`
  m = v.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.(co|in)/i)
  if (m) return `https://${m[1].toLowerCase()}.supabase.${m[2]}`
  if (/^https:\/\/[^\s]+$/.test(v)) return v.replace(/\/+$/, '')
  if (/^[a-z0-9]{15,30}$/i.test(v)) return `https://${v.toLowerCase()}.supabase.co`
  try {
    const p = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (p.ref) return `https://${p.ref}.supabase.co`
  } catch { /* not a JWT */ }
  return null
}

function renderCreate() {
  page('Nouvelle ligue', `
    <ol class="steps">
      <li>Crée un projet gratuit sur <a href="https://supabase.com/dashboard/new" target="_blank" rel="noopener">supabase.com</a>.</li>
      <li>Dans <b>SQL Editor</b>, colle le script et lance <b>Run</b>.
        <button class="btn small" id="copysql">${icon('Copy', 16)}Copier le script</button></li>
      <li>Dans <b>Project Settings › Data API</b>, copie la <b>Project URL</b>. Dans <b>API Keys</b>, copie la clé <b>anon public</b>.</li>
    </ol>
    <label class="field"><span>URL du projet</span><input id="url" placeholder="https://xxxx.supabase.co ou lien du tableau de bord" autocomplete="off" spellcheck="false"></label>
    <label class="field"><span>Clé anon</span><input id="key" placeholder="eyJhbGciOi…" autocomplete="off" spellcheck="false"></label>
    <label class="field"><span>Nom de la ligue</span><input id="lname" maxlength="32" value="La déterre"></label>
    <p class="err" id="err"></p>
    <button class="btn primary wide" id="go">Créer la ligue</button>`)
  $('#copysql').addEventListener('click', async () => { await navigator.clipboard.writeText(SCHEMA); toast('Script copié') })
  $('#go').addEventListener('click', async (ev) => {
    const key = $('#key').value.trim()
    const url = projectUrl($('#url').value, key)
    if (!url || key.length < 20) { $('#err').textContent = 'URL ou clé manquante.'; return }
    $('#url').value = url
    ev.target.disabled = true; ev.target.textContent = 'Création…'
    try {
      const code = await createOnlineLeague(url, key, $('#lname').value.trim() || 'Ligue')
      state.cfg = { mode: 'supabase', url, key, league: code, me: null }; saveConfig(state.cfg)
      boot()
    } catch (e) {
      $('#err').textContent = /relation|does not exist|schema cache/i.test(e.message) ? 'Tables introuvables : lance le script SQL d’abord.'
        : /fetch|network/i.test(e.message) ? 'Projet injoignable : vérifie l’URL (elle finit par .supabase.co).'
        : /api key|jwt|401/i.test(e.message) ? 'Clé refusée : prends la clé anon public.' : e.message
      ev.target.disabled = false; ev.target.textContent = 'Créer la ligue'
    }
  })
}

function renderError(msg) {
  app.innerHTML = `<div class="form-page"><h1>Hors ligne</h1><p class="muted">${esc(msg)}</p>
    <button class="btn primary wide" id="retry">${icon('RefreshCw')}Réessayer</button>
    <button class="btn ghost wide" id="reset">Quitter la ligue</button></div>`
  $('#retry').onclick = boot
  $('#reset').onclick = () => { clearConfig(); state.cfg = null; boot() }
}

// Who are you on this device?
function renderWho() {
  stopSky()
  const s = state.store
  app.innerHTML = `<div class="form-page">
    <h1>${esc(s.league.name)}</h1>
    ${s.players.length ? `<h2 class="label">C’est qui ?</h2><div class="who-grid">${s.players.map((p) => `
      <button class="who-tile" data-id="${p.id}"><img src="${avatarSrc(p.avatar, 0, 3)}" alt=""><span>${esc(p.name)}</span></button>`).join('')}</div>` : ''}
    <button class="btn ${s.players.length ? '' : 'primary'} wide" id="new">${icon('Plus')}Nouveau joueur</button>
  </div>`
  app.querySelector('.form-page').addEventListener('click', (e) => {
    const t = e.target.closest('.who-tile')
    if (t) { state.cfg.me = t.dataset.id; saveConfig(state.cfg); renderShell() }
    if (e.target.closest('#new')) renderNewPlayer()
  })
}

function renderNewPlayer() {
  state.draft = randomAvatar()
  page('Ton perso', `
    <label class="field"><span>Prénom</span><input id="pname" maxlength="18" placeholder="Aaron"></label>
    <div id="editor"></div>
    <p class="err" id="err"></p>
    <button class="btn primary wide" id="go">Entrer dans la ligue</button>`)
  $('[data-back]').onclick = renderWho
  mountEditor($('#editor'), 0)
  $('#go').addEventListener('click', async (ev) => {
    const name = $('#pname').value.trim()
    if (!name) { $('#err').textContent = 'Il faut un prénom.'; return }
    if (state.store.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) { $('#err').textContent = 'Ce prénom est déjà pris.'; return }
    ev.target.disabled = true
    try {
      const p = await state.store.addPlayer(name, state.draft)
      state.cfg.me = p.id; saveConfig(state.cfg)
      renderShell()
    } catch (e) { $('#err').textContent = e.message; ev.target.disabled = false }
  })
}

// ---------- avatar editor ----------
function mountEditor(root, level, onChange) {
  const draw = () => {
    root.innerHTML = `
    <div class="ed">
      <div class="ed-stage"><img class="bob" src="${avatarSrc(state.draft, level, 6)}" alt="Aperçu"></div>
      <div class="ed-cats" role="tablist">${CATEGORIES.map((c) => `<button class="chip ${c.key === state.cat ? 'on' : ''}" data-cat="${c.key}" role="tab">${c.label}</button>`).join('')}
        <button class="chip icon" data-rand title="Au hasard" aria-label="Au hasard">${icon('Shuffle', 16)}</button></div>
      <div class="ed-opts">${OPTIONS[state.cat].map((o) => {
        const cfg = { ...state.draft, [state.cat]: o.id }
        const on = state.draft[state.cat] === o.id
        const head = ['skin', 'hairColor', 'hair', 'beard'].includes(state.cat)
        return `<button class="opt ${on ? 'on' : ''}" data-opt="${o.id}"><img src="${avatarSrc(cfg, level, head ? 4 : 2, head ? { crop: 'head' } : {})}" alt=""><span>${o.label}</span></button>`
      }).join('')}</div>
    </div>`
  }
  root.onclick = (e) => {
    const c = e.target.closest('[data-cat]'), o = e.target.closest('[data-opt]')
    if (c) state.cat = c.dataset.cat
    else if (o) state.draft = { ...state.draft, [state.cat]: o.dataset.opt }
    else if (e.target.closest('[data-rand]')) state.draft = randomAvatar()
    else return
    draw(); onChange?.()
  }
  draw()
}

// =====================================================================
// Shell
// =====================================================================
function renderShell() {
  stopSky()
  const now = new Date()
  app.innerHTML = `
  <div class="shell">
    <header class="top">
      <div><div class="month">${MONTHS[now.getMonth()]} ${now.getFullYear()}</div><div class="lg">${esc(state.store.league.name)}</div></div>
      <div class="top-r">
        <button class="info-btn" id="info" aria-label="Rangs et règles">${icon('Info', 18)}</button>
        <div class="live" id="live"></div>
      </div>
    </header>
    <main id="view"></main>
    <nav class="tabbar">
      ${tabBtn('arene', 'Trophy', 'Arène')}
      ${tabBtn('fil', 'ScrollText', 'Fil')}
      <button class="add" id="add" aria-label="Ajouter un montant">${icon('Plus', 26)}</button>
      ${tabBtn('moi', 'User', 'Moi')}
      ${tabBtn('ligue', 'Users', 'Ligue')}
    </nav>
  </div>`
  $('#info').addEventListener('click', openInfo)
  $('.tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]')
    if (b) { if (state.tab !== b.dataset.tab) { state.tab = b.dataset.tab; state.draft = null; renderView(true) } }
    if (e.target.closest('#add')) openAdd()
  })
  renderLive()
  renderView(true)
}
const tabBtn = (id, ic, label) => `<button class="tab" data-tab="${id}">${icon(ic, 20)}<span>${label}</span></button>`

function renderLive() {
  const el = $('#live'); if (!el) return
  const s = state.store
  if (s.mode === 'local') el.innerHTML = '<span class="dot off"></span>local'
  else el.innerHTML = `<span class="dot ${s.online ? 'on' : 'off'}"></span>${s.online ? 'en ligne' : 'connexion'}`
}

function renderView(fresh) {
  for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === state.tab)
  const v = $('#view'); if (!v) return
  // keep the avatar editor alive while editing
  if (!fresh && state.tab === 'moi' && state.draft) { updateMeStats(); return }
  const y = fresh ? 0 : v.scrollTop
  if (state.tab !== 'arene') stopSky()
  ;({ arene: viewArena, fil: viewFeed, moi: viewMe, ligue: viewLeague })[state.tab](v)
  v.scrollTop = y
  if (fresh) { v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter') }
}

// =====================================================================
// Arena
// =====================================================================
const STACK_MAX = 150, STACK_MIN = 6

function viewArena(v) {
  const s = state.store
  const rows = totals(s, state.period)
  const allRows = state.period === 'tout' ? rows : totals(s, 'tout')
  const lvlOf = new Map(allRows.map((r) => [r.player.id, levelOf(r.all)]))
  const max = Math.max(1, ...rows.map((r) => r.total))
  const order = arenaOrder(rows)
  const coinH = 3 * sprites.scale
  v.innerHTML = `
  <section class="arena">
    <div class="sky" aria-hidden="true"></div>
    <div class="stage" style="--n:${order.length}">
      ${order.map((r) => {
        const rank = rows.indexOf(r) + 1
        const h = r.total > 0 ? Math.max(STACK_MIN, Math.round((r.total / max) * STACK_MAX / coinH) * coinH) : STACK_MIN
        const prev = state.heights.has(r.player.id) ? state.heights.get(r.player.id) : STACK_MIN
        state.heights.set(r.player.id, h)
        const lvl = lvlOf.get(r.player.id)
        return `<div class="col ${rank === 1 && r.total > 0 ? 'first' : ''} ${r.player.id === state.cfg.me ? 'me' : ''}" data-pid="${r.player.id}" style="--h:${prev}px" data-h="${h}">
          <img class="av bob" style="--d:${(r.player.name.length * 0.29) % 1.2}s" src="${avatarSrc(r.player.avatar, lvl, 3)}" alt="${esc(r.player.name)}" data-cfg='${esc(JSON.stringify(normalize(r.player.avatar)))}' data-lvl="${lvl}">
          <div class="stack" style="background-image:url(${sprites.edge})"><i style="background-image:url(${sprites.top})"></i></div>
          <div class="plinth"><span>${rank}</span></div>
          <div class="tag"><b>${esc(r.player.name)}</b><span>${euros(r.total)}</span></div>
        </div>`
      }).join('')}
    </div>
  </section>
  <div class="seg" role="tablist">${['tout', 'mois', 'semaine'].map((p) => `<button class="chip ${state.period === p ? 'on' : ''}" data-period="${p}">${{ tout: 'Total', mois: 'Mois', semaine: 'Semaine' }[p]}</button>`).join('')}</div>
  <ol class="board">
    ${rows.map((r, i) => {
      const pr = progress(r.all)
      return `<li class="row ${r.player.id === state.cfg.me ? 'me' : ''}" data-pid="${r.player.id}">
        <span class="rk">${i + 1}</span>
        <img class="head" src="${avatarSrc(r.player.avatar, pr.level, 3, { crop: 'head' })}" alt="">
        <div class="mid">
          <div class="nm"><b>${esc(r.player.name)}</b><span class="lv">NIV ${pr.level}</span><span class="ti">${titleOf(pr.level)}</span></div>
          <div class="xp" title="${euros(pr.left)} avant le niveau ${pr.level + 1}"><i style="width:${(pr.t * 100).toFixed(1)}%"></i></div>
        </div>
        <div class="amt ${r.total < 0 ? 'neg' : ''}">${euros(r.total)}</div>
      </li>`
    }).join('')}
  </ol>
  <div class="invite-row"><button class="btn small" id="toinvite">${icon('UserPlus', 16)}Inviter</button></div>`
  startSky($('.arena .sky'))
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const c of v.querySelectorAll('.col')) c.style.setProperty('--h', c.dataset.h + 'px')
  }))
  v.querySelector('.seg').onclick = (e) => { const b = e.target.closest('[data-period]'); if (b) { state.period = b.dataset.period; renderView() } }
  v.onclick = (e) => {
    if (e.target.closest('#toinvite')) {
      state.tab = 'ligue'; renderView(true)
      requestAnimationFrame(() => $('#invite, .card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      return
    }
    const r = e.target.closest('[data-pid]')
    if (r && !e.target.closest('.seg')) openPlayer(r.dataset.pid)
  }
}

// winner in the middle, then alternating left and right, like a podium
function arenaOrder(rows) {
  if (rows.length < 3) return rows
  const out = []
  rows.forEach((r, i) => { if (i % 2 === 0) out.push(r); else out.unshift(r) })
  return out
}

function celebrate(pid, amount) {
  const col = document.querySelector(`.col[data-pid="${pid}"]`)
  if (!col) return
  const stack = col.querySelector('.stack')
  const n = Math.min(9, 2 + Math.floor(Math.log10(Math.abs(amount) + 1) * 2))
  for (let i = 0; i < n; i++) {
    const c = document.createElement('img')
    c.src = sprites.drop; c.className = 'drop'; c.alt = ''
    c.style.setProperty('--x', ((Math.random() - 0.5) * 22).toFixed(0) + 'px')
    c.style.animationDelay = i * 70 + 'ms'
    stack.append(c)
    setTimeout(() => c.remove(), 1400 + i * 70)
  }
  const f = document.createElement('div')
  f.className = 'float ' + (amount < 0 ? 'neg' : '')
  f.textContent = euros(amount, { sign: true })
  col.append(f)
  setTimeout(() => f.remove(), 1800)
  col.classList.remove('hit'); void col.offsetWidth; col.classList.add('hit')
}

// ---------- sky loop ----------
let sky = null, skyRaf = 0
function startSky(root) {
  stopSky()
  if (!root) return
  sky = mountSky(root, resolved())
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const loop = (t) => {
    if (!sky) return
    const moving = document.hidden || twinkle(sky, t)
    skyRaf = reduce || !moving ? 0 : requestAnimationFrame(loop)
  }
  loop(performance.now())
}

// auto theme: check the hour every minute and repaint if it changed
setInterval(() => { if (applyTheme()) refreshScreen() }, 60000)
function refreshScreen() {
  if ($('.shell')) renderView()
  else if ($('.welcome')) renderWelcome()
}
function stopSky() { cancelAnimationFrame(skyRaf); sky = null }

// blink: one random visible avatar closes its eyes for a moment
setInterval(() => {
  const imgs = document.querySelectorAll('img.av[data-cfg]')
  if (!imgs.length) return
  const img = imgs[Math.floor(Math.random() * imgs.length)]
  const cfg = JSON.parse(img.dataset.cfg), lvl = +img.dataset.lvl
  const open = img.src
  img.src = avatarSrc(cfg, lvl, 3, { blink: true })
  setTimeout(() => { if (img.isConnected) img.src = open }, 150)
}, 1700)

// =====================================================================
// Player sheet
// =====================================================================
// ---------- ranks and rules ----------
const RANK_LOOK = [
  { skin: 'metisse', hairColor: 'noir', hair: 'rase', beard: 'aucune', top: 'chemise', bottom: 'jogging', shoes: 'nike' },
  { skin: 'blanche', hairColor: 'brun', hair: 'court', beard: 'aucune', top: 'nike', bottom: 'jogging', shoes: 'nike' },
  { skin: 'noire', hairColor: 'noir', hair: 'degrade', beard: 'courte', top: 'nike', bottom: 'jean', shoes: 'jordan' },
  { skin: 'blanche', hairColor: 'blond', hair: 'degrade', beard: 'aucune', top: 'polo', bottom: 'classe', shoes: 'ralph' },
  { skin: 'metisse', hairColor: 'noir', hair: 'boucles', beard: 'bouc', top: 'denimtears', bottom: 'jean', shoes: 'jordan' },
  { skin: 'blanche', hairColor: 'brun', hair: 'milong', beard: 'courte', top: 'manteau', bottom: 'classe', shoes: 'costume' },
  { skin: 'noire', hairColor: 'noir', hair: 'court', beard: 'bouc', top: 'costard', bottom: 'classe', shoes: 'costume' },
]
function openInfo() {
  const myLvl = levelOf(myTotal())
  sheet(`
    <h2 class="sheet-title">Rangs</h2>
    <ol class="ranks">${TITLES.map(([lvl, name], i) => {
      const next = TITLES[i + 1]
      const on = myLvl >= lvl && (!next || myLvl < next[0])
      const gear = GEAR_STEPS.filter((g) => g.level >= lvl && (!next || g.level < next[0])).map((g) => g.label)
      return `<li class="rank ${on ? 'on' : ''} ${myLvl >= lvl ? 'got' : ''}">
        <img src="${avatarSrc(RANK_LOOK[i], lvl, 2)}" alt="">
        <div><b>${name}</b><small>NIV ${lvl}${next ? (next[0] - 1 > lvl ? '–' + (next[0] - 1) : '') : '+'}${gear.length ? ' · ' + gear.join(', ') : ''}</small></div>
        <span class="th-eur">${lvl === 0 ? '0 €' : euros(threshold(lvl))}</span>
      </li>`
    }).join('')}</ol>
    <h3 class="label">Règles</h3>
    <ul class="rules">
      <li>Seuls les business lancés de zéro comptent. Cours particuliers et jobs restent dehors.</li>
      <li>Le score est le net : revenus moins dépenses.</li>
      <li>Le niveau n s’atteint à 25 × n² €. Niveau 4 à 400 €, niveau 10 à 2 500 €.</li>
    </ul>`)
}

function openPlayer(pid) {
  const s = state.store, p = s.player(pid); if (!p) return
  const mine = s.entries.filter((e) => e.player_id === pid)
  const all = mine.reduce((a, e) => a + e.amount, 0)
  const pr = progress(all)
  const biz = bizTotals(mine)
  sheet(`
    <div class="ps-head">
      <img class="bob" src="${avatarSrc(p.avatar, pr.level, 5)}" alt="">
      <div><h2>${esc(p.name)}</h2><div class="lvline"><span class="lv">NIV ${pr.level}</span> ${titleOf(pr.level)}</div>
      <div class="big">${euros(all)}</div></div>
    </div>
    ${biz.length ? `<h3 class="label">Business</h3>${bizList(biz)}` : ''}
    <h3 class="label">Derniers</h3>
    <ul class="feed compact">${mine.slice(0, 8).map((e) => entryRow(e, false)).join('') || '<li class="empty">Rien pour l’instant.</li>'}</ul>
  `)
}

function bizTotals(list) {
  const m = new Map()
  for (const e of list) m.set(e.business, (m.get(e.business) || 0) + e.amount)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}
function bizList(biz) {
  const max = Math.max(1, ...biz.map((b) => Math.abs(b[1])))
  return `<ul class="biz">${biz.map(([n, v]) => `<li><div class="bn"><span>${esc(n)}</span><b class="${v < 0 ? 'neg' : ''}">${euros(v)}</b></div><div class="bar"><i style="width:${(Math.abs(v) / max * 100).toFixed(1)}%" class="${v < 0 ? 'neg' : ''}"></i></div></li>`).join('')}</ul>`
}

// =====================================================================
// Feed
// =====================================================================
function entryRow(e, withAvatar = true) {
  const s = state.store, p = s.player(e.player_id)
  const mine = e.player_id === state.cfg.me
  return `<li class="entry" data-eid="${e.id}">
    ${withAvatar ? `<img class="head" src="${avatarSrc(p?.avatar, 0, 2, { crop: 'head' })}" alt="">` : ''}
    <div class="mid">
      <div class="l1">${withAvatar ? `<b>${esc(p?.name || '?')}</b>` : ''}<span class="bz">${esc(e.business)}</span></div>
      ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
    </div>
    <div class="rt"><div class="amt ${e.amount < 0 ? 'neg' : ''}">${euros(e.amount, { sign: true, cents: true })}</div><time>${ago(e.created_at)}</time></div>
    ${mine && withAvatar ? `<button class="icon-btn del" data-del="${e.id}" aria-label="Supprimer">${icon('Trash2', 16)}</button>` : ''}
  </li>`
}

function viewFeed(v) {
  const s = state.store
  if (!s.entries.length) { v.innerHTML = `<p class="empty">Aucun montant pour l’instant. Le premier qui encaisse ouvre le fil.</p>`; return }
  const groups = new Map()
  for (const e of s.entries) { const k = dayKey(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e) }
  const keys = [...groups.keys()].sort().reverse()
  v.innerHTML = keys.map((k) => {
    const list = groups.get(k)
    const sum = list.reduce((a, e) => a + e.amount, 0)
    return `<section class="day"><h2 class="label"><span>${dayLabel(k)}</span><span>${euros(sum, { sign: true })}</span></h2><ul class="feed">${list.map((e) => entryRow(e)).join('')}</ul></section>`
  }).join('')
  v.onclick = async (e) => {
    const d = e.target.closest('[data-del]')
    if (d) {
      const row = d.closest('.entry')
      if (!row.classList.contains('confirm')) { row.classList.add('confirm'); setTimeout(() => row.classList.remove('confirm'), 2500); toast('Touche encore pour supprimer', 1600); return }
      await state.store.deleteEntry(d.dataset.del)
    }
  }
}

// =====================================================================
// Add
// =====================================================================
function openAdd() {
  const s = state.store, me = state.cfg.me
  const myBiz = bizTotals(s.entries.filter((e) => e.player_id === me)).map((b) => b[0])
  let sign = 1, biz = myBiz[0] || ''
  sheet(`
    <h2 class="sheet-title">Nouveau montant</h2>
    <div class="sign seg"><button class="chip on" data-sign="1">Revenu</button><button class="chip" data-sign="-1">Dépense</button></div>
    <label class="amount"><span class="cur">€</span><input id="amt" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Montant"></label>
    <h3 class="label">Business</h3>
    <div class="bizpick">${myBiz.map((b) => `<button class="chip ${b === biz ? 'on' : ''}" data-biz="${esc(b)}">${esc(b)}</button>`).join('')}</div>
    <input id="newbiz" class="input" maxlength="40" placeholder="${myBiz.length ? 'Ou un nouveau business' : 'Nom du business (ex : revente sneakers)'}">
    <input id="note" class="input" maxlength="80" placeholder="Note (facultatif)">
    <label class="field inline"><span>Jour</span><input id="day" type="date" value="${toKey(new Date())}" max="${toKey(new Date())}"></label>
    <p class="err" id="err"></p>
    <button class="btn primary wide" id="save">Encaisser</button>
  `, {
    cls: 'add-sheet',
    onMount(el, close) {
      const amt = el.querySelector('#amt')
      setTimeout(() => amt.focus(), 350)
      el.addEventListener('click', (e) => {
        const sg = e.target.closest('[data-sign]')
        if (sg) {
          sign = +sg.dataset.sign
          el.querySelectorAll('[data-sign]').forEach((b) => b.classList.toggle('on', b === sg))
          el.querySelector('#save').textContent = sign > 0 ? 'Encaisser' : 'Déduire'
          el.querySelector('.amount').classList.toggle('neg', sign < 0)
        }
        const bz = e.target.closest('[data-biz]')
        if (bz) {
          biz = bz.dataset.biz; el.querySelector('#newbiz').value = ''
          el.querySelectorAll('[data-biz]').forEach((b) => b.classList.toggle('on', b === bz))
        }
      })
      el.querySelector('#newbiz').addEventListener('input', (e) => {
        if (e.target.value) el.querySelectorAll('[data-biz]').forEach((b) => b.classList.remove('on'))
      })
      el.querySelector('#save').addEventListener('click', async (ev) => {
        const v = parseFloat(amt.value.replace(/\s/g, '').replace(',', '.'))
        const business = el.querySelector('#newbiz').value.trim() || biz
        const err = el.querySelector('#err')
        if (!(v > 0)) { err.textContent = 'Montant invalide.'; return }
        if (!business) { err.textContent = 'Indique le business.'; return }
        ev.target.disabled = true
        const before = levelOf(myTotal())
        try {
          const amount = Math.round(v * 100) / 100 * sign
          const note = el.querySelector('#note').value.trim() || null
          await s.addEntry({ player_id: me, amount, business, note, day: el.querySelector('#day').value || toKey(new Date()) })
          close()
          if (amount > 0) { ching(); navigator.vibrate?.(25) }
          const name = s.player(me).name
          pushNtfy(`${name} ${euros(amount, { sign: true })}`, business + (note ? ' · ' + note : ''))
          state.tab = 'arene'; renderView(true)
          setTimeout(() => celebrate(me, amount), 500)
          const after = levelOf(myTotal())
          if (after > before) setTimeout(() => levelUp(after, before), 1300)
        } catch (e) { err.textContent = e.message; ev.target.disabled = false }
      })
      amt.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.querySelector('#save').click() })
    },
  })
}
function myTotal() { return state.store.entries.filter((e) => e.player_id === state.cfg.me).reduce((a, e) => a + e.amount, 0) }

function levelUp(lvl, before) {
  const p = state.store.player(state.cfg.me)
  const gear = GEAR_STEPS.filter((g) => g.level > before && g.level <= lvl)
  const wrap = document.createElement('div')
  wrap.className = 'levelup'
  wrap.innerHTML = `<div class="rays" aria-hidden="true"></div>
    <div class="lu-in">
      <div class="lu-k">Niveau</div>
      <div class="lu-n">${lvl}</div>
      <img src="${avatarSrc(p.avatar, lvl, 6)}" alt="">
      <div class="lu-t">${titleOf(lvl)}</div>
      ${gear.length ? `<div class="lu-g">${gear.map((g) => g.label).join(', ')} débloquée${gear.length > 1 ? "s" : ""}</div>` : ''}
    </div>`
  document.body.append(wrap)
  ching()
  const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 500) }
  wrap.addEventListener('click', close)
  setTimeout(close, 4200)
}

// =====================================================================
// Me
// =====================================================================
function viewMe(v) {
  const s = state.store, p = s.player(state.cfg.me)
  const mine = s.entries.filter((e) => e.player_id === p.id)
  const all = mine.reduce((a, e) => a + e.amount, 0)
  const pr = progress(all)
  const month = toKey(new Date()).slice(0, 7)
  const mtot = mine.filter((e) => dayKey(e).startsWith(month)).reduce((a, e) => a + e.amount, 0)
  const rank = totals(s).findIndex((r) => r.player.id === p.id) + 1
  if (!state.draft) state.draft = normalize(p.avatar)
  const next = GEAR_STEPS.find((g) => g.level > pr.level)
  v.innerHTML = `
  <section class="me-hero">
    <div class="me-av" id="me-av"></div>
    <div class="me-id">
      <h1 class="title">${esc(p.name)}</h1>
      <div class="lvline"><span class="lv">NIV ${pr.level}</span> ${titleOf(pr.level)}</div>
      <div class="xp big"><i style="width:${(pr.t * 100).toFixed(1)}%"></i></div>
      <div class="xpl">${euros(pr.left)} avant NIV ${pr.level + 1}${next ? ` · ${next.label} au NIV ${next.level}` : ''}</div>
    </div>
  </section>
  <div class="tiles" id="me-tiles">${meTiles(all, mtot, rank, mine.length)}</div>
  <div id="me-biz">${bizTotals(mine).length ? `<h2 class="label">Business</h2>${bizList(bizTotals(mine))}` : ''}</div>
  <h2 class="label">Avatar</h2>
  <div id="editor"></div>
  <div class="ed-save" id="edsave" hidden><button class="btn ghost" id="edcancel">Annuler</button><button class="btn primary" id="edok">${icon('Check')}Enregistrer</button></div>
  `
  const drawHero = () => { $('#me-av').innerHTML = `<img class="bob" src="${avatarSrc(state.draft, pr.level, 6)}" alt="">` }
  drawHero()
  const dirty = () => { $('#edsave').hidden = JSON.stringify(state.draft) === JSON.stringify(normalize(p.avatar)); drawHero() }
  mountEditor($('#editor'), pr.level, dirty)
  $('#editor .ed-stage').remove()
  dirty()
  $('#edcancel').onclick = () => { state.draft = normalize(p.avatar); mountEditor($('#editor'), pr.level, dirty); $('#editor .ed-stage').remove(); dirty() }
  $('#edok').onclick = async () => {
    await s.updatePlayer(p.id, { avatar: state.draft })
    toast('Avatar enregistré'); state.draft = null; renderView(true)
  }
}
function meTiles(all, mtot, rank, count) {
  return `<div class="tile"><span>Total</span><b>${euros(all)}</b></div>
    <div class="tile"><span>Ce mois</span><b>${euros(mtot)}</b></div>
    <div class="tile"><span>Rang</span><b>${rank}<small>/${state.store.players.length}</small></b></div>
    <div class="tile"><span>Entrées</span><b>${count}</b></div>`
}
function updateMeStats() {
  const s = state.store, p = s.player(state.cfg.me)
  const mine = s.entries.filter((e) => e.player_id === p.id)
  const all = mine.reduce((a, e) => a + e.amount, 0)
  const month = toKey(new Date()).slice(0, 7)
  const mtot = mine.filter((e) => dayKey(e).startsWith(month)).reduce((a, e) => a + e.amount, 0)
  const rank = totals(s).findIndex((r) => r.player.id === p.id) + 1
  const t = $('#me-tiles'); if (t) t.innerHTML = meTiles(all, mtot, rank, mine.length)
}

// =====================================================================
// League
// =====================================================================
function viewLeague(v) {
  const s = state.store, online = s.mode === 'supabase'
  const perm = 'Notification' in window ? Notification.permission : 'unsupported'
  const ntfyOn = localStorage.getItem('moula.ntfy') !== 'off'
  const rows = totals(s)
  v.innerHTML = `
  <h1 class="title">${esc(s.league.name)}</h1>
  <div class="code">CODE <b>${esc(s.league.code)}</b></div>
  ${online ? `
  <div class="card" id="invite">
    <h2 class="label">Inviter</h2>
    <p class="muted">Le lien contient l’accès à la ligue. Envoie-le seulement à ceux qui jouent.</p>
    <div class="row2"><button class="btn primary" id="share">${icon('Share2')}Partager le lien</button><button class="btn" id="copy">${icon('Copy')}Copier</button></div>
  </div>` : `
  <div class="card">
    <h2 class="label">Ligue locale</h2>
    <p class="muted">Les montants restent sur ce téléphone. Pour jouer à plusieurs, crée une ligue en ligne.</p>
    <button class="btn primary wide" id="goonline">${icon('Database')}Créer une ligue en ligne</button>
  </div>`}
  <div class="card">
    <h2 class="label">Joueurs · ${s.players.length}</h2>
    <ul class="members">${rows.map((r) => `<li><img src="${avatarSrc(r.player.avatar, levelOf(r.all), 2, { crop: 'head' })}" alt=""><b>${esc(r.player.name)}</b><span class="lv">NIV ${levelOf(r.all)}</span>${r.player.id === state.cfg.me ? '<span class="you">toi</span>' : ''}</li>`).join('')}</ul>
  </div>
  <div class="card">
    <h2 class="label">Notifications</h2>
    <div class="set"><div><b>Sur ce téléphone</b><small>${perm === 'granted' ? 'Activées' : perm === 'denied' ? 'Bloquées dans les réglages' : perm === 'unsupported' ? 'Installe l’app sur l’écran d’accueil' : 'Désactivées'}</small></div>
      ${perm === 'default' ? `<button class="btn small" id="notif">${icon('Bell', 16)}Activer</button>` : ''}</div>
    ${online && s.league.ntfy_topic ? `
    <div class="set col"><div><b>Alertes quand l’app est fermée</b><small>Moula ne peut pas te prévenir quand elle est fermée. L’app gratuite ntfy le fait à sa place : installe-la, touche +, colle le canal ci-dessous. Tu reçois une alerte à chaque montant ajouté par quelqu’un.</small></div>
      <div class="ntfy-line"><code>${esc(s.league.ntfy_topic)}</code><button class="btn small" id="copytopic">${icon('Copy', 16)}Copier</button></div>
      <div class="row2"><a class="btn small" href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">ntfy iPhone</a><a class="btn small" href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">ntfy Android</a></div></div>
    <label class="set toggle"><div><b>Envoyer mes montants</b><small>Pousse une notif aux autres quand j’ajoute</small></div><input type="checkbox" id="ntfy" ${ntfyOn ? 'checked' : ''}></label>` : ''}
  </div>
  <div class="card">
    <h2 class="label">Thème</h2>
    <div class="themes">
      <div class="th-preview"><div class="sky" data-sky="${resolved()}" aria-hidden="true"></div>
        <div class="th-cap"><b>${THEMES.find((t) => t.id === resolved()).label}</b><small>${THEMES.find((t) => t.id === resolved()).hours}</small></div></div>
      <label class="set toggle"><div><b>Suivre l’heure</b><small>Aube, jour, crépuscule, nuit</small></div><input type="checkbox" id="autoth" ${choice() === 'auto' ? 'checked' : ''}></label>
      <div class="th-seg">${THEMES.map((t) => `<button class="chip ${resolved() === t.id ? (choice() === 'auto' ? 'soft' : 'on') : ''}" data-pick="${t.id}">${t.label}</button>`).join('')}</div>
    </div>
  </div>
  <div class="card">
    <h2 class="label">Cet appareil</h2>
    <div class="row2"><button class="btn" id="switch">${icon('Users')}Changer</button><button class="btn danger" id="leave">${icon('LogOut')}Quitter</button></div>
  </div>`
  $('#share')?.addEventListener('click', async () => {
    const url = inviteLink(state.cfg)
    if (navigator.share) { try { await navigator.share({ title: 'Moula', text: `Rejoins ${s.league.name} sur Moula`, url }) } catch { /* cancelled */ } } else { await navigator.clipboard.writeText(url); toast('Lien copié') }
  })
  $('#copy')?.addEventListener('click', async () => { await navigator.clipboard.writeText(inviteLink(state.cfg)); toast('Lien copié') })
  for (const el of v.querySelectorAll('[data-sky]')) mountSky(el, el.dataset.sky, 11)
  v.querySelector('.themes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return
    setChoice(b.dataset.pick); applyTheme(); renderView()
  })
  $('#autoth').addEventListener('change', (e) => { setChoice(e.target.checked ? 'auto' : resolved()); applyTheme(); renderView() })
  $('#copytopic')?.addEventListener('click', async () => { await navigator.clipboard.writeText(s.league.ntfy_topic); toast('Canal copié') })
  $('#goonline')?.addEventListener('click', renderCreate)
  $('#notif')?.addEventListener('click', async () => { await Notification.requestPermission(); renderView() })
  $('#ntfy')?.addEventListener('change', (e) => { localStorage.setItem('moula.ntfy', e.target.checked ? 'on' : 'off') })
  $('#switch').onclick = () => { state.cfg.me = null; saveConfig(state.cfg); renderWho() }
  $('#leave').onclick = (e) => {
    if (!e.target.closest('button').classList.contains('armed')) { e.target.closest('button').classList.add('armed'); toast('Touche encore pour quitter la ligue sur ce téléphone', 2000); return }
    clearConfig(); state.cfg = null; state.store = null; boot()
  }
}

// ---------- service worker ----------
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

// ---------- launch loader ----------
// Coins land on a pile while the counter runs in steps of different speeds:
// fast to 50, slower to 75, fast again to 97, then 100 once the league is loaded.
function launch() {
  const ready = boot().catch(() => {})
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = document.createElement('div')
  el.className = 'loader'
  el.innerHTML = `<div class="sky" aria-hidden="true"></div>
    <div class="ld-in">
      <div class="ld-pile"><img class="ld-spin" src="${sprites.drop}" alt=""></div>
      <div class="ld-pct">0</div>
      <div class="ld-bar"><i></i></div>
      <div class="ld-name">MOULA</div>
    </div>`
  document.body.append(el)
  mountSky(el.querySelector('.sky'), resolved(), 3)
  const pile = el.querySelector('.ld-pile'), spin = el.querySelector('.ld-spin')
  const pct = el.querySelector('.ld-pct'), bar = el.querySelector('.ld-bar i')
  const COINS = 10, COIN_H = 18
  let coins = 0, isReady = false, skip = false
  ready.then(() => { isReady = true })
  const outCubic = (t) => 1 - (1 - t) ** 3
  const inOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2
  const outQuad = (t) => 1 - (1 - t) * (1 - t)
  const steps = [[0, 50, 420, outCubic], [50, 75, 900, inOutSine], [75, 97, 380, outQuad], [97, 100, 260, outCubic]]
  let i = 0, t0 = performance.now()
  spin.style.bottom = '8px'
  const set = (v) => {
    pct.textContent = Math.floor(v)
    bar.style.width = v + '%'
    while (coins < Math.floor(v / (100 / COINS))) {
      const c = document.createElement('div')
      c.className = 'c'
      c.style.backgroundImage = `url(${coins === COINS - 1 ? sprites.top : sprites.edge})`
      pile.insertBefore(c, spin)
      coins++
      spin.style.bottom = coins * COIN_H + 10 + 'px'
    }
  }
  const finish = () => {
    el.classList.add('out')
    setTimeout(() => el.remove(), 640)
  }
  const frame = (now) => {
    const [a, b, d, ease] = steps[i]
    if (i === 3 && !isReady) { t0 = now; requestAnimationFrame(frame); return }
    const k = skip ? 1 : Math.min(1, (now - t0) / d)
    set(a + (b - a) * ease(k))
    if (k >= 1) {
      if (i === steps.length - 1) { spin.style.opacity = 0; setTimeout(finish, skip ? 0 : 280); return }
      if (skip && i < 3) { i = 3; set(97) } else i++
      t0 = now
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  const onSkip = () => { skip = true }
  el.addEventListener('click', onSkip)
  document.addEventListener('keydown', onSkip, { once: true })
}

launch()
