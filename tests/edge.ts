// Use only against our own loopback/staging service with synthetic room data.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import type { View, Request, Reply } from '../src/common.ts'

const base = process.env.GAME_URL || 'http://127.0.0.1:8799'
const origin = new URL(base).origin
const auth = await fetch(origin)
assert.equal(auth.status, 200)
const cookie = auth.headers.get('set-cookie')!.split(';')[0]
const url = origin.replace(/^http/, 'ws') + '/socket'
const all: WebSocket[] = []
const states = new Map<WebSocket, View>()
let seq = 0
async function open(code?: string) {
  const ws = new WebSocket(url, ['whichcat', code ? 'room-' + code : 'new'], {
    origin,
    headers: { cookie },
    handshakeTimeout: 10000,
  })
  all.push(ws)
  ws.on('message', (raw) => {
    const d = JSON.parse(raw.toString())
    if (d.event === 'state') states.set(ws, d.data)
  })
  await new Promise<void>((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('error', reject)
  })
  return ws
}
function ask(ws: WebSocket, r: Request) {
  const id = ++seq
  return new Promise<Reply>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Reply timeout')), 12000)
    function reply(data: WebSocket.RawData) {
      const msg = JSON.parse(data.toString())
      if (msg.id !== id) return
      clearTimeout(timer)
      ws.off('message', reply)
      resolve(msg.reply)
    }
    ws.on('message', reply)
    ws.send(JSON.stringify({ id, request: { key: states.get(ws)?.key, ...r } }))
  })
}
async function waitFor(ok: () => boolean) {
  for (let i = 0; i < 300; i++) {
    if (ok()) return
    await delay(50)
  }
  throw Error('Room failed to converge')
}
try {
  const seats = [await open()]
  const host = seats[0]
  const start = await ask(host, { action: 'create', name: 'Player 1', mode: 'same', rounds: 1 })
  const { code } = start
  assert(code && start.token)
  for (let i = 2; i <= 13; i++) {
    const ws = await open(code)
    const res = await ask(ws, { action: 'join', code, name: 'Player ' + i })
    if (i === 13) {
      assert.match(res.error || '', /full/)
      break
    }
    assert(res.token)
    seats.push(ws)
  }
  await waitFor(() => seats.every((ws) => states.get(ws)?.players.length === 12))
  assert.match((await ask(seats[1], { action: 'start' })).error || '', /host/)
  assert.deepEqual(await ask(host, { action: 'start' }), {})
  await waitFor(() => seats.every((ws) => states.get(ws)?.phase === 'pick'))
  const choice = states.get(host)!.options[0].cat.id
  assert.deepEqual(await ask(host, { action: 'pick', value: choice }), {})
  const prior = states.get(host)!
  assert.equal(prior.chosen, choice)
  host.terminate()
  await waitFor(() => states.get(seats[1])?.players.some((p) => !p.online) === true)
  const replacement = await open(code)
  const rejoin = await ask(replacement, { action: 'resume', code, token: start.token })
  assert(rejoin.token && rejoin.token !== start.token)
  assert.equal(states.get(replacement)?.me, prior.me)
  assert.equal(states.get(replacement)?.chosen, choice)
  seats[0] = replacement
  const replies = await Promise.all(
    seats.slice(1).map((ws) => ask(ws, { action: 'pick', value: choice })),
  )
  assert(replies.every((r) => !r.error))
  await waitFor(() => seats.every((ws) => states.get(ws)?.phase === 'reveal'))
  assert.deepEqual(await ask(replacement, { action: 'next' }), {})
  await waitFor(() =>
    seats.every((ws) => states.get(ws)?.phase === 'finish' && states.get(ws)?.notes.length === 1),
  )
  await Promise.all(seats.map((ws) => ask(ws, { action: 'leave' })))
  console.log(
    '12 players, full-room limit, host control, dropped connection, saved vote, recap and cleanup passed',
  )
} finally {
  for (const ws of all) ws.close()
}
