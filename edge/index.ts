import { randomInt } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import cats from '../server/cats.json' with { type: 'json' }
import { alphabet, validCode } from '../server/policy.ts'
import { CatRoom } from './room.ts'
export { CatRoom }
export interface Env {
  ROOMS: DurableObjectNamespace<CatRoom>
  ASSETS: Fetcher
  SIGNING_KEY: string
  ADMISSION: RateLimit
  CREATE: RateLimit
  PHOTOS: RateLimit
}

const enc = new TextEncoder()
async function authorized(request: Request, key: Uint8Array, origin: string) {
  const token = request.headers.get('cookie')?.match(/(?:^|;\s*)wc_session=([^;]+)/)?.[1]
  if (!token || token.length > 600) return false
  try {
    await jwtVerify(token, key, { audience: origin, algorithms: ['HS256'], requiredClaims: ['exp'] })
    return true
  } catch {
    return false
  }
}
async function run(request: Request, env: Env) {
  const url = new URL(request.url)
  const { pathname, origin, protocol, host } = url
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (!local && protocol !== 'https:') return new Response(null, { status: 403 })
  const wsOrigin = (protocol === 'https:' ? 'wss://' : 'ws://') + host
  const headers = new Headers({
    'content-security-policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; form-action 'self'; connect-src 'self' " +
      wsOrigin +
      "; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'microphone=(), camera=(), geolocation=(), payment=()',
    'cross-origin-resource-policy': 'same-origin',
    'cache-control': 'private, no-store',
    'x-robots-tag': 'noindex, nofollow, noarchive',
  })
  if (!local) headers.set('strict-transport-security', 'max-age=31536000')
  const result = (status: number, body: string | null = null) => new Response(body, { status, headers })
  if (!env.SIGNING_KEY || env.SIGNING_KEY.length < 40) return result(503)
  if (pathname === '/healthz' && request.method === 'GET') return result(200, 'ok')
  const ip = request.headers.get('cf-connecting-ip') || 'local'
  const secret = enc.encode(env.SIGNING_KEY)
  if (!['GET', 'HEAD'].includes(request.method)) return result(405)
  if (pathname === '/socket') {
    if (request.headers.get('Origin') !== origin) return result(403)
    if (!(await env.ADMISSION.limit({ key: 'socket|' + ip })).success) return result(429)
  }
  // Public entry, scoped browser session. Seat credentials remain separate and private.
  if (pathname === '/' && !(await authorized(request, secret, origin))) {
    if (!(await env.ADMISSION.limit({ key: 'visit|' + ip })).success)
      return result(429, 'Please wait a minute before trying again.')
    const token = await new SignJWT({ jti: crypto.randomUUID() })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(origin)
      .setExpirationTime('8h')
      .sign(secret)
    headers.set(
      'Set-Cookie',
      'wc_session=' +
        token +
        '; Path=/; HttpOnly; Max-Age=28800; SameSite=Lax' +
        (local ? '' : '; Secure'),
    )
  }
  if (
    (pathname === '/socket' || pathname === '/session' || pathname.startsWith('/cats/')) &&
    !(await authorized(request, secret, origin))
  )
    return result(401)
  if (pathname === '/session') return result(204)
  if (pathname === '/socket') {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return result(426)
    const [protocol, route] =
      request.headers
        .get('Sec-WebSocket-Protocol')
        ?.split(',')
        .map((x) => x.trim()) || []
    if (protocol !== 'whichcat' || !route) return result(400)
    const create = route === 'new'
    if (create && !(await env.CREATE.limit({ key: ip })).success) return result(429)
    const code = create
      ? Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
      : route.slice(5)
    if (!create && (!route.startsWith('room-') || !validCode(code))) return result(400)
    return env.ROOMS.getByName(code).fetch('https://room.internal/socket', {
      headers: { Upgrade: 'websocket', 'x-room': code, ...(create ? { 'x-new': '1' } : {}) },
    })
  }
  if (pathname.startsWith('/cats/')) {
    if (!(await env.PHOTOS.limit({ key: ip })).success) return result(429)
    const cat = cats.find((c) => pathname === '/cats/' + c.id + '.' + c.ext)
    if (!cat) return result(404)
    const photo = await fetch(
      'https://cataas.com/cat/' + encodeURIComponent(cat.id) + '?width=' + cat.width,
      {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      },
    ).catch(() => null)
    const type = cat.ext === 'jpg' ? 'image/jpeg' : 'image/png'
    if (!photo?.ok || !photo.headers.get('content-type')?.startsWith(type)) {
      console.error('photos.unavailable', photo?.status ?? 0)
      return result(502)
    }
    headers.set('Content-Type', type)
    headers.set('Cache-Control', 'private, max-age=3600')
    return new Response(photo.body, { headers })
  }
  if (pathname !== '/' && pathname !== '/cat.svg' && !pathname.startsWith('/assets/')) return result(404)
  const asset = await env.ASSETS.fetch(new Request(origin + pathname, { method: request.method }))
  const response = new Response(asset.body, asset)
  headers.forEach((v, k) => response.headers.set(k, v))
  if (pathname.startsWith('/assets/')) response.headers.set('cache-control', 'private, max-age=3600')
  return response
}
export default {
  async fetch(request: Request, env: Env) {
    try {
      return await run(request, env)
    } catch {
      console.error('request.failed')
      return new Response('Please try again.', { status: 503, headers: { 'cache-control': 'no-store' } })
    }
  },
}
