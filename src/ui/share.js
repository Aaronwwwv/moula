// The picture to send in the group chat: the street and the ranking, 1080 wide.
import { SKIES, mountSky } from '../sprites.js'
import { hq, HQ_W, HQ_H } from '../world/hq.js'
import { seedOf, pile } from '../world/city.js'
import { renderAvatar } from '../avatar.js'
import { euros, levelOf, progress, titleOf } from '../levels.js'
import { resolved } from '../themes.js'
import { toast, fail } from './kit.js'

export async function shareCard({ league, title, rows, value = (r) => euros(r.total), counts }) {
  const W = 1080, S = 4, theme = resolved(), sk = SKIES[theme]
  const st = getComputedStyle(document.documentElement), v = (n) => st.getPropertyValue(n).trim()
  await Promise.all(['800 60px Syne', '700 40px Syne', '400 60px Silkscreen', '500 30px "JetBrains Mono"', '600 34px "DM Sans"'].map((f) => document.fonts.load(f)))
  const top = rows.slice(0, 5), lot = W / top.length, z = Math.min(S, Math.max(2, Math.floor(lot / 66)))
  const tall = Math.max(...top.map((r) => { const p = progress(r.all); return hq(p.level, p.t, { theme, seed: seedOf(r.player.id), lights: 12 }).top }))
  const sceneH = Math.max(700, Math.min(1080, tall * z + 300)), H = sceneH + 64 + top.length * 104
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false
  // sky, painted by the same code as the app
  const box = document.createElement('div'); box.style.cssText = `position:fixed;left:-9999px;top:0;width:${(W / S) * 3}px;height:${(sceneH / S) * 3}px`
  document.body.append(box); mountSky(box, theme, 7, { city: false, horizon: 0.93 })
  const [bg, sun] = box.querySelectorAll('canvas'); x.drawImage(bg, 0, 0, W, sceneH); x.globalAlpha = sk.sun.alpha; x.filter = `blur(${sk.sun.blur * 3}px)`; x.drawImage(sun, 0, 0, W, sceneH); x.filter = 'none'; x.globalAlpha = 1; box.remove()
  const ground = sceneH - 64, order = top.slice().reverse()
  const max = Math.max(1, ...top.map((r) => r.total))
  order.forEach((r, i) => {
    const pr = progress(r.all), b = hq(pr.level, pr.t, { theme, seed: seedOf(r.player.id), lights: counts?.(r) ?? 12 }), cx = Math.round(lot * (i + 0.5))
    x.drawImage(b.img, cx - (HQ_W * z) / 2, ground - HQ_H * z, HQ_W * z, HQ_H * z)
  })
  x.fillStyle = sk.ground; x.fillRect(0, ground, W, H - ground); x.fillStyle = sk.groundLine; x.fillRect(0, ground, W, S)
  order.forEach((r, i) => {
    const cx = Math.round(lot * (i + 0.5)), a = renderAvatar(r.player.avatar, levelOf(r.all), z + (order.length < 4 ? 1 : 0), i === order.length - 1 && r.total > 0 ? { pose: 'win' } : {})
    x.drawImage(a, cx - a.width - 2 * z, ground + 30 - a.height)
    if (r.total > 0) pile(x, cx + 6 * z, ground + 30, Math.max(2, Math.round((r.total / max) * 24)), z)
  })
  // title over the sky
  x.fillStyle = 'rgba(0,0,0,.35)'; x.textBaseline = 'alphabetic'
  x.font = '400 56px Silkscreen'; x.fillText('MOULA', 60, 108); x.fillStyle = v('--accent-hi'); x.fillText('MOULA', 60, 102)
  x.textAlign = 'right'; x.font = '600 34px "DM Sans"'; x.fillStyle = theme === 'jour' ? '#0c1826' : '#fff'; x.fillText(league, W - 60, 82); x.font = '500 27px "JetBrains Mono"'; x.fillText(title, W - 60, 120); x.textAlign = 'left'
  // ranking
  const y0 = sceneH + 20, rh = 104
  top.forEach((r, i) => {
    const y = y0 + i * rh + rh / 2
    x.fillStyle = i ? v('--muted') : v('--accent-hi'); x.font = '400 44px Silkscreen'; x.fillText(String(i + 1), 64, y + 16)
    x.fillStyle = v('--ink'); x.font = '800 44px Syne'; x.fillText(r.player.name, 140, y + 16)
    const nw = x.measureText(r.player.name).width; x.font = '500 25px "JetBrains Mono"'; x.fillStyle = v('--muted'); x.fillText(titleOf(levelOf(r.all)), 160 + nw, y + 14)
    x.textAlign = 'right'; x.font = '800 46px Syne'; x.fillStyle = i ? v('--ink') : v('--accent-hi'); x.fillText(value(r), W - 60, y + 16); x.textAlign = 'left'
  })
  return new Promise((ok) => c.toBlob(ok, 'image/png'))
}
export async function sendPicture(blob, text) {
  if (!blob) return fail('Image impossible à créer')
  const file = new File([blob], 'moula.png', { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return } catch (e) { if (e.name === 'AbortError') return } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'moula.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Image enregistrée')
}
