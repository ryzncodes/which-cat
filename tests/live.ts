// Run against an already-started local server.
import { io, type Socket } from 'socket.io-client'
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import type { Request, Reply, View } from '../src/common.ts'
const url = 'http://127.0.0.1:' + (process.env.PORT || 4387)
const sockets: Socket[] = []
const states: View[] = []
async function send(i: number, data: Request) {
  const result: Reply = await sockets[i].timeout(3000).emitWithAck('request', {
    key: data.action === 'create' || data.action === 'join' ? undefined : states[i]?.key,
    ...data,
  })
  return result
}
async function state(n: number, phase: string) {
  for (let k = 0; k < 100; k++) {
    if (states.filter((s) => s?.phase === phase).length === n) return
    await delay(20)
  }
  throw Error('Timed out waiting for ' + phase)
}
try {
  for (let i = 0; i < 13; i++) {
    const s = io(url, {
      extraHeaders: { Origin: url },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      timeout: 2500,
    })
    s.on('state', (v: View) => {
      states[i] = v
    })
    sockets.push(s)
    await new Promise<void>((resolve, reject) => {
      s.once('connect', () => resolve())
      s.once('connect_error', reject)
    })
  }
  const { code } = await send(0, { action: 'create', name: 'Player 0', mode: 'same', rounds: 1 })
  for (let i = 1; i < 12; i++)
    assert.ok((await send(i, { action: 'join', code, name: 'Player ' + i })).token)
  assert.ok((await send(12, { action: 'join', code, name: 'Overflow' })).error)
  await state(12, 'lobby')
  assert.ok((await send(3, { action: 'start' })).error)
  await send(0, { action: 'start' })
  await state(12, 'pick')
  const id = states[0].options[0].cat.id
  await Promise.all(states.map((_, i) => send(i, { action: 'pick', value: id })))
  await state(12, 'reveal')
  for (const v of states) assert.equal(v.earned.length, 12)
  await send(0, { action: 'next' })
  await state(12, 'finish')
  for (let i = 11; i >= 0; i--) await send(i, { action: 'leave' })
  console.log('12 live WebSocket seats passed. Extra player and unauthorized start blocked.')
} finally {
  sockets.forEach((s) => s.disconnect())
}
