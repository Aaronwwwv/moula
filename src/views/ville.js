// The street: the city on top, the ranking under it.
import { state, me, board, story, game } from '../state.js'
import { $, esc, icon, avatarSrc, countUp, still } from '../ui/kit.js'
import { mountCity } from '../world/city.js'
import { euros, levelOf, progress, titleOf } from '../levels.js'
import { resolved } from '../themes.js'
import { play } from '../sound.js'
import { openPlayer, openRace, openShare } from './overlays.js'
import { go } from '../nav.js'

let city = null, shown = new Map(), saved = null, sig = '', seen = false
const PERIODS = { tout: 'Total', mois: 'Mois', semaine: 'Semaine' }

function cityPlayers(rows) {
  const max = Math.max(0.01, ...rows.map((r) => r.total)), counts = new Map()
  for (const e of state.store.entries) counts.set(e.player_id, (counts.get(e.player_id) || 0) + 1)
  return rows.map((r, i) => {
    const p = progress(r.all)
    return { id: r.player.id, name: r.player.name, avatar: r.player.avatar, rank: p.level, t: p.t, lights: counts.get(r.player.id) || 0, share: Math.max(0, r.total / max), place: i + 1, label: euros(r.total), me: r.player.id === state.cfg.me }
  }).reverse()
}

export function viewVille(v, fresh) {
  const rows = board(state.period), th = resolved()
  if (fresh || !$('.city', v)) {
    unmountVille()
    v.innerHTML = `
    <section class="city" aria-label="La rue"></section>
    <div class="panel">
      <div class="seg" role="group" aria-label="Période">${Object.entries(PERIODS).map(([k, l]) => `<button class="chip" data-period="${k}">${l}</button>`).join('')}</div>
      <ol class="board"></ol>
      <div class="acts">
        <button class="btn" id="race">${icon('Play', 16)}Course</button>
        <button class="btn" id="share">${icon('ImageDown', 16)}Image</button>
        <button class="btn" id="toinvite">${icon('UserPlus', 16)}Inviter</button>
      </div>
    </div>`
    city = mountCity($('.city', v), { theme: th, onTap: openPlayer })
    sig = ''
    v.onclick = (e) => {
      const p = e.target.closest('[data-period]')
      if (p) { if (state.period !== p.dataset.period) { play('tap'); state.period = p.dataset.period; viewVille(v) } return }
      if (e.target.closest('#race')) return openRace()
      if (e.target.closest('#share')) return openShare()
      if (e.target.closest('#toinvite')) return go('ligue', 'invite')
      const r = e.target.closest('.row'); if (r) openPlayer(r.dataset.pid)
    }
  }
  const list = cityPlayers(rows), k = JSON.stringify(list) + th
  if (k !== sig) {
    const cam = city.cam; city.set(list); sig = k
    if (saved != null) { city.cam = saved; saved = null } else if (fresh) {
      const mine = rows.find((r) => r.player.id === state.cfg.me), lead = rows[0]
      if (!seen && !still()) { seen = true; city.start('begin'); setTimeout(() => city?.focus(lead.player.id), 500) } else city.focus((mine || lead).player.id, true)
    } else city.cam = cam
  }
  for (const b of v.querySelectorAll('[data-period]')) { const on = b.dataset.period === state.period; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }
  drawBoard($('.board', v), rows)
}

function drawBoard(ol, rows) {
  // moves are animated from the old place to the new one
  const old = new Map([...ol.children].map((c) => [c.dataset.pid, c.offsetTop]))
  ol.innerHTML = rows.map((r, i) => {
    const p = progress(r.all), up = rows[i - 1], gap = up ? up.total - r.total : 0
    const sub = i === 0 ? (rows[1] && r.total > 0 ? `${euros(r.total - rows[1].total)} d’avance` : p.max ? 'Rang max' : `${euros(p.left)} avant ${titleOf(p.level + 1)}`) : gap > 0 ? `${euros(Math.ceil(gap))} derrière ${esc(up.player.name)}` : 'à égalité'
    return `<li><button class="row ${r.player.id === state.cfg.me ? 'me' : ''} ${i === 0 && r.total > 0 ? 'first' : ''}" data-pid="${esc(r.player.id)}">
      <span class="rk">${i + 1}</span>
      <img class="head" src="${avatarSrc(r.player.avatar, p.level, 3, { crop: 'head' })}" alt="">
      <span class="mid"><span class="nm"><b>${esc(r.player.name)}</b><em>${titleOf(p.level)}</em></span>
        <span class="xp" aria-hidden="true"><i style="width:${(p.t * 100).toFixed(1)}%"></i></span><small>${sub}</small></span>
      <span class="amt ${r.total < 0 ? 'neg' : ''}"></span></button></li>`
  }).join('')
  ;[...ol.children].forEach((li, i) => {
    const r = rows[i], id = r.player.id; li.dataset.pid = id
    const a = li.querySelector('.amt'), from = shown.get(id); shown.set(id, r.total)
    from != null && from !== r.total ? countUp(a, from, r.total, (x) => euros(x)) : (a.textContent = euros(r.total))
    const y = old.get(id); if (y != null && y !== li.offsetTop && !still()) li.animate([{ transform: `translateY(${y - li.offsetTop}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' })
  })
}

export function unmountVille() { if (city) { saved = city.cam; city.destroy(); city = null } }
export const forgetCam = () => { saved = null }

// coins fall on the pile of a player
export function celebrate(id, amount) {
  if (!city) return
  city.focus(id)
  setTimeout(() => city?.rain(id, amount), 420)
}
