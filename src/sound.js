// Every sound is synthesised: no file to load. The context opens on the first
// touch, otherwise iPhones keep it silent.
const KEY = 'moula.sound'
let ctx, out, noise
export const soundOn = () => localStorage.getItem(KEY) !== 'off'
export function setSound(on) { localStorage.setItem(KEY, on ? 'on' : 'off') }

function open() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)()
      out = ctx.createGain(); out.gain.value = 0.5
      const c = ctx.createDynamicsCompressor(); out.connect(c).connect(ctx.destination)
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate)
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ctx.state !== 'running') ctx.resume()
  } catch { /* no audio on this device */ }
}
addEventListener('pointerdown', open, { capture: true, passive: true })

function tone(f, at, len, { type = 'square', vol = 0.1, to = f, attack = 0.006 } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02)
}
function hiss(at, len, { vol = 0.1, from = 1200, to = 300, q = 0.8, type = 'bandpass' } = {}) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + len)
}
const semi = (n) => 2 ** (n / 12)
const BANK = {
  tap() { tone(420, 0, 0.045, { type: 'triangle', vol: 0.12, to: 260 }) },
  key(n = 0) { tone(520 * semi(n), 0, 0.05, { type: 'triangle', vol: 0.1 }) },
  back() { tone(300, 0, 0.06, { type: 'triangle', vol: 0.1, to: 190 }) },
  open() { hiss(0, 0.16, { vol: 0.05, from: 500, to: 2200 }) },
  close() { hiss(0, 0.14, { vol: 0.04, from: 2000, to: 400 }) },
  coin(n = 0) { const k = semi(n); tone(988 * k, 0, 0.07, { vol: 0.07 }); tone(1319 * k, 0.06, 0.26, { vol: 0.07 }) },
  // a rain of coins that climbs in pitch
  coins(n = 8) { for (let i = 0; i < Math.min(14, n); i++) { const k = semi([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 24, 26, 28][i]); tone(660 * k, 0.25 + i * 0.065, 0.12, { vol: 0.045 }); hiss(0.25 + i * 0.065, 0.03, { vol: 0.05, from: 6000, to: 4000, type: 'highpass' }) } tone(1319, 0.3 + Math.min(14, n) * 0.065, 0.4, { vol: 0.06 }) },
  spend() { tone(440, 0, 0.12, { vol: 0.07, to: 330 }); tone(294, 0.12, 0.22, { vol: 0.07, to: 196 }) },
  react() { tone(700, 0, 0.06, { type: 'triangle', vol: 0.12, to: 1200 }); tone(1400, 0.06, 0.12, { type: 'triangle', vol: 0.08 }) },
  error() { tone(180, 0, 0.12, { vol: 0.08 }); tone(150, 0.13, 0.18, { vol: 0.08 }) },
  rumble() { hiss(0, 1.4, { vol: 0.35, from: 140, to: 70, type: 'lowpass' }); tone(48, 0, 1.3, { type: 'sine', vol: 0.3, to: 70 }) },
  // fanfare in C: the building stands
  rank() { const seq = [[523, 0], [659, 0.11], [784, 0.22], [1047, 0.33], [784, 0.5], [1047, 0.61]]; for (const [f, t] of seq) { tone(f, t, 0.16, { vol: 0.08 }); tone(f / 2, t, 0.16, { type: 'triangle', vol: 0.12 }) } for (const f of [523, 659, 784, 1047]) tone(f, 0.76, 0.9, { vol: 0.045 }); tone(131, 0.76, 0.9, { type: 'triangle', vol: 0.16 }); hiss(0.76, 0.5, { vol: 0.08, from: 7000, to: 3000, type: 'highpass' }) },
  win() { for (const [f, t] of [[587, 0], [740, 0.1], [880, 0.2], [1175, 0.32]]) tone(f, t, t > 0.3 ? 0.5 : 0.13, { vol: 0.07 }) },
  tick() { tone(1500, 0, 0.025, { vol: 0.03 }) },
}
export function play(name, arg) { if (!soundOn() || document.hidden) return; open(); if (!ctx || ctx.state === 'closed') return; try { BANK[name]?.(arg) } catch { /* ignore */ } }
export function buzz(p = 12) { try { navigator.vibrate?.(p) } catch { /* not supported */ } }
