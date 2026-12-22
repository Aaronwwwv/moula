// Web push without a server. The phone that adds an entry encrypts and signs
// the message (RFC 8291 + RFC 8292, WebCrypto only), then the Postgres function
// push_relay forwards the bytes, because push services do not allow CORS.
// No DOM here: every function takes a supabase client.

const te = new TextEncoder()
const RECORD_SIZE = 4096
const MAX_PLAIN = RECORD_SIZE - 86 - 16 - 1 // header, GCM tag, padding delimiter
const MAX_SUBS = 50
const PARALLEL = 4
const JWT_LIFE = 12 * 3600 // seconds, push services accept 24 h at most
const P256 = { name: 'ECDSA', namedCurve: 'P-256' }
const ECDH = { name: 'ECDH', namedCurve: 'P-256' }

// Shared with public/sw.js, which cannot read localStorage.
const CFG_CACHE = 'moula-push'
const CFG_URL = './__push.json'

// ---------- bytes ----------
export function b64url(buf) { return b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
function b64(buf) {
  let s = ''
  for (const v of new Uint8Array(buf)) s += String.fromCharCode(v)
  return btoa(s)
}
export function unb64url(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  while (s.length % 4) s += '='
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

// ---------- crypto ----------
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

// Returns the full aes128gcm body. `fixed` ({ salt, keys }) is for test vectors only.
export async function encrypt(plain, p256dh, auth, fixed) {
  const data = typeof plain === 'string' ? te.encode(plain) : plain
  if (data.length > MAX_PLAIN) throw new Error('Push message too long')
  const uaPub = unb64url(p256dh)
  const salt = fixed?.salt || crypto.getRandomValues(new Uint8Array(16))
  const pair = fixed?.keys || await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPub, ECDH, false, [])
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256))

  const ikm = await hkdf(unb64url(auth), secret, concat(te.encode('WebPush: info\0'), uaPub, asPub), 32)
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12)

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  // 0x02 marks the last (and only) record
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(data, Uint8Array.of(2)))

  const head = new Uint8Array(21)
  head.set(salt)
  new DataView(head.buffer).setUint32(16, RECORD_SIZE)
  head[20] = asPub.length
  return concat(head, asPub, new Uint8Array(sealed))
}

export async function makeVapidKeys() {
  const pair = await crypto.subtle.generateKey(P256, true, ['sign', 'verify'])
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { pub: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)), priv: { kty, crv, x, y, d } }
}

// Authorization header for one push service origin.
export async function vapidHeader(endpoint, keys, sub, now = Date.now()) {
  const part = (o) => b64url(te.encode(JSON.stringify(o)))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + JWT_LIFE, sub }
  const input = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part(claims)
  const key = await crypto.subtle.importKey('jwk', keys.priv, P256, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(input))
  return `vapid t=${input}.${b64url(sig)}, k=${keys.pub}`
}

// ---------- message ----------
const clip = (s, n) => Array.from(String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()).slice(0, n).join('')

// Declarative web push format: recent Safari shows it without a service worker,
// other browsers hand it to the push handler in sw.js.
export function buildPayload({ title, body, url, badge } = {}, base = location.href) {
  const home = new URL('./', base)
  let to = home
  try { to = new URL(url || './', home) } catch { /* keep home */ }
  if (to.origin !== home.origin || to.href.length > 500) to = home
  const msg = { web_push: 8030, notification: { title: clip(title, 100) || 'Moula', body: clip(body, 300), navigate: to.href } }
  if (Number.isInteger(badge) && badge >= 0) {
    // drafts disagree on where the badge goes, so set both places
    msg.app_badge = msg.notification.app_badge = String(badge)
  }
  return JSON.stringify(msg)
}

// ---------- device ----------
export function isSupported() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    && 'PushManager' in globalThis && 'Notification' in globalThis && !!globalThis.crypto?.subtle
}

// iPhone and iPad only allow push once the app is on the home screen.
export function needsInstall() {
  if (typeof navigator === 'undefined') return false
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  return ios && !(navigator.standalone === true || !!globalThis.matchMedia?.('(display-mode: standalone)').matches)
}

async function registration() {
  if (!await navigator.serviceWorker.getRegistration()) return null // dev server: no worker
  return Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(ok, 8000, null))])
}
async function currentSub() {
  const reg = await registration()
  return reg ? reg.pushManager.getSubscription() : null
}
// Some browsers do not expose the key: assume it matches.
function sameKey(sub, pub) {
  const k = sub.options?.applicationServerKey
  return !k || b64url(k) === pub
}

// ---------- database ----------
const NO_DB = ['PGRST205', 'PGRST202', '42P01', '42501']
const isNoDb = (e) => NO_DB.includes(e?.code)

const keyCache = new Map()
const cacheId = (sb, code) => (sb.supabaseUrl || '') + '|' + code

async function readKeys(sb, code) {
  const id = cacheId(sb, code)
  if (keyCache.has(id)) return keyCache.get(id)
  const { data, error } = await sb.from('push_keys').select('pub,priv').eq('league_code', code).maybeSingle()
  if (error) throw error
  if (data) keyCache.set(id, data)
  return data
}
async function ensureKeys(sb, code) {
  const found = await readKeys(sb, code)
  if (found) return found
  // Two phones may do this at once: the first insert wins, both read it back.
  const { error } = await sb.from('push_keys')
    .upsert({ league_code: code, ...await makeVapidKeys() }, { onConflict: 'league_code', ignoreDuplicates: true })
  if (error) throw error
  const keys = await readKeys(sb, code)
  if (!keys) throw new Error('Push keys could not be saved')
  return keys
}

async function saveWorkerConfig(sb, code, playerId, pub) {
  try {
    const c = await caches.open(CFG_CACHE)
    await c.put(CFG_URL, new Response(JSON.stringify({ url: sb.supabaseUrl, key: sb.supabaseKey, code, playerId, pub })))
  } catch { /* only used to renew the subscription in the background */ }
}

// ---------- public API ----------
// 'on' | 'off' | 'denied' | 'unsupported' | 'install' | 'nodb'. Never throws.
// Call it when the settings open: it also warms the key cache for enable().
export async function status(sb, code, playerId) {
  if (needsInstall()) return 'install'
  if (!isSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  let sub = null
  try {
    sub = Notification.permission === 'granted' ? await currentSub() : null
    const keys = await readKeys(sb, code)
    // also probes push_subs when this device has no subscription
    const { data, error } = await sb.from('push_subs').select('league_code,player_id').eq('endpoint', sub?.endpoint || '').maybeSingle()
    if (error) throw error
    return sub && keys && data?.league_code === code && data.player_id === playerId && sameKey(sub, keys.pub) ? 'on' : 'off'
  } catch (e) {
    if (isNoDb(e)) return 'nodb'
    return sub ? 'on' : 'off' // offline: trust the device
  }
}

// Call directly from a tap handler. Returns a status, throws on network trouble.
export async function enable(sb, code, playerId) {
  if (needsInstall()) return 'install'
  if (!isSupported()) return 'unsupported'
  // First await on purpose: Safari only shows the prompt during the tap.
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  try {
    const keys = await ensureKeys(sb, code)
    const reg = await registration()
    if (!reg) return 'unsupported'
    let sub = await reg.pushManager.getSubscription()
    // A subscription is tied to one key: another league means a new one.
    if (sub && !sameKey(sub, keys.pub)) { await dropSub(sb, sub); sub = null }
    const opts = { userVisibleOnly: true, applicationServerKey: unb64url(keys.pub) }
    if (!sub) sub = await reg.pushManager.subscribe(opts)
    const { p256dh, auth } = sub.toJSON().keys
    const { error } = await sb.from('push_subs')
      .upsert({ endpoint: sub.endpoint, league_code: code, player_id: playerId, p256dh, auth }, { onConflict: 'endpoint' })
    if (error) throw error
    await saveWorkerConfig(sb, code, playerId, keys.pub)
    return 'on'
  } catch (e) {
    if (isNoDb(e)) return 'nodb'
    throw e instanceof Error ? e : new Error(e?.message || 'Push failed')
  }
}

async function dropSub(sb, sub) {
  try { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint) } catch { /* removed later on 410 */ }
  await sub.unsubscribe()
}

// Turns push off on this device. One subscription per device, so the league and
// the player do not matter here. Never throws.
export async function disable(sb, _code, _playerId) {
  try {
    if (!isSupported()) return 'unsupported'
    await caches.delete(CFG_CACHE)
    const sub = await currentSub()
    if (sub) await dropSub(sb, sub)
  } catch { /* already off */ }
  return 'off'
}

const jwtCache = new Map()
async function authFor(endpoint, keys) {
  const id = new URL(endpoint).origin + '|' + keys.pub
  const hit = jwtCache.get(id)
  if (hit && hit.until > Date.now()) return hit.value
  // Generic contact: the site itself, never an email.
  const sub = location.protocol === 'https:' ? location.origin : 'https://example.com'
  const value = await vapidHeader(endpoint, keys, sub)
  jwtCache.set(id, { value, until: Date.now() + (JWT_LIFE - 3600) * 1000 })
  return value
}

// Sends to every subscribed device of the league. Never throws.
// exceptPlayer: id to skip. only: one id or a list of ids.
// Returns { sent, failed, reason? }, reason: 'nodb' | 'nokeys' | 'nohttp' | 'error'.
export async function notify(sb, code, { title, body, url, badge, exceptPlayer, only } = {}) {
  const out = { sent: 0, failed: 0 }
  try {
    const targets = only == null ? null : [].concat(only)
    if (targets && !targets.length) return out
    const keys = await readKeys(sb, code)
    if (!keys) return { ...out, reason: 'nokeys' }
    let q = sb.from('push_subs').select('endpoint,p256dh,auth').eq('league_code', code)
    if (targets) q = q.in('player_id', targets)
    if (exceptPlayer) q = q.neq('player_id', exceptPlayer)
    const { data, error } = await q.order('created_at', { ascending: false }).limit(MAX_SUBS)
    if (error) throw error

    const text = buildPayload({ title, body, url, badge })
    const queue = [...data]
    const worker = async () => {
      for (let s; (s = queue.shift());) {
        try {
          const bytes = await encrypt(text, s.p256dh, s.auth)
          const res = await sb.rpc('push_relay', { ep: s.endpoint, authz: await authFor(s.endpoint, keys), body_b64: b64(bytes) })
          if (res.data >= 200 && res.data < 300) { out.sent++; continue }
          out.failed++
          if (res.data === 501) { out.reason = 'nohttp'; queue.length = 0 }
          else if (isNoDb(res.error)) { out.reason = 'nodb'; queue.length = 0 }
        } catch { out.failed++ } // one broken device must not stop the others
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    return out
  } catch (e) {
    return { ...out, reason: isNoDb(e) ? 'nodb' : 'error' }
  }
}
