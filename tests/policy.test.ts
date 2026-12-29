import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedOrigin, validate, Budgets } from '../server/policy.ts'

test('WebSocket handshakes require the configured loopback host and matching browser origin', () => {
  assert.ok(allowedOrigin(4387, 'localhost:4387', 'http://localhost:4387', true))
  assert.equal(allowedOrigin(4387, 'localhost:4387', undefined, true), false)
  assert.equal(allowedOrigin(4387, 'localhost:4387', 'http://localhost:5555', true), false)
  assert.equal(allowedOrigin(4387, 'other.example:4387'), false)
})
test('invalid message shape is rejected at the transport boundary', () => {
  validate({ action: 'join', name: 'Eve', code: 'PT3FQS' })
  for (const value of [
    null,
    [],
    { action: 'bad' },
    { action: 'join', code: 'QQ' },
    { action: 'pick', value: { id: 1 } },
    { action: 'start', mode: 'same' },
    { action: 'settings', mode: 'other' },
    { action: 'settings', rounds: 0 },
    { action: 'create', name: false },
    { action: 'write', value: 'a'.repeat(181) },
  ])
    assert.throws(() => validate(value))
})
test('a peer shares admission limits across sockets and regains capacity with time', () => {
  const b = new Budgets()
  for (let n = 0; n < 16; n++) assert.ok(b.take('a', 'create', 10))
  assert.equal(b.take('a', 'create', 11), false)
  assert.equal(b.take('a', 'enter', 11), true)
  assert.equal(b.take('b', 'create', 11), true)
  assert.equal(b.take('a', 'create', 3010), true)
  b.sweep(140000)
  assert.equal(b.take('a', 'create', 140000), true)
})
