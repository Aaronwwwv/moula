// Installing the app on the phone.
import { state } from './state.js'
import { inviteLink } from './store.js'
import { needsInstall } from './push.js'
import { icon, sheet, layers } from './ui/kit.js'

let prompt = null
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e })
addEventListener('appinstalled', () => { prompt = null })

export const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
// 'ios': by hand from Safari, 'prompt': one button, null: nothing to do
export const installKind = () => (standalone() ? null : needsInstall() ? 'ios' : prompt ? 'prompt' : null)
export async function install() {
  const p = prompt; if (!p) return
  prompt = null; p.prompt(); await p.userChoice.catch(() => {})
}

// Safari only: the address carries the league and the player, so the icon
// opens on them. The player part is read by the installed app alone.
export function keepAddress() {
  if (!needsInstall() || state.cfg?.mode !== 'supabase') return
  history.replaceState(history.state, '', location.pathname + '#' + inviteLink(state.cfg).split('#')[1] + (state.cfg.me ? '&p=' + state.cfg.me : ''))
}

export const steps = `<ol class="steps"><li>Dans Safari, touche <b>Partager</b> ${icon('Share', 16)}. Il est parfois derrière les trois points.</li><li>Choisis <b>Sur l’écran d’accueil</b>, puis <b>Ajouter</b>.</li><li>Ouvre Moula depuis son icône.</li></ol>`

// once, after the first arrival in an online league
export function offerInstall() {
  if (state.cfg?.mode !== 'supabase' || localStorage.getItem('moula.install')) return
  setTimeout(() => {
    const k = installKind(); if (!k || layers()) return
    localStorage.setItem('moula.install', '1')
    sheet(`<h2 class="sheet-title">Installer Moula</h2>${k === 'ios' ? steps + '<button class="btn primary wide" data-close>Compris</button>' : '<div class="row2"><button class="btn" data-close>Plus tard</button><button class="btn primary" id="inst">Installer</button></div>'}`, {
      label: 'Installer Moula', onMount(el, close) { el.querySelector('#inst')?.addEventListener('click', () => { install(); close() }) },
    })
  }, 3500)
}
