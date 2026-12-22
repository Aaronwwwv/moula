// Before the league: welcome, create, join, choose a player.
import { state } from '../state.js'
import { $, esc, icon, avatarSrc, toast, copy, confirmSheet, still } from '../ui/kit.js'
import { connect, saveConfig, clearConfig, parseInvite, createLocalLeague, createOnlineLeague, rememberLeague, knownLeagues } from '../store.js'
import { mountCity } from '../world/city.js'
import { randomAvatar } from '../avatar.js'
import { levelOf } from '../levels.js'
import { resolved } from '../themes.js'
import { play } from '../sound.js'
import { standalone } from '../install.js'
import { mountEditor } from './moi.js'
import SCHEMA from '../../supabase/schema.sql?raw'

const app = document.getElementById('app')
let shell = () => {}, onEvent = () => {}, city = null
export function wire(a, b) { shell = a; onEvent = b }
const clean = () => { city?.destroy(); city = null; document.body.classList.remove('in') }

export async function reboot() {
  clean()
  state.store?.destroy(); state.store = null
  const cfg = state.cfg
  if (!cfg) return welcome()
  if (!$('.loader')) app.innerHTML = '<div class="loading"><span>Connexion</span></div>'
  let s
  try { s = await connect(cfg) } catch (e) { if (state.cfg === cfg) errorScreen(e.message); return }
  if (state.cfg !== cfg) { s.destroy(); return }
  state.store = s
  rememberLeague(cfg, s.league.name)
  s.on(onEvent)
  if (!cfg.me || !s.player(cfg.me)) return whoScreen()
  shell()
}
export function switchTo(cfg) { if (!cfg) return; const { name, ...c } = cfg; state.cfg = c; saveConfig(c); reboot() }

// An invite never replaces the current league silently.
export function takeInvite(hash) {
  const found = parseInvite(hash); if (!found) return false
  const { me: self, ...inv } = found
  history.replaceState(null, '', location.pathname + location.search)
  if (state.cfg?.league === inv.league) return false
  if (standalone()) { // the icon opens on the same address every time
    if (localStorage.getItem('moula.start') === inv.league) return false
    localStorage.setItem('moula.start', inv.league)
  }
  const known = knownLeagues().find((l) => l.league === inv.league), next = { mode: 'supabase', ...inv, me: known?.me || (standalone() ? self : null) }
  if (!state.cfg) { state.cfg = next; saveConfig(next); return true }
  setTimeout(() => confirmSheet('Changer de ligue ?', 'Ce lien ouvre une autre ligue. L’actuelle reste dans les réglages, tu pourras y revenir.', 'Changer', () => switchTo(next), false), 900)
  return false
}

function welcome() {
  clean()
  if (location.hash) history.replaceState(null, '', location.pathname + location.search)
  app.innerHTML = `<div class="welcome"><div class="city" id="wc"></div><div class="w-body"><h1 class="logo">MOULA</h1>
    <div class="w-actions"><button class="btn primary big" data-go="create">Créer une ligue</button><button class="btn" data-go="join">Rejoindre avec un lien</button><button class="btn flat" data-go="local">Essayer sur ce téléphone</button></div></div></div>`
  city = mountCity($('#wc'), { theme: resolved() })
  const L = [['denimtears', 'jean', 'jordan', 'metisse', 'boucles', 'bouc'], ['nike', 'jogging', 'nike', 'noire', 'degrade', 'courte'], ['polo', 'classe', 'ralph', 'blanche', 'court', 'aucune'], ['varsity', 'cargo', 'airforce', 'mate', 'tresses', 'aucune'], ['doudoune', 'jeannoir', 'tn', 'halee', 'milong', 'moustache'], ['manteau', 'classe', 'costume', 'blanche', 'meches', 'courte'], ['costard', 'classe', 'mocassins', 'noire', 'rase', 'longue']]
  city.set(L.map(([top, bottom, shoes, skin, hair, beard], i) => ({ id: 'w' + i, name: '', avatar: { top, bottom, shoes, skin, hair, beard, hairColor: i === 2 ? 'blond' : 'noir' }, rank: i, t: 0.7, lights: 12, share: (i + 1) / 7, place: 7 - i, label: '' })))
  // slow walk from the cardboard to the palace and back
  let dir = 1
  const c = city, tour = () => { if (c !== city) return; c.focus(dir > 0 ? 'w6' : 'w0', false, 0.22); dir = -dir; setTimeout(tour, 19000) }
  if (still()) c.focus('w4', true); else setTimeout(tour, 700)
  $('.w-actions').onclick = (e) => { const g = e.target.closest('[data-go]')?.dataset.go; if (!g) return; play('tap'); ({ create: createScreen, join: joinScreen, local: localScreen })[g]() }
}

function page(title, body, back = () => (state.store ? shell() : welcome())) {
  clean(); scrollTo(0, 0)
  app.innerHTML = `<div class="form-page"><button class="icon-btn back" aria-label="Retour">${icon('ArrowLeft', 22)}</button><h1>${esc(title)}</h1>${body}</div>`
  $('.back').onclick = () => { play('back'); back() }
}
function localScreen() {
  page('Ligue locale', `<p class="muted">Tout reste sur ce téléphone.</p><label class="field"><span>Nom de la ligue</span><input id="n" maxlength="32" value="La déterre"></label><button class="btn primary wide big" id="go">Créer</button>`)
  $('#go').onclick = async () => { const league = await createLocalLeague($('#n').value.trim() || 'Ligue'); state.cfg = { mode: 'local', league, me: null }; saveConfig(state.cfg); reboot() }
}
function joinScreen() {
  page('Rejoindre', `<label class="field"><span>Lien d’invitation</span><textarea id="inv" rows="4" autocapitalize="off" spellcheck="false"></textarea></label><p class="err" role="alert"></p><button class="btn primary wide big" id="go">Rejoindre</button>`)
  $('#go').onclick = () => { const inv = parseInvite($('#inv').value); if (!inv) { $('.err').textContent = 'Ce lien n’est pas une invitation Moula. Copie-le en entier.'; play('error'); return } switchTo({ mode: 'supabase', url: inv.url, key: inv.key, league: inv.league, me: knownLeagues().find((l) => l.league === inv.league)?.me || null }) }
}

// Accepts the API URL, the dashboard link or the bare project id.
// With nothing usable, reads the project id inside the anon key.
function projectUrl(raw, key) {
  const v = String(raw || '').trim()
  let m = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i)
  if (m) return `https://${m[1].toLowerCase()}.supabase.co`
  m = v.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.(co|in)/i)
  if (m) return `https://${m[1].toLowerCase()}.supabase.${m[2].toLowerCase()}`
  if (/^[a-z0-9]{15,30}$/i.test(v)) return `https://${v.toLowerCase()}.supabase.co`
  try { const p = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); if (/^[a-z0-9]+$/.test(p.ref)) return `https://${p.ref}.supabase.co` } catch { /* not a JWT */ }
  return null
}
export function createScreen() {
  page('Nouvelle ligue', `<ol class="steps">
      <li>Crée un projet gratuit sur <a href="https://supabase.com/dashboard/new" target="_blank" rel="noopener">supabase.com</a>.</li>
      <li>Dans <b>SQL Editor</b>, colle le script et touche <b>Run</b>. <button class="btn small" id="sql">${icon('Copy', 16)}Copier le script</button></li>
      <li>Dans <b>Project Settings</b>, copie l’URL du projet et la clé <b>anon</b> ou <b>publishable</b>.</li></ol>
    <label class="field"><span>URL du projet</span><input id="url" placeholder="https://xxxx.supabase.co" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Clé</span><input id="key" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span>Nom de la ligue</span><input id="n" maxlength="32" value="La déterre"></label>
    <p class="err" role="alert"></p><button class="btn primary wide big" id="go">Créer la ligue</button>`)
  $('#sql').onclick = () => copy(SCHEMA, 'Script copié')
  $('#go').onclick = async () => {
    const key = $('#key').value.trim(), url = projectUrl($('#url').value, key), b = $('#go'), err = $('.err')
    // the secret key opens everything and would travel in the invite link
    let role = ''; try { role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { /* new format */ }
    if (role === 'service_role' || key.startsWith('sb_secret_')) { err.textContent = 'C’est la clé secrète, ne la partage jamais. Prends la clé anon ou publishable.'; return }
    if (!url || key.length < 20) { err.textContent = 'URL ou clé manquante.'; return }
    b.disabled = true; b.textContent = 'Création'; err.textContent = ''
    try { const league = await createOnlineLeague(url, key, $('#n').value.trim() || 'Ligue'); state.cfg = { mode: 'supabase', url, key, league, me: null }; saveConfig(state.cfg); reboot() } catch (e) {
      err.textContent = /relation|does not exist|schema cache/i.test(e.message) ? 'Tables introuvables : lance le script d’abord.' : /fetch|network|load failed/i.test(e.message) ? 'Projet injoignable : vérifie l’URL et ta connexion.' : /api key|jwt|401/i.test(e.message) ? 'Clé refusée.' : e.message
      b.disabled = false; b.textContent = 'Créer la ligue'
    }
  }
}
function errorScreen(msg) {
  clean()
  const net = /fetch|load failed|network|serveur|timeout/i.test(msg)
  app.innerHTML = `<div class="form-page"><h1>${net ? 'Pas de connexion' : 'Ligue inaccessible'}</h1><p class="muted">${net ? 'Impossible de joindre la ligue. Si ton réseau marche, son projet Supabase est peut-être en pause : celui qui l’a créé peut le relancer depuis supabase.com.' : esc(msg)}</p><button class="btn primary wide" id="retry">${icon('RefreshCw')}Réessayer</button><button class="btn wide" id="reset">Quitter cette ligue</button></div>`
  $('#retry').onclick = reboot
  $('#reset').onclick = () => confirmSheet('Quitter la ligue ?', 'Il faudra le lien d’invitation pour revenir.', 'Quitter', () => { clearConfig(); state.cfg = null; reboot() })
}

// ---------- which player on this phone ----------
export function whoScreen(change) {
  const s = state.store, all = new Map(); for (const e of s.entries) all.set(e.player_id, (all.get(e.player_id) || 0) + e.amount)
  if (!s.players.length) return newPlayer()
  const body = `<div class="who">${s.players.map((p) => `<button data-id="${esc(p.id)}"><img src="${avatarSrc(p.avatar, levelOf(all.get(p.id) || 0), 3)}" alt=""><b>${esc(p.name)}</b></button>`).join('')}<button class="new" id="new">${icon('Plus', 26)}<b>Nouveau</b></button></div>`
  page('C’est qui ?', body, change ? () => shell() : () => { clearConfig(); state.cfg = null; reboot() })
  $('.who').onclick = (e) => {
    const t = e.target.closest('[data-id]')
    if (t) { play('win'); pick(t.dataset.id) } else if (e.target.closest('#new')) { play('tap'); newPlayer() }
  }
}
function pick(id) { state.cfg.me = id; saveConfig(state.cfg); rememberLeague(state.cfg, state.store.league.name); shell() }
function newPlayer() {
  let look = randomAvatar()
  page('Ton perso', `<label class="field"><span>Prénom</span><input id="pn" maxlength="18" autocomplete="given-name" enterkeyhint="done"></label><div id="editor"></div><p class="err" role="alert"></p><div class="sticky"><button class="btn primary wide big" id="go">Entrer</button></div>`, () => (state.store.players.length ? whoScreen(!!state.cfg.me) : (clearConfig(), state.cfg = null, reboot())))
  mountEditor($('#editor'), look, 0, (l) => { look = l })
  $('#go').onclick = async () => {
    const name = $('#pn').value.trim(), err = $('.err'), b = $('#go')
    const bad = (m) => { err.textContent = m; play('error'); toast(m, { cls: 'bad' }); $('#pn').focus() }
    if (!name) return bad('Il faut un prénom.')
    if (state.store.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return bad('Ce prénom est déjà pris.')
    b.disabled = true
    try { const p = await state.store.addPlayer(name, look); play('rank'); pick(p.id) } catch (e) { b.disabled = false; bad(/fetch|load failed/i.test(e.message) ? 'Pas de réseau, réessaie.' : e.message) }
  }
}
