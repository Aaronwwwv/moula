// My page: my place, my numbers, my businesses, my look.
import { state, me, game, board, totalOf } from '../state.js'
import { $, esc, icon, avatarSrc, sheet, toast, monthLabel, shortDay } from '../ui/kit.js'
import { euros, levelOf, progress, titleOf, PLACES } from '../levels.js'
import { dateKey, dayOf, projects, history, parseAmount, tafOf } from '../game.js'
import { lineChart } from '../ui/charts.js'
import { picto } from '../sprites.js'
import { seedOf } from '../world/city.js'
import { OPTIONS, CATEGORIES, normalize, randomAvatar } from '../avatar.js'
import { play } from '../sound.js'
import { paintScene, projectRow, openProject, openRanks } from './overlays.js'

export function viewMoi(v) {
  const s = state.store, p = me(), g = game(), id = p.id, mine = s.entries.filter((e) => e.player_id === id), all = totalOf(id), pr = progress(all)
  const month = dateKey().slice(0, 7), mtot = mine.filter((e) => dayOf(e).startsWith(month)).reduce((a, e) => a + e.amount, 0), rows = board('tout'), place = rows.findIndex((r) => r.player.id === id) + 1
  const goal = p.avatar?.x?.goal?.m === month ? p.avatar.x.goal.v : null, pj = projects(s.entries, id), titles = g.titles().filter((t) => t.id === id), cups = g.cups().filter((c) => c.winners.includes(id))
  const best = mine.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount)[0], months = new Map()
  for (const e of mine) months.set(dayOf(e).slice(0, 7), (months.get(dayOf(e).slice(0, 7)) || 0) + e.amount)
  const bestM = [...months].sort((a, b) => b[1] - a[1])[0], tafs = Object.keys(tafOf(p)).length
  v.innerHTML = `
  <section class="hero"><div class="scene" id="scene"></div>
    <button class="btn small dress" id="dress">${icon('Shirt', 16)}Tenue</button>
    <div class="hero-t"><h1>${esc(p.name)}</h1><p>${titleOf(pr.level)} · ${PLACES[pr.level]}</p></div></section>
  <button class="next" id="ranks">${pr.max ? '<span>Rang max</span>' : `<span>${euros(pr.left)} avant <b>${titleOf(pr.level + 1)}</b></span><span>${PLACES[pr.level + 1]}</span>`}<div class="xp big"><i style="width:${(pr.t * 100).toFixed(1)}%"></i></div></button>
  <div class="tiles"><div class="tile"><span>Total</span><b>${euros(all)}</b></div><div class="tile"><span>Place</span><b>${place}<small> / ${rows.length}</small></b></div></div>
  <button class="card goal" id="goal"><h2 class="label"><span>${esc(monthLabel(month))}</span><span>${goal ? 'objectif ' + euros(goal) : 'fixer un objectif'}</span></h2>
    <div class="goal-n"><b>${euros(mtot)}</b>${goal ? `<em>${Math.max(0, Math.floor((mtot / goal) * 100))} %</em>` : ''}</div>${goal ? `<div class="xp big"><i style="width:${Math.max(0, Math.min(100, (mtot / goal) * 100)).toFixed(1)}%"></i></div>` : ''}</button>
  ${mine.length ? '<section class="card"><h2 class="label">Évolution</h2><div class="curve"></div></section>' : ''}
  ${pj.length ? `<section class="card"><h2 class="label">Business</h2><ul class="pj">${pj.map(projectRow).join('')}</ul></section>` : ''}
  ${titles.length || cups.length ? `<section class="card"><h2 class="label">Titres</h2><div class="badges">${cups.map((c) => `<span><img src="${picto('coupe', 2)}" alt="Coupe"> ${esc(monthLabel(c.month))}</span>`).join('')}${titles.map((t) => `<span><b>${t.label}</b> ${t.money ? euros(t.v) : t.v}</span>`).join('')}</div></section>` : ''}
  ${best ? `<section class="card"><h2 class="label">Records</h2><dl class="facts"><div><dt>Plus gros montant</dt><dd>${euros(best.amount)}<small>${esc(best.business)}</small></dd></div><div><dt>Meilleur mois</dt><dd>${euros(bestM[1])}<small>${esc(monthLabel(bestM[0]))}</small></dd></div><div><dt>Tafs publiés</dt><dd>${tafs}</dd></div></dl></section>` : ''}`
  paintScene($('#scene', v), pr.level, pr.t, { seed: seedOf(id), lights: mine.length, avatar: p.avatar })
  const c = $('.curve', v); if (c) { const h = history([p], mine); lineChart(c, h.days, h.series[0].v) }
  v.onclick = (e) => {
    if (e.target.closest('#dress')) return openWardrobe()
    if (e.target.closest('#ranks')) return openRanks()
    if (e.target.closest('#goal')) return openGoal(goal, month)
    const b = e.target.closest('[data-pj]'); if (b) openProject(id, b.dataset.pj)
  }
}

function openGoal(goal, month) {
  play('tap')
  sheet(`<h2 class="sheet-title">Objectif ${esc(monthLabel(month))}</h2><div class="quick">${[100, 250, 500, 1000, 2500, 5000].map((x) => `<button class="chip ${x === goal ? 'on' : ''}" data-v="${x}">${euros(x)}</button>`).join('')}</div>
    <input class="input" id="g" inputmode="decimal" placeholder="Autre montant" aria-label="Autre montant" value="${goal ? String(goal).replace('.', ',') : ''}"><div class="row2">${goal ? '<button class="btn" id="no">Retirer</button>' : '<button class="btn" data-close>Annuler</button>'}<button class="btn primary" id="ok">Enregistrer</button></div>`, {
    label: 'Objectif du mois',
    onMount(el, close) {
      const set = (v) => { const id = state.cfg.me; state.store.setX(id, 'goal', 'v', v); state.store.setX(id, 'goal', 'm', v ? month : null); play('win'); close() }
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) set(+b.dataset.v) })
      el.querySelector('#no')?.addEventListener('click', () => set(null))
      el.querySelector('#ok').onclick = () => { const v = parseAmount(el.querySelector('#g').value); if (v) set(v); else { play('error'); el.querySelector('#g').focus() } }
    },
  })
}

// ---------- wardrobe ----------
const HEADS = new Set(['skin', 'hairColor', 'hair', 'beard', 'hat', 'glasses'])
let cat = 'top'
export function mountEditor(root, look, level, onChange) {
  root.innerHTML = `<div class="ed"><div class="ed-stage"><img alt="Aperçu"><button class="info-btn" data-rand aria-label="Au hasard">${icon('Shuffle', 17)}</button></div>
    <div class="ed-cats nodrag" role="group" aria-label="Catégories">${CATEGORIES.map((c) => `<button class="chip" data-cat="${c.key}">${c.label}</button>`).join('')}</div><div class="ed-opts"></div></div>`
  const im = root.querySelector('.ed-stage img')
  let n = 0
  const draw = (all) => {
    im.src = avatarSrc(look, level, 6, n++ % 4 === 3 ? { pose: 'flex' } : {}); im.classList.remove('pop'); void im.offsetWidth; im.classList.add('pop')
    root.querySelectorAll('[data-cat]').forEach((b) => { const on = b.dataset.cat === cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) })
    if (all) root.querySelector('.ed-opts').innerHTML = OPTIONS[cat].map((o) => { const h = HEADS.has(cat); return `<button class="opt" data-opt="${o.id}"><img src="${avatarSrc({ ...look, [cat]: o.id }, level, h ? 4 : 2, h ? { crop: 'head' } : {})}" alt=""><span>${o.label}</span></button>` }).join('')
    root.querySelectorAll('[data-opt]').forEach((b) => { const on = look[cat] === b.dataset.opt; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) })
  }
  root.onclick = (e) => {
    const c = e.target.closest('[data-cat]'), o = e.target.closest('[data-opt]')
    if (c) { cat = c.dataset.cat; play('tap'); draw(true); return }
    if (o) look = { ...look, [cat]: o.dataset.opt }; else if (e.target.closest('[data-rand]')) look = randomAvatar(); else return
    play('key', 4); draw(!o); onChange?.(look)
  }
  draw(true)
}
function openWardrobe() {
  const p = me(), level = levelOf(totalOf(p.id)); let look = normalize(p.avatar)
  play('tap')
  sheet(`<div id="editor"></div><div class="row2 sticky"><button class="btn" data-close>Annuler</button><button class="btn primary" id="ok">Enregistrer</button></div>`, {
    label: 'Tenue', cls: 'tall',
    onMount(el, close) { mountEditor(el.querySelector('#editor'), look, level, (l) => { look = l }); el.querySelector('#ok').onclick = () => { state.store.setLook(p.id, look); close(); play('win'); toast('Tenue enregistrée') } },
  })
}
