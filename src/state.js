// Shared state and the numbers derived from the store, recomputed once per change.
import { loadConfig, totals } from './store.js'
import { makeGame, events, dateKey } from './game.js'

export const state = { cfg: loadConfig(), store: null, tab: 'ville', period: 'tout' }
export const me = () => state.store?.player(state.cfg?.me)
let memo = null
function get() {
  const s = state.store, k = s.version + dateKey() + new Date().getHours()
  if (!memo || memo.s !== s || memo.k !== k) memo = { s, k }
  return memo
}
const once = (name, fn) => () => { const m = get(); return name in m ? m[name] : (m[name] = fn()) }
export const game = once('game', () => makeGame({ players: state.store.players, entries: state.store.entries }))
export const story = once('story', () => events(state.store.players, state.store.entries))
export const board = (period) => { const m = get(), k = 'b' + period; return k in m ? m[k] : (m[k] = totals(state.store, period)) }
export const totalOf = (id) => board('tout').find((r) => r.player.id === id)?.all || 0
