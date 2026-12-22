// The feed: money, overtakes, new ranks, work of the day, reactions.
import { state, me, game, story, totalOf } from '../state.js'
import { $, esc, icon, avatarSrc, dayLabel, sheet, confirmSheet, toast, fail } from '../ui/kit.js'
import { dayOf, addDays, reactionsOf, tafOf, dateKey, parseAmount } from '../game.js'
import { euros, levelOf, titleOf } from '../levels.js'
import { picto } from '../sprites.js'
import { play, buzz } from '../sound.js'
import { openPlayer } from './overlays.js'

export const REACTS = { feu: 'Feu', sous: 'Sous', roi: 'Roi', oeil: 'Preuve ?' }
let limit = 40
const hour = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })

function reacts(id) {
  const out = {}
  for (const p of state.store.players) { const r = reactionsOf(p)[id]; if (Object.hasOwn(REACTS, r)) (out[r] ||= []).push(p) }
  return out
}
export function entryRow(e, { compact = false } = {}) {
  const p = state.store.player(e.player_id), mine = e.player_id === state.cfg.me, ev = story().get(e.id), rs = reacts(e.id), my = reactionsOf(me())[e.id]
  const link = /https?:\/\/[^\s]+/.exec(e.note || '')?.[0]
  const note = e.note ? (link ? esc(e.note.replace(link, '')) + ` <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">lien</a>` : esc(e.note)) : ''
  return `<li class="entry ${e.pending ? 'pending' : ''} ${compact ? 'compact' : ''}" data-eid="${esc(e.id)}">
    ${compact ? '' : `<button class="face" data-pid="${esc(e.player_id)}" aria-label="${esc(p?.name)}"><img src="${avatarSrc(p?.avatar, levelOf(totalOf(e.player_id)), 2, { crop: 'head' })}" alt=""></button>`}
    <div class="mid"><div class="l1">${compact ? '' : `<b>${esc(p?.name || '?')}</b>`}<span class="bz">${esc(e.business)}</span></div>
      ${note ? `<div class="note">${note}</div>` : ''}
      ${ev && !compact ? `<div class="evs">${ev.passed.length ? `<span class="ev">${ev.place === 1 ? 'Prend la tête' : 'Passe devant ' + ev.passed.map((i) => esc(state.store.player(i)?.name)).join(', ')}</span>` : ''}${ev.rank != null ? `<span class="ev up">Rang ${titleOf(ev.rank)}</span>` : ''}</div>` : ''}
      ${compact ? '' : `<div class="rx">${Object.keys(REACTS).map((k) => { const n = rs[k]?.length || 0; return mine && !n ? '' : `<button class="r ${my === k ? 'on' : ''} ${n ? 'has' : ''}" data-re="${k}" ${mine ? 'disabled' : ''} aria-pressed="${my === k}" aria-label="${REACTS[k]}${n ? ', ' + rs[k].map((x) => esc(x.name)).join(', ') : ''}"><img src="${picto(k, 2)}" alt="">${n ? `<b>${n}</b>` : ''}</button>` }).join('')}</div>`}
    </div>
    <div class="rt"><div class="amt ${e.amount < 0 ? 'neg' : ''}">${euros(e.amount, { sign: true, cents: true })}</div><time>${e.pending ? 'en attente' : dateKey(new Date(e.created_at)) === dayOf(e) ? hour.format(new Date(e.created_at)) : ''}</time>
      ${mine && !compact ? `<button class="icon-btn more" data-edit aria-label="Modifier">${icon('Pencil', 15)}</button>` : ''}</div></li>`
}

export function viewFeed(v, fresh) {
  if (fresh) limit = 40
  const s = state.store, g = game(), today = g.today, days = new Map()
  const at = (k) => { if (!days.has(k)) days.set(k, { list: [], taf: [] }); return days.get(k) }
  s.entries.slice(0, limit).forEach((e) => at(dayOf(e)).list.push(e))
  const all = limit >= s.entries.length, oldest = all ? '' : [...days.keys()].sort()[0]
  const mineToday = tafOf(me())[today] != null
  for (const p of s.players) for (const [d, t] of Object.entries(tafOf(p))) if (d >= oldest && d <= today && /^\d{4}-\d\d-\d\d$/.test(d)) at(d).taf.push([p, t])
  if (!days.size) { v.innerHTML = `<div class="empty"><img src="${picto('sous', 6)}" alt=""><p>Le premier montant ouvre le fil.</p></div>`; return }
  v.innerHTML = [...days.keys()].sort().reverse().map((k) => {
    const { list, taf } = days.get(k), sum = list.reduce((a, e) => a + e.amount, 0)
    return `<section class="day"><h2 class="label"><span>${dayLabel(k, today, addDays(today, -1))}</span>${list.length ? `<span>${euros(sum, { sign: true })}</span>` : ''}</h2>
      ${list.length ? `<ul class="feed">${list.map((e) => entryRow(e)).join('')}</ul>` : ''}
      ${taf.length ? `<ul class="tafs">${taf.map(([p, t]) => `<li><img src="${avatarSrc(p.avatar, levelOf(totalOf(p.id)), 2, { crop: 'head' })}" alt=""><span><b>${esc(p.name)}</b> ${k === today && !mineToday && p.id !== state.cfg.me ? '<i>taf verrouillé</i>' : esc(t) || 'Fait'}</span></li>`).join('')}</ul>` : ''}</section>`
  }).join('') + (all ? '' : `<button class="btn wide" id="more">Plus ancien</button>`)
  v.onclick = (e) => {
    if (e.target.closest('#more')) { limit += 60; return viewFeed(v) }
    const r = e.target.closest('[data-re]')
    if (r) {
      const id = r.closest('.entry').dataset.eid, k = r.dataset.re, on = reactionsOf(me())[id] === k
      play(on ? 'back' : 'react'); buzz(10); s.setX(state.cfg.me, 're', id, on ? null : k)
      const b = v.querySelector(`[data-eid="${CSS.escape(id)}"] [data-re="${k}"]`); if (!on) b?.classList.add('pop'); return
    }
    if (e.target.closest('[data-edit]')) return editEntry(e.target.closest('.entry').dataset.eid)
    const f = e.target.closest('[data-pid]'); if (f) openPlayer(f.dataset.pid)
  }
}

export function editEntry(id) {
  const s = state.store, e = s.entries.find((x) => x.id === id); if (!e || e.player_id !== state.cfg.me) return
  sheet(`<h2 class="sheet-title">Modifier</h2>
    <label class="field"><span>Montant ${e.amount < 0 ? '(dépense)' : '(revenu)'}</span><input id="a" inputmode="decimal" value="${String(Math.abs(e.amount)).replace('.', ',')}"></label>
    <label class="field"><span>Business</span><input id="b" maxlength="40" value="${esc(e.business)}"></label>
    <label class="field"><span>Note</span><input id="n" maxlength="80" value="${esc(e.note)}"></label>
    <label class="field"><span>Jour</span><input id="d" type="date" value="${esc(dayOf(e))}" max="${dateKey()}"></label>
    <p class="err" role="alert"></p>
    <div class="row2"><button class="btn red" id="del">${icon('Trash2', 17)}Supprimer</button><button class="btn primary" id="ok">Enregistrer</button></div>`, {
    label: 'Modifier un montant',
    onMount(el, close) {
      el.querySelector('#ok').onclick = () => {
        const a = parseAmount(el.querySelector('#a').value), b = el.querySelector('#b').value.trim(), d = el.querySelector('#d').value
        if (!a || !b || !d || d > dateKey()) { el.querySelector('.err').textContent = !a ? 'Montant invalide.' : !b ? 'Indique le business.' : 'Jour invalide.'; play('error'); return }
        if (e.pending) { fail('Attends que ce montant soit envoyé.'); return }
        s.editEntry(id, { amount: a * Math.sign(e.amount), business: b, note: el.querySelector('#n').value.trim() || null, day: d }); close(); toast('Montant modifié')
      }
      el.querySelector('#del').onclick = () => { close(); setTimeout(() => confirmSheet('Supprimer ce montant ?', `${euros(e.amount, { sign: true, cents: true })} · ${e.business}`, 'Supprimer', () => { s.deleteEntry(id); toast('Montant supprimé') }), 60) }
    },
  })
}
