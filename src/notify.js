// Alerts: inside the app, on the phone when it is in the background, and
// to the others when I add something.
import { state } from './state.js'
import { titleOf, euros } from './levels.js'
import * as push from './push.js'

// what my friends receive, sent by my phone
// Waits a little, so a typing mistake can be cancelled before it reaches them.
// Leaving the app sends at once. Returns the cancel function.
export function announce(e, ev, ms = 5500) {
  let done = false
  const stop = () => { done = true; clearTimeout(t); document.removeEventListener('visibilitychange', hide) }
  const fire = () => { if (!done) { stop(); tell(e, ev) } }
  const hide = () => { if (document.hidden) fire() }
  const t = setTimeout(fire, ms)
  document.addEventListener('visibilitychange', hide)
  return stop
}
function tell(e, ev) {
  const s = state.store, name = s.player(e.player_id)?.name
  if (s.mode !== 'supabase' || !name || localStorage.getItem('moula.send') === 'off') return
  const extra = ev?.rank != null ? ' · rang ' + titleOf(ev.rank) : ev?.passed?.length ? (ev.place === 1 ? ' · prend la tête' : ' · passe devant ' + ev.passed.map((i) => s.player(i)?.name).join(', ')) : ''
  const send = () => push.notify(s.sb, s.code, { title: `${name} ${euros(e.amount, { sign: true, cents: true })}`, body: e.business + extra, url: './', exceptPlayer: e.player_id })
  // wait for the row to be really online
  if (!s.waiting) return void Promise.resolve(send()).catch(() => {})
  const off = s.on((x) => { if (x.kind === 'sent' && x.entry.id === e.id) { off(); Promise.resolve(send()).catch(() => {}) } if (x.kind === 'refused' && x.op.row?.id === e.id) off() })
}
export async function local(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  // a real push already told this phone
  const s = state.store; if (s.sb && await push.status(s.sb, s.code, state.cfg.me) === 'on') return
  try { const r = await navigator.serviceWorker?.getRegistration(); r ? r.showNotification(title, { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'moula-live' }) : new Notification(title, { body }) } catch { /* ignore */ }
}
