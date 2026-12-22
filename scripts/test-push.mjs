// Run: node scripts/test-push.mjs
// Offline checks of src/push.js against an independent decryptor (node:crypto),
// the RFC 8291 example, and a fake database. No network, no real league.
import assert from 'node:assert/strict'
import nodeCrypto from 'node:crypto'

globalThis.location = new URL('https://site.example/app/#tab')
const push = await import('../src/push.js')

let count = 0
async function test(name, fn) { await fn(); count++; console.log('ok   ' + name) }
const u8 = (s) => Buffer.from(s, 'base64url')

// ---------- independent receiver ----------
const hmac = (key, data) => nodeCrypto.createHmac('sha256', key).update(data).digest()
const hkdf = (salt, ikm, info, len) => hmac(hmac(salt, ikm), Buffer.concat([info, Buffer.from([1])])).subarray(0, len)
function decrypt(body, uaPriv, uaPub, auth) {
  body = Buffer.from(body)
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), idlen = body[20]
  assert.equal(rs, 4096); assert.equal(idlen, 65)
  const asPub = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen)
  assert.ok(sealed.length <= rs)
  const ecdh = nodeCrypto.createECDH('prime256v1')
  ecdh.setPrivateKey(uaPriv)
  const ikm = hkdf(auth, ecdh.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32)
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)
  const d = nodeCrypto.createDecipheriv('aes-128-gcm', cek, nonce)
  d.setAuthTag(sealed.subarray(-16))
  const plain = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()])
  assert.equal(plain.at(-1), 2)
  return plain.subarray(0, -1).toString('utf8')
}
function device() {
  const e = nodeCrypto.createECDH('prime256v1')
  const pub = e.generateKeys(), auth = nodeCrypto.randomBytes(16)
  // left pad: node drops leading zeros
  const priv = Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32)
  return { priv, pub, auth, p256dh: pub.toString('base64url'), auth64: auth.toString('base64url') }
}
function checkJwt(header, endpoint, pub, sub) {
  const m = header.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/)
  assert.ok(m, 'header shape'); assert.equal(m[4], pub)
  const raw = u8(pub)
  const key = nodeCrypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } })
  assert.equal(u8(m[3]).length, 64)
  assert.ok(nodeCrypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, u8(m[3])), 'signature')
  assert.deepEqual(JSON.parse(u8(m[1])), { typ: 'JWT', alg: 'ES256' })
  const c = JSON.parse(u8(m[2])), now = Date.now() / 1000
  assert.equal(c.aud, new URL(endpoint).origin); assert.equal(c.sub, sub)
  assert.ok(c.exp > now && c.exp < now + 86400)
}

// ---------- crypto ----------
await test('RFC 8291 example, byte for byte', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'
  const uaPub = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
  const auth = 'BTBZMqHH6r4Tts7J_aSIgg'
  const raw = u8(pub), alg = { name: 'ECDH', namedCurve: 'P-256' }
  const jwk = { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }
  const keys = {
    publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, ['deriveBits']),
  }
  const text = 'When I grow up, I want to be a watermelon'
  const body = await push.encrypt(text, uaPub, auth, { salt: new Uint8Array(u8('DGv6ra1nlYgDCS1FRnbzlw')), keys })
  assert.deepEqual(Buffer.from(body), Buffer.concat([u8('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'),
    u8('8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ')]))
  assert.equal(decrypt(body, u8('q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94'), u8(uaPub), u8(auth)), text)
})
await test('random keys: 50 round trips, accents and emoji', async () => {
  for (let i = 0; i < 50; i++) {
    const d = device(), text = `Léa +${i} € 🐉`
    assert.equal(decrypt(await push.encrypt(text, d.p256dh, d.auth64), d.priv, d.pub, d.auth), text)
  }
})
await test('size limit: largest body is 4096 bytes, one more is refused', async () => {
  const d = device(), body = await push.encrypt('x'.repeat(3993), d.p256dh, d.auth64)
  assert.equal(body.length, 4096)
  assert.equal(decrypt(body, d.priv, d.pub, d.auth).length, 3993)
  await assert.rejects(push.encrypt('x'.repeat(3994), d.p256dh, d.auth64))
})
await test('VAPID header: signature, claims, key', async () => {
  const keys = await push.makeVapidKeys()
  assert.equal(u8(keys.pub).length, 65)
  const ep = 'https://web.push.apple.com/abc'
  checkJwt(await push.vapidHeader(ep, keys, 'https://site.example'), ep, keys.pub, 'https://site.example')
})
await test('payload: declarative format, absolute same-origin url, clipped', () => {
  const p = JSON.parse(push.buildPayload({ title: 'A\nB', body: '🐉'.repeat(900), url: '#x', badge: 3 }))
  assert.equal(p.web_push, 8030)
  assert.equal(p.notification.title, 'A B')
  assert.equal(Array.from(p.notification.body).length, 300)
  assert.equal(p.notification.navigate, 'https://site.example/app/#x')
  assert.equal(p.app_badge, '3')
  assert.equal(JSON.parse(push.buildPayload({ title: 'a', url: 'https://evil.example/' })).notification.navigate, 'https://site.example/app/')
  assert.ok(Buffer.byteLength(push.buildPayload({ title: '"'.repeat(999), body: '🐉'.repeat(999), url: '?' + 'x'.repeat(999) })) < 3993)
})

// ---------- fake supabase ----------
function fakeDb({ missing, relay } = {}) {
  const db = { supabaseUrl: 'https://db.example/' + Math.random(), supabaseKey: 'k', push_keys: [], push_subs: [], calls: [] }
  db.from = (table) => {
    let act = 'select', row, opt, one = false, max = Infinity
    const filters = []
    const run = () => {
      if (missing) return { data: null, error: { code: missing, message: 'missing' } }
      const pass = (r) => filters.every((f) => f(r))
      if (act === 'upsert') {
        const i = db[table].findIndex((r) => r[opt.onConflict] === row[opt.onConflict])
        if (i < 0) db[table].push(row)
        else if (!opt.ignoreDuplicates) db[table][i] = row
        return { data: null, error: null }
      }
      if (act === 'delete') { db[table] = db[table].filter((r) => !pass(r)); return { data: null, error: null } }
      const rows = db[table].filter(pass).slice(0, max)
      return { data: one ? rows[0] || null : rows, error: null }
    }
    const q = {
      select: () => q, order: () => q, limit: (n) => { max = n; return q },
      upsert: (r, o) => { act = 'upsert'; row = r; opt = o; return q },
      delete: () => { act = 'delete'; return q },
      eq: (k, v) => { filters.push((r) => r[k] === v); return q },
      neq: (k, v) => { filters.push((r) => r[k] !== v); return q },
      in: (k, v) => { filters.push((r) => v.includes(r[k])); return q },
      maybeSingle: () => { one = true; return q },
      then: (ok, ko) => new Promise((r) => setTimeout(r, 1)).then(run).then(ok, ko),
    }
    return q
  }
  db.rpc = async (name, args) => { db.calls.push({ name, args }); return relay ? relay(args) : { data: 201, error: null } }
  return db
}

await test('notify: right people, each device can read it', async () => {
  const db = fakeDb(), devs = ['p1', 'p2', 'p3'].map((p) => ({ p, ...device() }))
  db.push_keys.push({ league_code: 'AAA', ...await push.makeVapidKeys() })
  devs.forEach((d) => db.push_subs.push({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + d.p, league_code: 'AAA', player_id: d.p, p256dh: d.p256dh, auth: d.auth64 }))
  db.push_subs.push({ ...db.push_subs[0], endpoint: 'https://fcm.googleapis.com/other', league_code: 'BBB' })
  assert.deepEqual(await push.notify(db, 'AAA', { title: 'T', body: 'B', exceptPlayer: 'p1' }), { sent: 2, failed: 0 })
  assert.deepEqual(db.calls.map((c) => c.args.ep.slice(-2)).sort(), ['p2', 'p3'])
  for (const { name, args } of db.calls) {
    assert.equal(name, 'push_relay')
    const d = devs.find((x) => args.ep.endsWith(x.p))
    assert.equal(JSON.parse(decrypt(Buffer.from(args.body_b64, 'base64'), d.priv, d.pub, d.auth)).notification.title, 'T')
    checkJwt(args.authz, args.ep, db.push_keys[0].pub, 'https://site.example')
    assert.match(args.authz, /^vapid t=[A-Za-z0-9_.-]+, ?k=[A-Za-z0-9_-]+$/) // same rule as push_relay
  }
  db.calls.length = 0
  await push.notify(db, 'AAA', { title: 'T', only: 'p1' })
  assert.equal(db.calls.length, 1)
})
await test('notify: never throws, caps at 50, survives a broken device', async () => {
  assert.equal((await push.notify(fakeDb({ missing: 'PGRST205' }), 'AAA', { title: 'T' })).reason, 'nodb')
  assert.equal((await push.notify(null, 'AAA')).reason, 'error')
  const db = fakeDb(), d = device()
  assert.equal((await push.notify(db, 'AAA', { title: 'T' })).reason, 'nokeys')
  db.push_keys.push({ league_code: 'AAA', ...await push.makeVapidKeys() })
  for (let i = 0; i < 80; i++) db.push_subs.push({ endpoint: 'https://fcm.googleapis.com/' + i, league_code: 'AAA', player_id: 'p', p256dh: i ? d.p256dh : 'bad', auth: d.auth64 })
  assert.deepEqual(await push.notify(db, 'AAA', { title: 'T' }), { sent: 49, failed: 1 })
  const no = fakeDb({ relay: () => ({ data: 501, error: null }) })
  no.push_keys = db.push_keys; no.push_subs = db.push_subs
  assert.equal((await push.notify(no, 'AAA', { title: 'T' })).reason, 'nohttp')
  assert.ok(no.calls.length <= 4)
})

// ---------- fake phone ----------
function fakePhone({ permission = 'default', answer = 'granted', ua = 'Android', standalone } = {}) {
  const log = []
  let sub = null, n = 0
  const pushManager = {
    getSubscription: async () => sub,
    subscribe: async (o) => {
      log.push('subscribe')
      const d = device(), endpoint = 'https://fcm.googleapis.com/dev' + ++n
      return (sub = { endpoint, options: { applicationServerKey: o.applicationServerKey.buffer }, toJSON: () => ({ keys: { p256dh: d.p256dh, auth: d.auth64 } }), unsubscribe: async () => { log.push('unsubscribe'); sub = null } })
    },
  }
  const reg = { pushManager }
  const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
  define('navigator', { userAgent: ua, maxTouchPoints: 5, standalone, serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) } })
  define('PushManager', class {})
  define('Notification', { permission, requestPermission: async () => { log.push('ask'); return (Notification.permission = answer) } })
  define('caches', { open: async () => ({ put: async () => log.push('config') }), delete: async () => true })
  return log
}
await test('enable, status, disable', async () => {
  const log = fakePhone(), db = fakeDb()
  assert.equal(await push.status(db, 'AAA', 'p1'), 'off')
  const pending = push.enable(db, 'AAA', 'p1')
  assert.deepEqual(log, ['ask']) // asked synchronously, still inside the tap
  assert.equal(await pending, 'on')
  assert.equal(await push.status(db, 'AAA', 'p1'), 'on')
  assert.equal(await push.status(db, 'AAA', 'p2'), 'off')
  assert.equal(await push.enable(db, 'BBB', 'p9'), 'on') // other league, other key
  assert.ok(log.includes('unsubscribe'))
  assert.deepEqual(db.push_subs.map((s) => s.league_code), ['BBB'])
  assert.equal(await push.disable(db, 'BBB', 'p9'), 'off')
  assert.equal(db.push_subs.length, 0)
})
await test('two phones creating keys at once end with the same pair', async () => {
  fakePhone()
  const db = fakeDb(), other = { ...db, supabaseUrl: 'x' } // separate key cache, same tables
  await Promise.all([push.enable(db, 'AAA', 'p1'), push.enable(other, 'AAA', 'p2')])
  assert.equal(db.push_keys.length, 1)
  assert.equal(await push.status(db, 'AAA', db.push_subs.at(-1).player_id), 'on')
})
await test('other statuses', async () => {
  fakePhone({ permission: 'denied' }); assert.equal(await push.status(fakeDb(), 'A', 'p'), 'denied')
  fakePhone({ answer: 'denied' }); assert.equal(await push.enable(fakeDb(), 'A', 'p'), 'denied')
  fakePhone({ ua: 'iPhone' }); assert.equal(await push.status(fakeDb(), 'A', 'p'), 'install')
  fakePhone({ ua: 'iPhone', standalone: true }); assert.equal(await push.status(fakeDb(), 'A', 'p'), 'off')
  for (const code of ['PGRST205', '42P01', '42501']) {
    fakePhone(); assert.equal(await push.status(fakeDb({ missing: code }), 'A', 'p'), 'nodb')
    assert.equal(await push.enable(fakeDb({ missing: code }), 'A', 'p'), 'nodb')
  }
  fakePhone(); delete globalThis.PushManager
  assert.equal(await push.status(fakeDb(), 'A', 'p'), 'unsupported')
})
console.log(`\n${count} tests passed`)
