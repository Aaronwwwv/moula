// New amount: own keypad, live preview of what it changes.
import { state, me, board, totalOf, story } from '../state.js'
import { $, esc, icon, sheet, toast, shortDay } from '../ui/kit.js'
import { euros, levelOf, progress, titleOf, PLACES } from '../levels.js'
import { addDays, bizKey, dateKey, dayOf, projects } from '../game.js'
import { play, buzz } from '../sound.js'
import { rankUp } from './overlays.js'
import { celebrate } from './ville.js'
import { go } from '../nav.js'
import { announce } from '../notify.js'

const fmt = (s) => { const [a, b] = s.split(','); return (a || '0').replace(/\B(?=(\d{3})+$)/g, '\u202f') + (b != null ? ',' + b : '') }

export function openAdd() {
  const s = state.store, id = state.cfg.me, today = dateKey()
  // most recent business first
  const seen = new Map(); for (const e of s.entries) if (e.player_id === id && !seen.has(bizKey(e.business))) seen.set(bizKey(e.business), e.business)
  const list = [...seen.values()].slice(0, 8)
  let sign = 1, biz = list[0] || '', raw = '', day = today, busy = false
  sheet(`
    <div class="seg two" role="group" aria-label="Sens"><button class="chip" data-sign="1">Revenu</button><button class="chip" data-sign="-1">Dépense</button></div>
    <div class="amount" aria-live="polite"><b></b><span>€</span></div>
    <div class="prev"></div>
    <div class="bizpick" role="group" aria-label="Business">${list.map((b) => `<button class="chip" data-biz="${esc(b)}">${esc(b)}</button>`).join('')}${list.length ? `<button class="chip icon" data-new aria-label="Nouveau business">${icon('Plus', 16)}</button>` : ''}</div>
    <input id="newbiz" class="input" maxlength="40" placeholder="Nom du business" aria-label="Nom du business" autocomplete="off" ${list.length ? 'hidden' : ''}>
    <details class="more"><summary>${icon('Calendar', 15)}<span id="dl">Aujourd’hui</span></summary>
      <div class="days"><button class="chip" data-day="${today}">Aujourd’hui</button><button class="chip" data-day="${addDays(today, -1)}">Hier</button><input id="day" type="date" class="input" value="${today}" max="${today}" aria-label="Jour"></div>
      <input id="note" class="input" maxlength="80" placeholder="Note ou lien" aria-label="Note ou lien" autocomplete="off"></details>
    <div class="pad nodrag">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map((k) => `<button class="key" data-k="${k}" ${k === 'del' ? 'aria-label="Effacer"' : ''}>${k === 'del' ? icon('Delete', 22) : k}</button>`).join('')}</div>
    <button class="btn primary wide big" id="save">Encaisser</button>`, {
    cls: 'add-sheet', label: 'Nouveau montant',
    onMount(el, close) {
      const q = (x) => el.querySelector(x), amt = q('.amount'), save = q('#save'), nb = q('#newbiz')
      const val = () => Math.round(parseFloat(raw.replace(',', '.') || '0') * 100) / 100
      const name = () => (nb.hidden ? biz : nb.value.trim())
      const draw = () => {
        const v = val() * sign
        amt.classList.toggle('neg', sign < 0); amt.classList.toggle('zero', !raw); q('.amount b').textContent = (sign < 0 ? '−' : '') + fmt(raw || '0')
        amt.style.setProperty('--k', Math.max(0.5, Math.min(1, 7 / Math.max(7, fmt(raw).length))))
        el.querySelectorAll('[data-sign]').forEach((b) => { const on = +b.dataset.sign === sign; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) })
        el.querySelectorAll('[data-biz]').forEach((b) => { const on = nb.hidden && b.dataset.biz === biz; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) })
        el.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('on', b.dataset.day === day))
        q('#dl').textContent = (day === today ? 'Aujourd’hui' : day === addDays(today, -1) ? 'Hier' : shortDay(day)) + (q('#note').value.trim() ? ' · note' : '')
        save.textContent = sign > 0 ? 'Encaisser' : 'Déduire'
        // what it changes
        const now = totalOf(id), then = now + v, a = progress(now), b = progress(then), rows = board('tout'), pos = (x) => 1 + rows.filter((r) => r.player.id !== id && r.all > x).length, p0 = pos(now), p1 = pos(then)
        const pass = v > 0 ? rows.filter((r) => r.player.id !== id && r.all >= now && r.all < then && r.all > 0) : []
        q('.prev').innerHTML = `<div class="xp big"><i class="ghost-bar" style="width:${(b.level > a.level ? 100 : b.t * 100).toFixed(1)}%"></i><i style="width:${((b.level < a.level ? b.t : Math.min(a.t, b.level > a.level ? 1 : b.t)) * 100).toFixed(1)}%"></i></div>
          <p>${b.level > a.level ? `<b>${titleOf(b.level)}</b> · ${PLACES[b.level]}` : pass.length ? `Tu passes devant <b>${pass.map((r) => esc(r.player.name)).join(', ')}</b>` : p1 > p0 ? `Tu tombes ${p1}e` : b.max ? 'Rang max' : `${euros(b.left)} avant ${titleOf(b.level + 1)}`}</p>`
      }
      const key = (k) => {
        if (k === 'del') { if (!raw) return; raw = raw.slice(0, -1); play('back') } else {
          if (k === ',' && (raw.includes(',') || !raw)) { if (!raw) raw = '0,'; draw(); return }
          if (raw.includes(',') && raw.split(',')[1].length > 1) return
          if (k !== ',' && !raw.includes(',') && raw.length > 6) return
          raw = raw === '0' && k !== ',' ? k : raw + k; play('key', k === ',' ? 10 : +k)
        }
        buzz(8); draw()
      }
      const miss = (sel, msg) => { play('error'); const n = q(sel); n.classList.remove('nope'); void n.offsetWidth; n.classList.add('nope'); toast(msg, { cls: 'bad' }) }
      // the pad answers on press, not on release
      q('.pad').addEventListener('pointerdown', (e) => { const b = e.target.closest('.key'); if (b) { e.preventDefault(); b.classList.add('dn'); setTimeout(() => b.classList.remove('dn'), 110); key(b.dataset.k) } })
      q('.pad').addEventListener('click', (e) => { const b = e.target.closest('.key'); if (b && e.detail === 0) key(b.dataset.k) })
      el.addEventListener('keydown', (e) => { if (e.target.matches('input')) return; if (/^\d$/.test(e.key)) key(e.key); else if (e.key === ',' || e.key === '.') key(','); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Enter' && e.target === el) save.click() })
      el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-sign]'), b = e.target.closest('[data-biz]'), d = e.target.closest('[data-day]')
        if (a) { sign = +a.dataset.sign; play('tap') } else if (b) { biz = b.dataset.biz; nb.hidden = true; play('tap') } else if (e.target.closest('[data-new]')) { nb.hidden = false; nb.value = ''; nb.focus() } else if (d) { day = d.dataset.day; q('#day').value = day; play('tap') } else return
        draw()
      })
      q('#day').addEventListener('change', (e) => { if (e.target.value && e.target.value <= today) day = e.target.value; else e.target.value = day; draw() })
      q('#note').addEventListener('input', draw)
      save.addEventListener('click', () => {
        if (busy) return
        const v = val() * sign, business = name()
        if (!v) return miss('.amount', 'Il manque le montant')
        if (!business) return miss('#newbiz', 'Il manque le business')
        busy = true
        const before = levelOf(totalOf(id)), known = seen.get(bizKey(business))
        const row = s.addEntry({ player_id: id, amount: v, business: known || business, note: q('#note').value.trim() || null, day })
        const after = levelOf(totalOf(id)), ev = story().get(row.id)
        const cancel = announce(row, ev, after > before ? 14000 : 5500)
        const undo = () => toast(`<span><b class="${v < 0 ? 'neg' : 'gold'}">${euros(v, { sign: true, cents: true })}</b> ${esc(row.business)}</span><u>Annuler</u>`, { ms: 5000, onTap: () => { cancel(); s.deleteEntry(row.id); play('back') } })
        close(); go('ville')
        buzz(v > 0 ? [15, 40, 25] : 20); scrollTo(0, 0)
        if (after > before) return void setTimeout(() => rankUp(after, before, id, undo), 450)
        v > 0 ? play('coins', 5 + Math.log10(v + 1) * 2.4) : play('spend')
        setTimeout(() => celebrate(id, v), 420); undo()
      })
      draw()
    },
  })
}
