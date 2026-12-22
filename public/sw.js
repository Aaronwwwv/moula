// Moula service worker: offline shell and push notifications.
// Data requests (other origins) are never touched.
const CACHE = 'moula-v6'
const PUSH_CACHE = 'moula-push' // small config written by src/push.js
const PUSH_CFG = './__push.json'
const SHELL = new URL('./', self.location).href
const NAV_TIMEOUT = 4000
const MAX_ASSETS = 90

const isAsset = (url) => /\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(url.pathname)
const isIcon = (url) => url.pathname.startsWith(new URL('./icons/', SHELL).pathname)
const storable = (res) => res.ok && res.status === 200 && res.type === 'basic' && !res.redirected
const find = (cache, req) => cache.match(req, { ignoreVary: true })

// ---------- install and update ----------
self.addEventListener('install', (e) => {
  self.skipWaiting()
  // A failed precache must not block an update.
  e.waitUntil(precache().catch(() => {}))
})

async function precache() {
  const res = await fetch(SHELL, { cache: 'no-cache', signal: AbortSignal.timeout(15000) })
  if (storable(res)) await storeShell(res)
}

// The page is stored only after the files it needs, so the offline copy always works.
async function storeShell(res) {
  const cache = await caches.open(CACHE)
  const html = await res.clone().text()
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => new URL(m[1], SHELL))
    .filter((u) => u.origin === self.location.origin && isAsset(u))
    .map((u) => u.href)
  await Promise.all(files.map(async (f) => {
    if (await find(cache, f)) return
    const r = await fetch(f)
    if (!storable(r)) throw new Error('Missing ' + f)
    await cache.put(f, r)
  }))
  await cache.put(SHELL, res)
  await prune(cache, new Set(files))
}

// Old builds pile up. Drop the oldest files beyond a cap, never those of the
// current page. Tabs still open on the previous build keep working.
async function prune(cache, keep) {
  const assets = (await cache.keys()).filter((r) => isAsset(new URL(r.url)))
  const extra = assets.length - MAX_ASSETS
  if (extra > 0) await Promise.all(assets.filter((r) => !keep.has(r.url)).slice(0, extra).map((r) => cache.delete(r)))
}

self.addEventListener('activate', (e) => {
  e.waitUntil(migrate().catch(() => {}).then(() => self.clients.claim()))
})

// Keep hashed files of the previous version (fonts, chunks of open tabs), then
// delete its cache. Only our caches: other sites may share this origin.
async function migrate() {
  const cache = await caches.open(CACHE)
  const old = (await caches.keys()).filter((k) => /^moula-v\d+$/.test(k) && k !== CACHE)
  for (const name of old) {
    try {
      const from = await caches.open(name)
      for (const req of await from.keys()) {
        if (!isAsset(new URL(req.url)) || await find(cache, req)) continue
        const res = await from.match(req)
        if (res && storable(res)) await cache.put(req, res)
      }
    } catch { /* the network will provide */ }
    await caches.delete(name)
  }
}

// ---------- requests ----------
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || !url.href.startsWith(SHELL) || req.headers.has('range')) return
  if (isAsset(url) || isIcon(url)) e.respondWith(cacheFirst(req))
  else e.respondWith(networkFirst(e, url))
})

async function cacheFirst(req) {
  const cache = await caches.open(CACHE)
  const hit = await find(cache, req)
  if (hit) return hit
  const res = await fetch(req)
  if (storable(res)) await cache.put(req, res.clone()).catch(() => {})
  return res
}

async function networkFirst(e, url) {
  const nav = e.request.mode === 'navigate'
  const isShell = nav && (url.pathname === new URL(SHELL).pathname || url.pathname === new URL('index.html', SHELL).pathname)
  // no-cache: GitHub Pages lets browsers keep pages 10 min, updates must arrive at once
  const net = fetch(e.request, { cache: 'no-cache' })
  e.waitUntil(net.then(async (res) => {
    if (!storable(res)) return
    const copy = res.clone()
    if (isShell) await storeShell(copy)
    else await (await caches.open(CACHE)).put(e.request, copy)
  }).catch(() => {}))

  const cached = async () => {
    const cache = await caches.open(CACHE)
    return (!isShell && await find(cache, e.request)) || (nav && await find(cache, SHELL)) || null
  }
  let timer
  const slow = new Promise((ok) => { timer = setTimeout(ok, NAV_TIMEOUT, null) })
  try {
    const res = await Promise.race([net, slow])
    if (res && (res.ok || res.type === 'opaqueredirect')) return res
    return (await cached()) || (res || await net)
  } catch (err) {
    const hit = await cached()
    if (hit) return hit
    throw err
  } finally { clearTimeout(timer) }
}

// ---------- push ----------
self.addEventListener('push', (e) => { e.waitUntil(showPush(e)) })

// Always show something: browsers cancel subscriptions that stay silent.
async function showPush(e) {
  let msg = {}
  try { msg = e.data?.json() || {} } catch { /* not JSON */ }
  const n = msg.notification || e.notification || msg
  const icon = new URL('./icons/icon-192.png', SHELL).href
  const badge = Number(msg.app_badge ?? n.app_badge ?? NaN)
  if (Number.isInteger(badge) && self.navigator.setAppBadge) self.navigator.setAppBadge(badge).catch(() => {})
  await self.registration.showNotification(String(n.title || 'Moula'), {
    body: String(n.body || ''), icon, badge: icon, lang: 'fr', data: { url: n.navigate || SHELL },
  })
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(openApp(e.notification.data?.url))
})

async function openApp(target) {
  let url = SHELL
  try { const u = new URL(target || './', SHELL); if (u.href.startsWith(SHELL)) url = u.href } catch { /* keep home */ }
  const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(SHELL))
  const client = open.find((c) => c.focused) || open.find((c) => c.visibilityState === 'visible') || open[0]
  if (client) {
    try {
      await client.focus()
      client.postMessage({ type: 'push-open', url })
      return
    } catch { /* open a new window instead */ }
  }
  await self.clients.openWindow(url)
}

// The browser replaced the subscription: save the new one (best effort).
self.addEventListener('pushsubscriptionchange', (e) => { e.waitUntil(renew(e).catch(() => {})) })

async function renew(e) {
  const saved = await (await caches.open(PUSH_CACHE)).match(PUSH_CFG)
  if (!saved) return
  const cfg = await saved.json()
  const raw = atob(cfg.pub.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - cfg.pub.length % 4) % 4))
  const sub = e.newSubscription || await self.registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)),
  })
  const { p256dh, auth } = sub.toJSON().keys
  const headers = { apikey: cfg.key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }
  if (cfg.key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + cfg.key // legacy anon keys are JWTs
  const table = cfg.url.replace(/\/+$/, '') + '/rest/v1/push_subs'
  const res = await fetch(table + '?on_conflict=endpoint', {
    method: 'POST', headers,
    body: JSON.stringify({ endpoint: sub.endpoint, league_code: cfg.code, player_id: cfg.playerId, p256dh, auth }),
  })
  const old = e.oldSubscription?.endpoint
  if (res.ok && old && old !== sub.endpoint) {
    await fetch(table + '?endpoint=eq.' + encodeURIComponent(old), { method: 'DELETE', headers })
  }
}
