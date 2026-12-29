// Check the public browser session. No confidential values in test output.
import assert from 'node:assert/strict'
const base = process.env.GAME_URL || 'http://127.0.0.1:8799'

const home = await fetch(base)
assert.equal(home.status, 200)
assert.equal(home.headers.get('x-frame-options'), 'DENY')
assert.equal(home.headers.get('referrer-policy'), 'no-referrer')
assert.match(home.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
assert.match(home.headers.get('cache-control') || '', /no-store/)
assert.equal((await fetch(base + '/session')).status, 401)
const session = home.headers.get('set-cookie')!
assert(session.includes('HttpOnly') && session.includes('SameSite=Lax'))
if (base.startsWith('https:')) assert(session.includes('Secure'))
const headers = { cookie: session.split(';')[0] }
assert.equal((await fetch(base + '/session', { headers })).status, 204)
const html = await home.text()
assert.match(html, /<title>Which Cat/)
assert(!html.includes('Playtest pass'))
assert.equal((await fetch(base + '/cats/missing.jpg', { headers })).status, 404)
assert.equal((await fetch(base + '/socket', { headers })).status, 403)
console.log('Public entry, signed guest session, same-origin policy and response headers passed')
