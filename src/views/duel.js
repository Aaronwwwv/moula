// The daily tab: this week's duel, the work of the day, the flame, the season.
import { state, me, game } from '../state.js'
import { $, esc, icon, avatarSrc, shortDay, monthLabel, sheet, toast, countUp } from '../ui/kit.js'
import { addDays, closesAt, moneyPoints, stamp, tafOf, weekNumber, weekday, TAF_MAX, TAF_POINTS, seasonOf, dateKey } from '../game.js'
import { euros, levelOf, progress } from '../levels.js'
import { totalOf } from '../state.js'
import { picto } from '../sprites.js'
import { hqStill, seedOf } from '../world/city.js'
import { resolved } from '../themes.js'
import { play, buzz } from '../sound.js'
import { openPlayer, openRecap, recapReady } from './overlays.js'

function left(week) {
  // both sides are Paris wall times, so the difference holds
  const ms = Date.parse(closesAt(week) + ':00Z') - Date.parse(stamp() + ':00Z'), h = Math.max(0, Math.floor(ms / 36e5))
  return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h` : `${Math.max(0, Math.ceil(ms / 6e4))} min`
}
const name = (id) => esc(state.store.player(id)?.name || '?')
const pts = (n) => `${n}<small> pts</small>`

function side(id, who, d) {
  const p = id && state.store.player(id)
  const t = id ? progress(totalOf(id)) : null, win = d && !d.empty && (who === 'a' ? d.win === 'a' : d.win === 'b')
  const img = p ? `<img class="vs-av" src="${avatarSrc(p.avatar, t.level, 4, { ...(who === 'b' ? { flip: true } : {}), ...(win ? { pose: 'flex' } : {}) })}" alt="">` : `<img class="vs-av ghost" src="${avatarSrc(me()?.avatar, 0, 4, { flip: true })}" alt="">`
  return `<div class="vs-side ${who}"><canvas class="vs-hq" data-hq="${id ? esc(id) : ''}"></canvas>${img}</div>`
}
function paintHQ(root) {
  for (const c of root.querySelectorAll('[data-hq]')) {
    const id = c.dataset.hq; if (!id) continue
    const t = progress(totalOf(id)), src = hqStill(t.level, t.t, { theme: resolved(), seed: seedOf(id), lights: state.store.entries.filter((e) => e.player_id === id).length })
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); c.style.width = src.width * 2 + 'px'
  }
}

function duelCard(d, g) {
  if (!d) {
    const next = addDays(g.thisWeek, 7)
    return `<section class="vs wait"><div class="vs-in"><h2>Premier duel lundi</h2><p>Il démarre le ${shortDay(next)} et dure une semaine.</p></div></section>`
  }
  const tot = Math.max(1, d.sa + d.sb), k = d.empty ? 50 : Math.max(8, Math.min(92, (d.sa / tot) * 100))
  const other = d.b ? name(d.b) : 'Fantôme'
  return `<section class="vs" id="vs">
    ${side(d.a, 'a', d)}${side(d.b, 'b', d)}
    <div class="vs-top"><span>Semaine ${weekNumber(d.week)}</span><span>${left(d.week)}</span></div>
    <div class="vs-mid" aria-hidden="true">VS</div>
    <div class="vs-foot">
      <div class="vs-n"><b>${name(d.a)}</b><b>${other}</b></div>
      <div class="vs-s"><span class="${d.win === 'a' ? 'up' : ''}">${pts(d.sa)}</span><span class="${d.win === 'b' ? 'up' : ''}">${pts(d.sb)}</span></div>
      <div class="vs-bar"><i style="width:${k.toFixed(1)}%"></i></div>
    </div>
    <button class="cover" id="vsmore" aria-label="Détail du duel"></button>
  </section>`
}

function tafCard(g) {
  const s = state.store, my = me(), t = g.today, mine = tafOf(my)[t], others = s.players.filter((p) => p.id !== my.id)
  const done = others.filter((p) => tafOf(p)[t] != null)
  return `<section class="card taf">
    <h2 class="label"><span>Taf du jour</span><span>+${TAF_POINTS} pts</span></h2>
    ${mine != null ? `<button class="taf-me" id="tafedit"><span>${esc(mine) || 'Fait'}</span>${icon('Pencil', 15)}</button>`
      : `<form class="taf-form" id="tafform"><input class="input" id="tafin" maxlength="80" placeholder="Ce que tu as fait aujourd’hui" autocomplete="off" enterkeyhint="send" aria-label="Ce que tu as fait aujourd’hui"><button class="btn primary" aria-label="Publier">${icon('Check', 20)}</button></form>`}
    ${others.length ? `<ul class="taf-list">${others.map((p) => {
      const v = tafOf(p)[t], open = mine != null
      return `<li class="${v == null ? 'no' : ''}"><img src="${avatarSrc(p.avatar, levelOf(totalOf(p.id)), 2, { crop: 'head' })}" alt=""><b>${esc(p.name)}</b><span>${v == null ? 'rien pour l’instant' : open ? esc(v) || 'Fait' : `<i class="seal">${icon('Lock', 13)}publie le tien pour lire</i>`}</span></li>`
    }).join('')}</ul>` : ''}
  </section>`
}

function flameCard(g) {
  const f = g.flame(), last = f.days.slice(-7), pad = 7 - last.length
  const L = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
  return `<section class="card flame">
    <div class="fl-n"><img src="${picto('feu', 5, !f.n)}" alt=""><div><b>${f.n}</b><span>${f.n > 1 ? 'jours' : 'jour'}</span></div></div>
    <div class="fl-r"><div class="fl-days">${Array.from({ length: pad }, () => '<i></i>').join('')}${last.map((d) => `<i class="${d.st}"><img src="${picto(d.st === 'joker' ? 'gel' : 'feu', 2, !['ok', 'joker'].includes(d.st))}" alt=""><u>${L[weekday(d.d)]}</u></i>`).join('')}</div>
    <p>${f.missing ? `Manque ${f.missing} taf${f.missing > 1 ? 's' : ''} aujourd’hui` : 'Validée pour aujourd’hui'} · ${f.jokers} joker${f.jokers > 1 ? 's' : ''} · record ${f.best}</p></div>
  </section>`
}

function seasonCard(g) {
  const m = g.seasonNow(), s = g.season(m), cups = g.cups()
  return `<section class="card">
    <h2 class="label"><span>Saison ${esc(monthLabel(m))}</span></h2>
    <table class="season"><thead><tr><th></th><th>V</th><th>N</th><th>D</th><th aria-label="Trophées"><img src="${picto('coupe', 1)}" alt=""></th></tr></thead><tbody>
    ${s.rows.map((r) => `<tr class="${r.player.id === state.cfg.me ? 'me' : ''}" data-pid="${esc(r.player.id)}"><td><img src="${avatarSrc(r.player.avatar, levelOf(totalOf(r.player.id)), 2, { crop: 'head' })}" alt=""><b>${esc(r.player.name)}</b></td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="t">${r.t}</td></tr>`).join('')}</tbody></table>
    ${cups.length ? `<h3 class="label">Coupes</h3><ul class="cups">${cups.slice().reverse().map((c) => `<li><img src="${picto('coupe', 3)}" alt=""><b>${c.winners.map(name).join(', ')}</b><small>${esc(monthLabel(c.month))}</small></li>`).join('')}</ul>` : ''}
  </section>`
}

export function viewDuel(v) {
  // keep what is being typed when a friend moves
  const typing = $('#tafin', v)?.value, focus = document.activeElement?.id === 'tafin'
  const g = game(), id = state.cfg.me, d = g.duelOf(id), others = g.duels(g.thisWeek).filter((x) => x.a !== id && x.b !== id)
  const past = g.weeks().slice(-5).reverse().map((w) => g.duelOf(id, w)).filter(Boolean)
  v.innerHTML = `${duelCard(d, g)}
    ${recapReady() ? `<button class="btn primary wide recap-btn" id="recap">${icon('Play', 17)}Récap semaine ${weekNumber(recapReady())}</button>` : ''}
    ${tafCard(g)}${flameCard(g)}
    ${others.length ? `<section class="card"><h2 class="label">Autres duels</h2><ul class="mini">${others.map((x) => mini(x)).join('')}</ul></section>` : ''}
    ${state.store.players.length > 1 ? seasonCard(g) : ''}
    ${past.length ? `<section class="card"><h2 class="label">Tes derniers duels</h2><ul class="mini">${past.map((x) => mini(x, true)).join('')}</ul></section>` : ''}`
  paintHQ(v)
  if (typing) { const i = $('#tafin', v); if (i) { i.value = typing; if (focus) i.focus() } }
  const save = (t) => {
    const first = tafOf(me())[g.today] == null
    state.store.setX(id, 'taf', g.today, t.slice(0, 80)); if (first) { play('win'); buzz([12, 50, 20]); toast(`Taf publié <b class="gold">+${TAF_POINTS} pts</b>`) } else play('tap')
  }
  $('#tafform', v)?.addEventListener('submit', (e) => { e.preventDefault(); const t = $('#tafin', v).value.trim(); if (!t) { $('#tafin', v).focus(); return } $('#tafin', v).value = ''; save(t) })
  v.onclick = (e) => {
    if (e.target.closest('#tafedit')) return sheet(`<h2 class="sheet-title">Taf du jour</h2><input class="input" id="t" maxlength="80" value="${esc(tafOf(me())[g.today])}" aria-label="Taf du jour"><button class="btn primary wide" id="ok">Enregistrer</button>`, { label: 'Taf du jour', onMount(el, close) { el.querySelector('#ok').onclick = () => { const t = el.querySelector('#t').value.trim(); if (t) { save(t); close() } } } })
    if (e.target.closest('#vsmore')) return duelSheet(d)
    if (e.target.closest('#recap')) return openRecap()
    const r = e.target.closest('[data-pid]'); if (r) openPlayer(r.dataset.pid)
  }
}
function mini(x, mine) {
  const h = (id) => (id ? `<img src="${avatarSrc(state.store.player(id)?.avatar, levelOf(totalOf(id)), 2, { crop: 'head' })}" alt="">` : `<img class="ghost" src="${avatarSrc(state.store.player(x.a)?.avatar, 0, 2, { crop: 'head' })}" alt="">`)
  return `<li>${mine ? `<em class="${x.empty || !x.win ? '' : x.win === 'a' ? 'w' : 'l'}">${x.empty ? '–' : !x.win ? 'N' : x.win === 'a' ? 'V' : 'D'}</em>` : ''}${h(x.a)}<b>${name(x.a)}</b><span>${x.sa}<i>:</i>${x.sb}</span><b class="r">${x.b ? name(x.b) : 'Fantôme'}</b>${h(x.b)}</li>`
}
function duelSheet(d) {
  const g = game(), rec = d.b ? g.record(d.a, d.b) : null
  const line = (l, a, b) => `<tr><td>${a}</td><th>${l}</th><td>${b}</td></tr>`
  sheet(`<h2 class="sheet-title">Semaine ${weekNumber(d.week)}</h2>
    <table class="vsd"><thead><tr><td>${name(d.a)}</td><th></th><td>${d.b ? name(d.b) : 'Fantôme'}</td></tr></thead><tbody>
    ${line('Net', euros(d.na), d.b ? euros(d.nb) : '–')}${line('Points argent', moneyPoints(d.na), d.b ? moneyPoints(d.nb) : '–')}${line('Jours de taf', Math.min(TAF_MAX, d.ta) + '/' + TAF_MAX, d.b ? Math.min(TAF_MAX, d.tb) + '/' + TAF_MAX : '–')}${line('Total', `<b>${d.sa}</b>`, `<b>${d.sb}</b>`)}</tbody></table>
    ${rec && rec.list.length ? `<h3 class="label">Face-à-face</h3><div class="h2h"><b>${rec.a}</b><span>${rec.d} nul${rec.d > 1 ? 's' : ''}</span><b>${rec.b}</b></div>` : ''}
    <h3 class="label">Points</h3>
    <table class="rate"><tr><th>20 €</th><th>100 €</th><th>500 €</th><th>1 000 €</th><th>5 000 €</th></tr><tr>${[20, 100, 500, 1000, 5000].map((x) => `<td>${moneyPoints(x)}</td>`).join('')}</tr></table>
    <ul class="rules"><li>Un taf publié vaut ${TAF_POINTS} points, ${TAF_MAX} par semaine au maximum.</li><li>Une semaine négative compte 0 point d’argent.</li><li>Victoire 3 trophées, nul 1. Un trophée de plus si tu bats ta moyenne des 4 dernières semaines.</li><li>Clôture lundi à 12 h, heure de Paris.</li>${d.b ? '' : '<li>Le fantôme, c’est ta propre moyenne, 100 points au minimum.</li>'}</ul>`, { label: 'Détail du duel' })
}
