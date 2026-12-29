import { DurableObject } from 'cloudflare:workers'
import { Game } from '../server/game.ts'
import { check, InputError, validate } from '../server/policy.ts'
import type { Env } from './index.ts'
import type { Reply } from '../src/common.ts'

type Link = { id: string; code: string; create: boolean; last: number; credits: number; joined: boolean }
const info = (socket: WebSocket): Link => socket.deserializeAttachment()
const expiry = (game: Game) => game.touched + (game.players.some((p) => p.socket) ? 120 : 20) * 60_000
function close(socket: WebSocket, reason?: string) {
  if (socket.readyState !== WebSocket.OPEN) return
  if (reason) socket.send(JSON.stringify({ event: 'removed', data: reason }))
  socket.close(1000, 'Seat closed')
}

// One SQLite-backed object per code. No in-memory state is required between events.
export class CatRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  private sockets() {
    return new Map(
      this.ctx
        .getWebSockets()
        .filter((s) => s.readyState === WebSocket.OPEN)
        .map((s) => [info(s).id, s]),
    )
  }

  // Share one alarm across unfinished handshakes, host handoff and idle expiry.
  private schedule(game?: Game) {
    let due = game?.players.length ? expiry(game) : Infinity
    if (game?.hostOfflineSince && game.players.some((p) => p.socket))
      due = Math.min(due, game.hostOfflineSince + 15000)
    for (const peer of this.sockets().values()) {
      const link = info(peer)
      if (link.joined) continue
      const deadline = link.last + 15000
      if (Date.now() >= deadline) close(peer)
      else due = Math.min(due, deadline)
    }
    if (Number.isFinite(due)) void this.ctx.storage.setAlarm(due)
    else void this.ctx.storage.deleteAlarm()
  }

  private save(game: Game) {
    const { storage } = this.ctx
    if (!game.players.length) {
      storage.kv.delete('game')
      this.schedule()
      return
    }
    storage.kv.put('game', game.snapshot())
    this.schedule(game)
    const peers = this.sockets()
    for (const player of game.players) {
      const peer = peers.get(player.socket)
      if (peer) peer.send(JSON.stringify({ event: 'state', data: game.view(player) }))
    }
  }

  private load() {
    const data = this.ctx.storage.kv.get<string>('game')
    if (!data) return
    const game = Game.restore(data)
    const now = Date.now()
    const live = this.sockets()
    let changed = false
    // Reconcile connections after a runtime restart or hibernation.
    for (const player of game.players) {
      if (!player.socket || live.has(player.socket)) continue
      player.socket = ''
      if (player.id === game.host) game.hostOfflineSince = now
      changed = true
    }
    if (expiry(game) <= now) {
      for (const socket of live.values())
        if (info(socket).joined) close(socket, 'Room expired after inactivity.')
      game.players = []
      this.save(game)
      return
    }
    if (game.hostOfflineSince && now >= game.hostOfflineSince + 15_000) {
      game.transfer()
      if (!game.hostOfflineSince) changed = true
    }
    if (changed) this.save(game)
    return game
  }

  async fetch(req: Request) {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response(null, { status: 426 })
    if (this.ctx.getWebSockets().length >= 32) return new Response(null, { status: 429 })
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({
      id: crypto.randomUUID(),
      code: req.headers.get('x-room')!,
      create: req.headers.has('x-new'),
      last: Date.now(),
      credits: 24,
      joined: false,
    } satisfies Link)
    this.schedule(this.load())
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': 'whichcat' },
    })
  }

  webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const link = info(socket)
    const now = Date.now()
    link.credits = Math.min(24, link.credits + (now - link.last) / 100)
    if (link.credits < 1 || typeof raw !== 'string' || new TextEncoder().encode(raw).length > 4096) {
      socket.close(1008, 'Message limit')
      return
    }
    link.credits--
    link.last = now
    socket.serializeAttachment(link)
    let id: number = 0
    const ack = (reply: Reply) => socket.send(JSON.stringify({ id, reply }))
    try {
      const message = JSON.parse(raw)
      check(Number.isSafeInteger(message?.id), 'Invalid message.')
      id = message.id
      const r: unknown = message.request
      validate(r)
      let game = this.load()
      if (!link.joined) {
        let player
        let previous: WebSocket | undefined
        if (link.create) {
          check(r.action === 'create' && !game, 'Please create a new room.')
          game = new Game(link.code, r)
          player = game.add(r.name, link.id)
        } else {
          check(
            (r.action === 'join' || r.action === 'resume') &&
              r.code?.toUpperCase() === link.code &&
              game,
            'Room not found. Check the code or create a new game.',
          )
          if (r.action === 'resume') {
            player = game.players.find((p) => p.token === r.token)
            check(player, 'This seat is no longer available.')
            previous = this.sockets().get(player.socket)
            player.socket = link.id
            player.token = crypto.randomUUID()
          } else player = game.add(r.name, link.id)
          if (game.hostOfflineSince && now - game.hostOfflineSince >= 15000) game.transfer()
          if (game.host === player.id) game.hostOfflineSince = 0
        }
        game.touched = now
        link.joined = true
        socket.serializeAttachment(link)
        this.save(game)
        ack({ token: player.token, code: game.code })
        if (previous) close(previous, 'Your game resumed in another tab.')
        return
      }
      const me = game?.players.find((p) => p.socket === link.id)
      check(game && me, 'Rejoin the room to continue.')
      let removed: WebSocket | undefined
      if (r.action === 'kick') {
        const target = game.member(r.value || '')
        check(
          r.key === game.key && game.host === me.id && target && target !== me,
          'Cannot remove this player.',
        )
        removed = this.sockets().get(target.socket)
        game.remove(target.id)
      } else if (r.action === 'leave') game.remove(me.id)
      else {
        check(!['join', 'create', 'resume'].includes(r.action), 'Leave your current game first.')
        game.act(me, r)
      }
      game.touched = now
      this.save(game)
      ack({})
      if (removed) close(removed, 'The host removed you from the room.')
      if (r.action === 'leave') close(socket)
    } catch (error) {
      if (error instanceof SyntaxError) {
        socket.close(1008, 'Invalid message')
        return
      }
      if (!(error instanceof InputError)) console.error('room.action_failed')
      ack({ error: error instanceof InputError ? error.message : 'Request failed. Try again.' })
      if (!link.joined) close(socket)
    }
  }
  webSocketClose(socket: WebSocket, code: number) {
    // Complete the peer's close handshake, including for replaced or unclaimed seats.
    if (code !== 1006 && socket.readyState !== WebSocket.CLOSED) socket.close()
    this.offline(socket)
  }
  private offline(socket: WebSocket) {
    // A clean close should give remaining players the full offline grace period.
    const link = info(socket)
    if (!link.joined) return
    const data = this.ctx.storage.kv.get<string>('game')
    if (!data) return
    const game = Game.restore(data)
    const member = game.players.find((p) => p.socket === link.id)
    if (!member) return
    member.socket = ''
    game.touched = Date.now()
    if (member.id === game.host) game.hostOfflineSince = game.touched
    this.save(game)
  }
  webSocketError(socket: WebSocket) {
    this.offline(socket)
  }
  async alarm() {
    this.schedule(this.load())
  }
}
