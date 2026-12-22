// Navigation between tabs, set by main.js; views import it without a cycle.
let fn = () => {}
export const setGo = (f) => { fn = f }
export const go = (tab, anchor) => fn(tab, anchor)
