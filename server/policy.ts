import { modeIds, type Request } from '../src/common.ts'

export class InputError extends Error {}
export function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new InputError(reason)
}

const fields: Record<Request['action'], string[]> = {
  create: ['mode', 'rounds', 'name', 'solo'],
  join: ['code', 'name'],
  resume: ['code', 'token'],
  settings: ['mode', 'rounds', 'key'],
  start: ['prompt', 'key'],
  next: ['prompt', 'value', 'key'],
  write: ['key', 'value'],
  pick: ['key', 'value'],
  kick: ['key', 'value'],
  lobby: ['key'],
  leave: ['key'],
}
export const alphabet = 'BCDFGHJKLMNPQRSTVWXYZ23456789'
export const validCode = (s: string) => s.length === 6 && [...s].every((c) => alphabet.includes(c))
// Socket.IO crosses a runtime boundary. Only accept known fields and primitive values.
export function validate(raw: unknown): asserts raw is Request {
  check(raw !== null && typeof raw === 'object' && !Array.isArray(raw), 'Invalid message.')
  const r = raw as Request
  check(typeof r.action === 'string' && Object.hasOwn(fields, r.action), 'Unknown action.')
  for (const [key, value] of Object.entries(r)) {
    if (key === 'action') continue
    check(fields[r.action].includes(key), 'Unknown field.')
    if (key === 'rounds')
      check(typeof value === 'number' && [1, 3, 5, 10].includes(value), 'Choose a round count.')
    else if (key === 'mode')
      check(
        modeIds.some((id) => id === value),
        'Choose a game.',
      )
    else if (key === 'solo') check(typeof value === 'boolean', 'Invalid practice setting.')
    else check(typeof value === 'string' && value.length <= 180, 'Invalid field.')
  }
  if (r.action === 'join' || r.action === 'resume')
    check(
      typeof r.code === 'string' && validCode(r.code.toUpperCase()),
      'Enter the six-character room code.',
    )
  if (r.action === 'resume') check(r.token?.length === 36, 'This seat is no longer available.')
  if (r.action === 'create' || r.action === 'join')
    check(typeof r.name === 'string', 'Enter a nickname.')
}

export function allowedOrigin(port: number, host?: string, origin?: string, websocket = false) {
  if (host !== 'localhost:' + port && host !== '127.0.0.1:' + port) return false
  return !websocket || origin === 'http://' + host
}

type Budget = 'connect' | 'create' | 'enter' | 'message'
const limits: Record<Budget, [number, number]> = {
  connect: [90, 500],
  create: [16, 3000],
  enter: [80, 500],
  message: [320, 10],
}
// A fixed-size, expiring budget shared across sockets for the direct peer.
// This build binds exclusively to loopback and never reads forwarded client headers.
export class Budgets {
  private entries = new Map<string, { last: number; credits: number }>()
  take(peer: string, kind: Budget, now = Date.now()) {
    const key = kind + '|' + peer,
      [capacity, ms] = limits[kind]
    const record = this.entries.get(key) ?? { credits: capacity, last: now }
    if (this.entries.size >= 4096 && !this.entries.has(key)) return false
    record.credits = Math.min(capacity, record.credits + Math.max(0, now - record.last) / ms)
    record.last = now
    this.entries.set(key, record)
    if (record.credits < 1) return false
    record.credits--
    return true
  }
  sweep(now = Date.now()) {
    for (const [key, record] of this.entries) if (now - record.last > 120000) this.entries.delete(key)
  }
}
