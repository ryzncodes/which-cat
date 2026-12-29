import { Budgets, alphabet, allowedOrigin, validate, check, InputError } from './policy.ts'
import http from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import sirv from 'sirv'
import { Server } from 'socket.io'
import { Game, type Member } from './game.ts'
import type { Reply, Request } from '../src/common.ts'
const budget = new Budgets()
const port = Number(process.env.PORT || 4387)
const origins = ['http://127.0.0.1:' + port, 'http://localhost:' + port]
const serve = sirv('dist', { etag: true, dev: false })
const app = http.createServer((req, res) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; form-action 'self'; connect-src 'self' ws://localhost:" +
      port +
      ' ws://127.0.0.1:' +
      port +
      "; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' })
    res.end()
    return
  }
  if (!allowedOrigin(port, req.headers.host)) {
    res.writeHead(403)
    res.end()
    return
  }
  serve(req, res, () => {
    res.writeHead(404)
    res.end('Missing file. Run npm run build before starting.')
  })
})
const io = new Server(app, {
  transports: ['websocket'],
  maxHttpBufferSize: 4096,
  pingInterval: 8000,
  pingTimeout: 7000,
  serveClient: false,
  allowRequest: (req, cb) =>
    cb(
      null,
      allowedOrigin(port, req.headers.host, req.headers.origin, true) &&
        io.engine.clientsCount < 256 &&
        budget.take(req.socket.remoteAddress || 'local', 'connect'),
    ),
})
const rooms = new Map<string, Game>()
function newCode() {
  let code: string
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  return code
}
function update(room: Game) {
  if (!room.players.length) {
    rooms.delete(room.code)
    return
  }
  for (const m of room.players) if (m.socket) io.to(m.socket).emit('state', room.view(m))
}
function release(room: Game, m: Member) {
  room.remove(m.id)
  if (m.socket) io.to(m.socket).emit('removed', 'The host removed you from the room.')
}
io.on('connection', (socket) => {
  let room: Game | undefined, me: Member | undefined
  const peer = socket.handshake.address
  let time = Date.now(),
    credits = 24
  socket.on('request', (r: Request, ack: (response: Reply) => void) => {
    if (typeof ack !== 'function') return
    try {
      const now = Date.now()
      credits = Math.min(24, credits + (now - time) / 80)
      time = now
      check(credits >= 1, 'Too many actions. Try again in a moment.')
      credits--
      check(budget.take(peer, 'message'), 'Room traffic is busy. Wait a moment.')
      validate(r)
      const action = r.action
      if (action === 'create' || action === 'join' || action === 'resume') {
        check(
          !room || !me || me.socket !== socket.id || !room.players.includes(me),
          'Leave your current game first.',
        )
        if (action === 'create') {
          check(budget.take(peer, 'create'), 'Room creation paused. Wait a few seconds.')
          check(rooms.size < 100, 'Too many rooms. Close an existing game first.')
          room = new Game(newCode(), r)
          me = room.add(r.name, socket.id)
          rooms.set(room.code, room)
        } else {
          check(budget.take(peer, 'enter'), 'Too many join attempts. Wait a moment.')
          const game = rooms.get(r.code!.toUpperCase())
          check(game, 'Room not found. Check the code or create a new game.')
          if (action === 'resume') {
            const player = game.players.find((m) => m.token === r.token)
            check(player, 'This seat is no longer available.')
            if (player.socket && player.socket !== socket.id)
              io.to(player.socket).emit('removed', 'Your game resumed in another tab.')
            player.socket = socket.id
            player.token = randomUUID()
            me = player
          } else me = game.add(r.name, socket.id)
          if (game.hostOfflineSince && Date.now() - game.hostOfflineSince >= 15000) game.transfer()
          if (me.id === game.host) game.hostOfflineSince = 0
          room = game
        }
        room.touched = Date.now()
        ack({ token: me.token, code: room.code })
        update(room)
        return
      }
      check(
        room && me && room.players.includes(me) && me.socket === socket.id,
        'Rejoin the room to continue.',
      )
      if (action === 'leave') {
        const game = room
        game.remove(me.id)
        room = undefined
        me = undefined
        update(game)
        ack({})
        return
      } else if (action === 'kick') {
        const m = room.member(r.value || '')
        check(r.key === room.key && room.host === me.id && m && m !== me, 'Cannot remove this player.')
        release(room, m)
      } else room.act(me, r)
      room.touched = Date.now()
      update(room)
      ack({})
    } catch (e) {
      if (!(e instanceof InputError))
        console.error('Internal game error', e instanceof Error ? e.name : 'Error')
      ack({ error: e instanceof InputError ? e.message : 'Request failed. Try again.' })
    }
  })
  socket.on('disconnect', () => {
    if (!room || !me || me.socket !== socket.id || !room.players.includes(me)) return
    const game = room,
      player = me
    player.socket = ''
    if (player.id === game.host) game.hostOfflineSince = Date.now()
    const offlineSince = game.hostOfflineSince
    game.touched = Date.now()
    update(game)
    if (game.host !== player.id) return
    setTimeout(() => {
      if (
        rooms.get(game.code) !== game ||
        player.socket ||
        game.host !== player.id ||
        offlineSince !== game.hostOfflineSince
      )
        return
      game.transfer()
      update(game)
    }, 15000).unref()
  })
})
setInterval(() => {
  budget.sweep()
  for (const [code, game] of rooms) {
    const connected = game.players.some((m) => m.socket)
    if (Date.now() - game.touched > (connected ? 120 : 20) * 60000) {
      for (const m of game.players) {
        if (m.socket) io.to(m.socket).emit('removed', 'Room expired after inactivity.')
      }
      game.players = []
      rooms.delete(code)
    }
  }
}, 60000).unref()
app.listen(port, '127.0.0.1', () => console.log('Which Cat?  ' + origins[0]))
