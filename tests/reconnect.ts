// Local integration test for room lifecycle and resume credentials, using dummy players.
import { io, type Socket } from 'socket.io-client'
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import type { Request, Reply, View } from '../src/common.ts'
const url = 'http://127.0.0.1:' + (process.env.PORT || 4387)
const clients: Socket[] = []
const latest = new Map<Socket, View>()
async function enter() {
  const s = io(url, {
    extraHeaders: { Origin: url },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    timeout: 3000,
  })
  clients.push(s)
  s.on('state', (v: View) => latest.set(s, v))
  await new Promise<void>((ok, fail) => {
    s.once('connect', ok)
    s.once('connect_error', fail)
  })
  return s
}
async function send(s: Socket, r: Request): Promise<Reply> {
  return s.timeout(3000).emitWithAck('request', r)
}
async function until(fn: () => boolean, timeout = 2000) {
  const start = Date.now()
  while (!fn()) {
    assert.ok(Date.now() - start < timeout, 'Timed out waiting for room state')
    await delay(40)
  }
}
try {
  const res = await fetch(url)
  assert.ok(res.ok)
  assert.match(res.headers.get('Content-Security-Policy')!, /frame-ancestors 'none'/)
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const host = await enter(),
    guest = await enter()
  const seat = await send(host, { action: 'create', mode: 'classic', name: 'Host' })
  const { code } = seat
  assert.ok(code?.length === 6 && seat.token)
  const second = await send(guest, { action: 'join', name: 'Guest', code })
  assert.ok(second.token)
  await until(() => latest.get(host)?.players.length === 2)
  const original = latest.get(host)!.me
  host.disconnect()
  const back = await enter()
  const resume = await send(back, { action: 'resume', code, token: seat.token })
  assert.ok(resume.token && resume.token !== seat.token)
  await until(() => latest.get(back)?.me === original)
  assert.equal(latest.get(back)?.host, original)
  back.disconnect()
  await until(() => latest.get(guest)?.players.some((p) => !p.online) === true)
  assert.equal(latest.get(guest)?.host, original)
  await until(() => latest.get(guest)?.host === latest.get(guest)?.me, 18000)
  const restored = await enter()
  assert.ok((await send(restored, { action: 'resume', code, token: resume.token })).token)
  await until(() => latest.get(restored)?.me === original)
  assert.equal(latest.get(restored)?.host, latest.get(guest)?.me)
  await send(restored, { action: 'leave' })
  await send(guest, { action: 'leave' })
  console.log('Headers, refresh, seat token rotation and host handoff after 15 seconds passed.')
} finally {
  clients.forEach((s) => s.disconnect())
}
