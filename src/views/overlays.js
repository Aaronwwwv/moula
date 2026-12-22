// Everything that opens above the tabs: player sheet, ranks, race, share
// picture, weekly recap, rank-up scene.
import { state, me, game, board, story, totalOf } from '../state.js'
import { $, esc, icon, avatarSrc, sheet, screen, toast, fail, still, shortDay, monthLabel } from '../ui/kit.js'
import { RANKS, PLACES, euros, levelOf, progress, titleOf, threshold, MAX_LEVEL } from '../levels.js'
import { addDays, projects, history, dateKey, dayOf, weekNumber, seasonOf, stamp } from '../game.js'
import { mountRace, lineChart, sparkline } from '../ui/charts.js'
import { shareCard, sendPicture } from '../ui/share.js'
import { mountCity, hqStill, seedOf } from '../world/city.js'
import { mountSky, picto } from '../sprites.js'
import { resolved } from '../themes.js'
import { GEAR_STEPS } from '../avatar.js'
import { play, buzz } from '../sound.js'
import { entryRow } from './feed.js'

const entriesOf = (id) => state.store.entries.filter((e) => e.player_id === id)

// one headquarters painted on a night strip, used by several sheets
export function paintScene(root, rank, t, { seed = 3, lights = 12, avatar = null } = {}) {
  root.innerHTML = '<div class="sky"></div>'
  mountSky(root.querySelector('.sky'), resolved(), seed, { city: true, horizon: 0.9 })
  const c = hqStill(rank, t, { theme: resolved(), seed, lights, avatar, w: 110 })
  c.className = 'scene-hq'; c.style.width = c.width * 2 + 'px'; root.append(c)
}

// ---------- player ----------
export function openPlayer(id) {
  const p = state.store.player(id); if (!p) return
  const g = game(), mine = entriesOf(id), all = totalOf(id), pr = progress(all), pj = projects(state.store.entries, id), self = id === state.cfg.me
  const rec = self ? null : g.record(state.cfg.me, id), titles = g.titles().filter((t) => t.id === id), cups = g.cups().filter((c) => c.winners.includes(id))
  play('tap')
  sheet(`
    <div class="scene" id="scene"></div>
    <div class="ps">
      <div><h2>${esc(p.name)}</h2><p>${titleOf(pr.level)} · ${PLACES[pr.level]}</p></div>
      <div class="big">${euros(all)}</div>
    </div>
    ${pr.max ? '' : `<div class="xp big" role="img" aria-label="${Math.floor(pr.t * 100)} % vers ${titleOf(pr.level + 1)}"><i style="width:${(pr.t * 100).toFixed(1)}%"></i></div><p class="xpl"><span>${euros(pr.left)} avant ${titleOf(pr.level + 1)}</span></p>`}
    ${titles.length || cups.length ? `<div class="badges">${cups.length ? `<span><img src="${picto('coupe', 2)}" alt=""><b>${cups.length}</b> coupe${cups.length > 1 ? 's' : ''}</span>` : ''}${titles.map((t) => `<span><b>${t.label}</b> ${t.money ? euros(t.v) : t.v}</span>`).join('')}</div>` : ''}
    ${rec ? `<h3 class="label">Toi contre ${esc(p.name)}</h3><div class="h2h"><img src="${avatarSrc(me()?.avatar, levelOf(totalOf(state.cfg.me)), 3, { crop: 'head' })}" alt=""><b>${rec.a}</b><span>${rec.d} nul${rec.d > 1 ? 's' : ''}</span><b>${rec.b}</b><img src="${avatarSrc(p.avatar, pr.level, 3, { crop: 'head' })}" alt=""></div>` : ''}
    ${mine.length ? '<h3 class="label">Évolution</h3><div class="curve"></div>' : ''}
    ${pj.length ? `<h3 class="label">Business</h3><ul class="pj">${pj.map((x) => projectRow(x)).join('')}</ul>` : ''}
    ${mine.length ? `<h3 class="label">Derniers montants</h3><ul class="feed">${mine.slice(0, 8).map((e) => entryRow(e, { compact: true })).join('')}</ul>` : '<p class="empty">Rien encaissé pour l’instant.</p>'}`, {
    label: p.name, cls: 'player',
    onMount(el) {
      paintScene(el.querySelector('#scene'), pr.level, pr.t, { seed: seedOf(id), lights: mine.length, avatar: p.avatar })
      const c = el.querySelector('.curve'); if (c) { const h = history([p], mine); lineChart(c, h.days, h.series[0].v) }
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-pj]'); if (b) openProject(id, b.dataset.pj) })
    },
  })
}
export function projectRow(x) {
  return `<li><button data-pj="${esc(x.key)}"><span class="pn"><b>${esc(x.name)}</b><small>${x.n} montant${x.n > 1 ? 's' : ''}${x.margin != null ? ` · marge ${Math.round(x.margin * 100)} %` : ''}</small></span>${sparkline(x.curve.map((c) => c[1]))}<span class="amt ${x.net < 0 ? 'neg' : ''}">${euros(x.net)}</span></button></li>`
}
export function openProject(pid, key) {
  const x = projects(state.store.entries, pid).find((p) => p.key === key); if (!x) return
  play('tap')
  sheet(`<h2 class="sheet-title">${esc(x.name)}</h2>
    <div class="tiles three"><div class="tile"><span>Revenus</span><b>${euros(x.rev)}</b></div><div class="tile"><span>Dépenses</span><b class="${x.exp ? 'neg' : ''}">${euros(-x.exp)}</b></div><div class="tile"><span>Net</span><b class="${x.net < 0 ? 'neg' : 'gold'}">${euros(x.net)}</b></div></div>
    <dl class="facts"><div><dt>Marge</dt><dd>${x.margin == null ? '–' : Math.round(x.margin * 100) + ' %'}</dd></div><div><dt>Lancé le</dt><dd>${shortDay(x.first)}</dd></div>${x.since ? `<div><dt>Rentable depuis</dt><dd>${shortDay(x.since)}</dd></div>` : ''}</dl>
    <div class="curve"></div>
    <ul class="feed">${x.entries.slice().reverse().slice(0, 40).map((e) => entryRow(e, { compact: true })).join('')}</ul>`, {
    label: x.name,
    onMount(el) { const h = history([state.store.player(pid)], x.entries); lineChart(el.querySelector('.curve'), h.days, h.series[0].v) },
  })
}

// ---------- ranks ----------
const LOOKS = [
  { skin: 'metisse', hairColor: 'noir', hair: 'rase', beard: 'aucune', top: 'tee', bottom: 'jogging', shoes: 'nike' },
  { skin: 'blanche', hairColor: 'brun', hair: 'court', beard: 'aucune', top: 'nike', bottom: 'jogging', shoes: 'nike' },
  { skin: 'noire', hairColor: 'noir', hair: 'degrade', beard: 'courte', top: 'nike', bottom: 'jean', shoes: 'jordan' },
  { skin: 'blanche', hairColor: 'blond', hair: 'degrade', beard: 'aucune', top: 'polo', bottom: 'classe', shoes: 'ralph' },
  { skin: 'metisse', hairColor: 'noir', hair: 'boucles', beard: 'bouc', top: 'denimtears', bottom: 'jean', shoes: 'jordan' },
  { skin: 'blanche', hairColor: 'brun', hair: 'milong', beard: 'courte', top: 'manteau', bottom: 'classe', shoes: 'costume' },
  { skin: 'noire', hairColor: 'noir', hair: 'court', beard: 'bouc', top: 'costard', bottom: 'classe', shoes: 'costume' },
]
export function openRanks() {
  const mine = levelOf(totalOf(state.cfg.me))
  play('tap')
  sheet(`<h2 class="sheet-title">Rangs</h2>
    <div class="avenue nodrag"></div>
    <ol class="ranks">${RANKS.map(([v, n], i) => {
      const gear = GEAR_STEPS.filter((s) => s.level === i).map((s) => s.label)
      return `<li><button class="rank ${mine === i ? 'on' : ''} ${mine >= i ? 'got' : ''}" data-r="${i}"><img src="${avatarSrc(LOOKS[i], i, 2)}" alt=""><span><b>${n}</b><small>${PLACES[i]}${gear.length ? ' · ' + gear.join(', ') : ''}</small></span><em>${euros(v)}</em></button></li>`
    }).join('')}</ol>
    <h3 class="label">Règles</h3>
    <ul class="rules"><li>Seuls les business lancés de zéro comptent. Cours particuliers et jobs restent dehors.</li><li>Le montant est le net : revenus moins dépenses.</li><li>Le rang suit le total, le duel repart à zéro chaque lundi.</li></ul>`, {
    label: 'Rangs', cls: 'ranks-sheet',
    onMount(el, close) {
      const c = mountCity(el.querySelector('.avenue'), { theme: resolved(), onTap: (id) => c.focus(id) })
      c.set(RANKS.map(([v, n], i) => ({ id: 'r' + i, name: n, avatar: LOOKS[i], rank: i, t: 0.6, lights: 14, share: (i + 1) / 8, place: i + 1, label: euros(v), me: i === mine })))
      c.focus('r' + mine, true)
      el.querySelector('.ranks').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { play('tap'); el.scrollTo({ top: 0, behavior: 'smooth' }); c.focus('r' + b.dataset.r) } })
      stops.set(el, () => c.destroy())
    },
    onClose() { for (const [el, f] of stops) { f(); stops.delete(el) } },
  })
}
const stops = new Map()

// ---------- race ----------
export function openRace(from = null) {
  if (!state.store.entries.length) return toast('Rien à rejouer pour l’instant')
  let r
  const { el } = screen('race-screen', `<button class="icon-btn x" data-close aria-label="Fermer">${icon('X', 22)}</button><h2>La course</h2><div class="rc"></div><button class="btn wide" id="again">${icon('RefreshCw', 16)}Rejouer</button>`, { onClose: () => r?.stop() })
  r = mountRace(el.querySelector('.rc'), state.store.players, state.store.entries, { from })
  el.querySelector('#again').onclick = () => { play('tap'); r.replay() }
}

// ---------- share picture ----------
export function openShare() {
  const label = { tout: 'Total', mois: monthLabel(dateKey().slice(0, 7)), semaine: 'Semaine ' + weekNumber(dateKey()) }[state.period]
  let blob = null
  play('tap')
  sheet(`<h2 class="sheet-title">Image</h2><div class="shot"><span>Création de l’image</span></div><button class="btn primary wide" id="send" disabled>${icon('Share2')}Partager</button>`, {
    label: 'Image à partager',
    async onMount(el) {
      try {
        const counts = (r) => entriesOf(r.player.id).length
        blob = await shareCard({ league: state.store.league.name, title: label, rows: board(state.period), counts })
        const im = new Image(); im.alt = 'Classement de la ligue'; im.src = URL.createObjectURL(blob); im.onload = () => URL.revokeObjectURL(im.src)
        el.querySelector('.shot').replaceChildren(im); el.querySelector('#send').disabled = false
      } catch { el.querySelector('.shot').textContent = 'Image impossible à créer sur ce téléphone.' }
      el.querySelector('#send').onclick = () => sendPicture(blob, state.store.league.name)
    },
  })
}

// ---------- weekly recap ----------
const seenKey = () => 'moula.recap.' + state.cfg.league
// the last closed week, when it was not watched yet and something happened
export function recapReady() {
  const w = game().weeks().at(-1)
  if (!w || (localStorage.getItem(seenKey()) || '') >= w) return null
  const g = game(); return g.duels(w).some((d) => !d.empty) || state.store.entries.some((e) => { const d = dayOf(e); return d >= w && d < addDays(w, 7) }) ? w : null
}
export function openRecap() {
  const g = game(), w = recapReady() || g.weeks().at(-1); if (!w) return
  const id = state.cfg.me, end = addDays(w, 6), list = state.store.entries.filter((e) => { const d = dayOf(e); return d >= w && d <= end })
  const name = (x) => (x ? esc(state.store.player(x)?.name || '?') : 'Fantôme'), av = (x, o, s = 5) => `<img src="${avatarSrc((x ? state.store.player(x) : me())?.avatar, x ? levelOf(totalOf(x)) : 0, s, o)}" class="${x ? '' : 'ghost'}" alt="">`
  const slides = [], d = g.duelOf(id, w), gain = g.gains(w).get(id)
  if (d && !d.empty) slides.push([`<h2>${d.win === 'a' ? 'Victoire' : d.win === 'b' ? 'Défaite' : 'Égalité'}</h2><div class="rc-vs">${av(d.a, { pose: d.win === 'a' ? 'win' : d.win === 'b' ? 'sad' : 'idle' })}${av(d.b, { flip: true, pose: d.win === 'b' ? 'win' : d.win === 'a' ? 'sad' : 'idle' })}</div><div class="rc-sc"><span>${name(d.a)}<b>${d.sa}</b></span><span>${name(d.b)}<b>${d.sb}</b></span></div>${gain?.t ? `<p class="rc-t"><img src="${picto('coupe', 3)}" alt="">+${gain.t}</p>` : ''}`, () => play(d.win === 'a' ? 'rank' : d.win === 'b' ? 'back' : 'win')])
  else { const o = g.duels(w).filter((x) => !x.empty); if (o.length) slides.push([`<h2>Semaine ${weekNumber(w)}</h2><ul class="rc-l">${o.map((x) => `<li><b>${name(x.a)}</b><span>${x.sa} : ${x.sb}</span><b>${name(x.b)}</b></li>`).join('')}</ul>`]) }
  if (list.length) slides.push(['<h2>La course</h2><div class="rc"></div>', (el) => { const r = mountRace(el.querySelector('.rc'), state.store.players, state.store.entries.filter((e) => dayOf(e) <= end), { from: addDays(w, -1), ms: 4200 }); return () => r.stop() }, 6200])
  const top = list.filter((e) => e.amount > 0).sort((a, b) => b.amount - a.amount)[0]
  if (top) slides.push([`<h2>Plus gros montant</h2><div class="rc-one">${av(top.player_id, { pose: 'flex' }, 6)}</div><div class="rc-big">${euros(top.amount, { sign: true })}</div><p>${name(top.player_id)} · ${esc(top.business)}</p>`, () => play('coins', 9)])
  const pj = state.store.players.flatMap((p) => projects(list, p.id).map((x) => ({ ...x, p }))).sort((a, b) => b.net - a.net)[0]
  const month = seasonOf(w), cup = g.cups().find((c) => c.month === month), last = seasonOf(addDays(w, 7)) !== month
  if (last && cup) slides.push([`<h2>Coupe ${esc(monthLabel(month))}</h2><div class="rc-cup"><img src="${picto('coupe', 12)}" alt=""></div><div class="rc-big">${cup.winners.map(name).join(', ')}</div><p>${cup.t} trophée${cup.t > 1 ? 's' : ''}</p>`, () => play('rank')])
  else if (pj && pj.net > 0) slides.push([`<h2>Business de la semaine</h2><div class="rc-big">${esc(pj.name)}</div><p>${esc(pj.p.name)} · ${euros(pj.net, { sign: true })}</p><div class="rc-one">${av(pj.p.id, { pose: 'phone' }, 6)}</div>`])
  const n = g.duelOf(id)
  if (n) slides.push([`<h2>Cette semaine</h2><div class="rc-vs">${av(n.a, { pose: 'walk1' })}${av(n.b, { flip: true, pose: 'walk1' })}</div><div class="rc-sc"><span>${name(n.a)}</span><span>${name(n.b)}</span></div>`])
  localStorage.setItem(seenKey(), w)
  if (!slides.length) return
  let i = -1, off = null, t = 0, left = 0, at = 0, held = false
  const { el, close } = screen('recap', `<div class="rp-bars">${slides.map(() => '<i><u></u></i>').join('')}</div><button class="icon-btn x" data-close aria-label="Fermer">${icon('X', 22)}</button><div class="rp-body" aria-live="polite"></div><button class="rp-nav l" aria-label="Précédent"></button><button class="rp-nav r" aria-label="Suivant"></button>`, { onClose: () => { clearTimeout(t); off?.(); dispatchEvent(new Event('moula:refresh')) } })
  const body = el.querySelector('.rp-body'), bars = [...el.querySelectorAll('.rp-bars u')]
  const wait = (ms) => { clearTimeout(t); left = ms; at = performance.now(); if (!still()) t = setTimeout(() => go(i + 1), ms) }
  const go = (n) => {
    if (n >= slides.length) return close()
    if (n < 0) n = 0
    off?.(); off = null; i = n
    const [html, run, ms = 5200] = slides[i]
    body.innerHTML = `<div class="rp-s">${html}</div>`; off = run?.(body) || null; if (typeof off !== 'function') off = null
    bars.forEach((b, k) => { b.getAnimations().forEach((a) => a.cancel()); b.style.width = k < i ? '100%' : '0'; if (k === i && !still()) b.animate([{ width: '0' }, { width: '100%' }], { duration: ms, fill: 'forwards' }) })
    wait(ms)
  }
  // hold to pause
  el.addEventListener('pointerdown', () => { if (held) return; held = performance.now(); clearTimeout(t); left -= performance.now() - at; bars[i]?.getAnimations().forEach((a) => a.pause()) })
  const up = () => { if (!held) return; const long = performance.now() - held > 260; held = false; el.dataset.long = long ? 1 : ''; if (el.isConnected) { bars[i]?.getAnimations().forEach((a) => a.play()); wait(Math.max(200, left)) } }
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  el.querySelector('.rp-nav.l').onclick = () => { if (!el.dataset.long) go(i - 1) }
  el.querySelector('.rp-nav.r').onclick = () => { if (!el.dataset.long) go(i + 1) }
  el.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1) })
  go(0)
}

// ---------- rank up: the old place leaves, the new one rises ----------
export function rankUp(level, before, pid = state.cfg.me, after) {
  const p = state.store.player(pid); if (!p) return
  const gear = GEAR_STEPS.filter((s) => s.level > before && s.level <= level), seed = seedOf(pid), n = entriesOf(pid).length
  let c, timers = []
  const { el, close } = screen('rankup', `<div class="ru-city"></div><div class="ru-flash"></div><div class="ru-in"><div class="ru-k">Nouveau rang</div><div class="ru-n">${titleOf(level)}</div><div class="ru-p">${PLACES[level]}</div>${gear.length ? `<div class="ru-g">${gear.map((s) => s.label).join(', ')} en plus sur ton perso</div>` : ''}</div>`, { onClose: () => { timers.forEach(clearTimeout); c?.destroy(); after?.() } })
  c = mountCity(el.querySelector('.ru-city'), { theme: resolved(), zoom: innerHeight >= 780 ? 3 : 2 })
  const one = (rank, t) => c.set([{ id: pid, name: p.name, avatar: p.avatar, rank, t, lights: n, share: 1, place: 1, label: '', me: true }])
  one(before, 1)
  const reveal = () => { el.classList.add('on'); play('rank'); buzz([20, 60, 20, 60, 60]); c.rain(pid, 5000) }
  if (still()) { one(level, progress(totalOf(pid)).t); reveal() } else {
    play('rumble'); el.classList.add('shake')
    timers.push(setTimeout(() => { el.classList.remove('shake'); el.classList.add('flash'); one(level, progress(totalOf(pid)).t); c.rise(pid) }, 1100), setTimeout(reveal, 2350))
  }
  el.addEventListener('click', () => { if (el.classList.contains('on')) close(); else { timers.forEach(clearTimeout); el.classList.remove('shake'); one(level, progress(totalOf(pid)).t); reveal() } })
}
