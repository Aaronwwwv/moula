// League settings, behind the gear: invite, players, alerts, sound, theme, device.
import { state, board } from '../state.js'
import { $, esc, icon, avatarSrc, sheet, toast, fail, copy, confirmSheet } from '../ui/kit.js'
import { inviteLink, saveConfig, clearConfig, knownLeagues } from '../store.js'
import { THEMES, choice, setChoice, resolved, applyTheme } from '../themes.js'
import { titleOf, levelOf } from '../levels.js'
import { mountSky } from '../sprites.js'
import { play, soundOn, setSound } from '../sound.js'
import { reboot, whoScreen, createScreen, switchTo } from './accueil.js'
import * as push from '../push.js'
import { installKind, install, steps } from '../install.js'
import SCHEMA from '../../supabase/schema.sql?raw'

const toggle = (id, label, on, sub = '') => `<label class="set toggle"><div><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`

export async function shareInvite() {
  const url = inviteLink(state.cfg)
  if (navigator.share) { try { await navigator.share({ title: 'Moula', text: `Rejoins ${state.store.league.name} sur Moula`, url }) } catch (e) { if (e.name !== 'AbortError') copy(url, 'Lien copié') } } else copy(url, 'Lien copié')
}

export function openLigue(anchor) {
  const s = state.store, online = s.mode === 'supabase', others = knownLeagues().filter((l) => l.league !== s.code)
  play('tap')
  sheet(`<h2 class="sheet-title">${esc(s.league.name)}</h2>
    ${online ? `<section class="box" id="invite"><h3 class="label">Inviter</h3><p class="muted">Le lien ouvre la ligue directement. Garde-le entre vous : il donne accès à tout.</p>
      <div class="row2"><button class="btn" id="copy">${icon('Copy', 17)}Copier</button><button class="btn primary" id="share">${icon('Share2', 17)}Partager</button></div></section>`
    : `<section class="box" id="invite"><h3 class="label">Ligue locale</h3><p class="muted">Les montants restent sur ce téléphone. Pour jouer à plusieurs, il faut une ligue en ligne.</p><button class="btn primary wide" id="online">${icon('Database', 17)}Créer une ligue en ligne</button></section>`}
    <section class="box"><h3 class="label"><span>Joueurs</span><span>${s.players.length}</span></h3><ul class="members">${board('tout').map((r) => `<li><img src="${avatarSrc(r.player.avatar, levelOf(r.all), 2, { crop: 'head' })}" alt=""><b>${esc(r.player.name)}</b><small>${titleOf(levelOf(r.all))}</small>${r.player.id === state.cfg.me ? '<em>toi</em>' : ''}</li>`).join('')}</ul></section>
    ${online ? `<section class="box"><h3 class="label">Notifications</h3><div id="push"><p class="muted">Vérification</p></div>${toggle('send', 'Prévenir les autres', localStorage.getItem('moula.send') !== 'off', 'Quand j’ajoute un montant')}</section>` : ''}
    <section class="box"><h3 class="label">Affichage</h3>${toggle('snd', 'Sons', soundOn())}${toggle('auto', 'Thème selon l’heure', choice() === 'auto')}
      <div class="themes" role="group" aria-label="Thème">${THEMES.map((t) => `<button class="th" data-pick="${t.id}"><div class="sky" data-sky="${t.id}"></div><span>${t.label}</span></button>`).join('')}</div></section>
    <section class="box"><h3 class="label">Ce téléphone</h3>
      ${{ ios: steps, prompt: `<button class="btn primary wide" id="inst">${icon('Download', 17)}Installer l’app</button>` }[installKind()] || ''}
      ${others.length ? `<ul class="leagues">${others.map((l) => `<li><button class="btn wide" data-lg="${esc(l.league)}">${icon('RefreshCw', 16)}${esc(l.name || l.league)}</button></li>`).join('')}</ul>` : ''}
      <div class="row2"><button class="btn" id="who">${icon('Users', 17)}Changer de joueur</button><button class="btn red" id="leave">${icon('LogOut', 17)}Quitter</button></div></section>`, {
    label: 'Réglages de la ligue', cls: 'tall',
    onMount(el, close) {
      const q = (x) => el.querySelector(x)
      q('#share')?.addEventListener('click', shareInvite)
      q('#inst')?.addEventListener('click', () => { install(); close() })
      q('#copy')?.addEventListener('click', () => copy(inviteLink(state.cfg), 'Lien copié'))
      q('#online')?.addEventListener('click', () => { close(); createScreen() })
      q('#send')?.addEventListener('change', (e) => localStorage.setItem('moula.send', e.target.checked ? 'on' : 'off'))
      q('#snd').addEventListener('change', (e) => { setSound(e.target.checked); play('coin') })
      for (const n of el.querySelectorAll('[data-sky]')) mountSky(n, n.dataset.sky, 11)
      const marks = () => { el.querySelectorAll('[data-pick]').forEach((b) => { const on = b.dataset.pick === resolved(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }); q('#auto').checked = choice() === 'auto' }
      const theme = (c) => { setChoice(c); if (applyTheme()) dispatchEvent(new Event('moula:theme')); marks() }
      marks()
      el.addEventListener('click', (e) => {
        const t = e.target.closest('[data-pick]'); if (t) { play('tap'); return theme(t.dataset.pick) }
        const l = e.target.closest('[data-lg]'); if (l) { close(); switchTo(knownLeagues().find((x) => x.league === l.dataset.lg)) }
      })
      q('#auto').addEventListener('change', (e) => theme(e.target.checked ? 'auto' : resolved()))
      q('#who').onclick = () => { close(); whoScreen(true) }
      q('#leave').onclick = () => { close(); setTimeout(() => confirmSheet('Quitter la ligue ?', online ? 'Ton joueur et tes montants restent en ligne. Le lien d’invitation te fait revenir.' : 'La ligue reste enregistrée sur ce téléphone.', 'Quitter', () => { if (online) push.disable(s.sb, s.code, state.cfg.me); clearConfig(); state.cfg = null; reboot() }), 60) }
      if (online) drawPush(q('#push'))
      if (anchor) setTimeout(() => q('#' + anchor)?.scrollIntoView({ block: 'nearest' }), 50)
    },
  })
}

async function drawPush(root) {
  const s = state.store, me = state.cfg.me, st = await push.status(s.sb, s.code, me)
  if (!root.isConnected) return
  paintPush(root, st, s, me)
}
function paintPush(root, st, s, me) {
  const sql = s.sb.supabaseUrl?.match(/\/\/([a-z0-9]+)\.supabase/)?.[1]
  root.innerHTML = {
    on: toggle('p', 'Sur ce téléphone', true), off: toggle('p', 'Sur ce téléphone', false, 'Même quand l’app est fermée'),
    denied: '<p class="muted">Bloquées dans les réglages du téléphone. Autorise Moula dans Réglages, Notifications, puis reviens ici.</p>',
    install: '<p class="muted">Sur iPhone, installe d’abord l’app : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Ouvre-la depuis l’icône et reviens ici.</p>',
    unsupported: '<p class="muted">Ce navigateur ne gère pas les notifications.</p>',
    nodb: `<p class="muted">La base de la ligue doit être mise à jour une fois, par celui qui l’a créée. Copie le script, colle-le dans Supabase, touche Run. Rien n’est effacé.</p><div class="row2"><button class="btn" id="sql">${icon('Copy', 17)}Copier</button><a class="btn primary" href="https://supabase.com/dashboard/project/${esc(sql || '_')}/sql/new" target="_blank" rel="noopener">Ouvrir Supabase</a></div>`,
  }[st] || ''
  root.querySelector('#sql')?.addEventListener('click', () => copy(SCHEMA, 'Script copié'))
  root.querySelector('#p')?.addEventListener('change', async (e) => {
    const on = e.target.checked; e.target.disabled = true
    let r; try { r = on ? await push.enable(s.sb, s.code, me) : await push.disable(s.sb, s.code, me) } catch { r = 'off'; fail('Activation impossible, réessaie avec du réseau') }
    if (root.isConnected) paintPush(root, r, s, me)
    if (r === 'on') { play('win'); toast('Notifications activées') }
  })
}
