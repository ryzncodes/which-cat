import type { Reply, Request, View } from './common'
type Handler = (err: Error | null, reply: Reply) => void
type Events = {
  connect: () => void
  disconnect: () => void
  state: (v: View) => void
  removed: (reason: string) => void
}

// Match the game's single in-flight request interface. Never replay a vote on reconnect.
export class EdgeSocket {
  connected = false
  private events: Partial<Events> = {}
  private current?: WebSocket
  private seq = 0
  private delay = 400
  private retry?: number
  private heartbeat?: number
  private pending?: { callback: Handler; timer: number; request: Request }
  private seated = false
  private stopped = false

  on<K extends keyof Events>(event: K, fn: Events[K]) {
    this.events[event] = fn
  }
  removeAllListeners() {
    this.events = {}
  }
  connect() {
    this.stopped = false
    this.connected = true
    this.events.connect?.()
  }
  disconnect() {
    this.stopped = true
    this.connected = false
    clearTimeout(this.retry)
    this.reset()
  }
  private reset() {
    const socket = this.current
    this.current = undefined
    clearInterval(this.heartbeat)
    socket?.close()
    const call = this.pending
    this.pending = undefined
    clearTimeout(call?.timer)
    return call
  }
  private lost() {
    const call = this.reset()
    call?.callback(new Error('Room connection lost'), {})
    // Renew an expired guest session before resuming a saved seat.
    if (!this.stopped && call && ['resume', 'create', 'join'].includes(call.request.action)) {
      void fetch('/session', { cache: 'no-store' })
        .then((r) => {
          if (r.status === 401 && !this.current && !this.stopped) location.reload()
        })
        .catch(() => {})
    }
    if (this.stopped || (!this.seated && call?.request.action !== 'resume')) return
    this.connected = false
    this.events.disconnect?.()
    clearTimeout(this.retry)
    this.retry = window.setTimeout(() => this.connect(), this.delay + Math.random() * 250)
    this.delay = Math.min(this.delay * 2, 5000)
  }
  timeout(ms: number) {
    return {
      emit: (_event: 'request', request: Request, callback: Handler) => {
        const id = ++this.seq
        const timer = window.setTimeout(() => this.lost(), Math.max(ms, 12000))
        this.pending = { callback, request, timer }
        const payload = JSON.stringify({ id, request })
        if (this.current?.readyState === WebSocket.OPEN) {
          this.current.send(payload)
          return
        }
        if (!['create', 'join', 'resume'].includes(request.action)) {
          this.lost()
          return
        }
        const code = request.code?.toUpperCase() || ''
        if (request.action !== 'create' && !/^[BCDFGHJKLMNPQRSTVWXYZ2-9]{6}$/.test(code)) {
          this.reset()
          callback(null, { error: 'Enter the six-character room code.' })
          return
        }
        const scheme = location.protocol === 'https:' ? 'wss://' : 'ws://'
        const peer = new WebSocket(scheme + location.host + '/socket', [
          'whichcat',
          request.action === 'create' ? 'new' : 'room-' + code,
        ])
        this.current = peer
        peer.onopen = () => {
          if (this.current !== peer) return
          peer.send(payload)
          let missed = false
          this.heartbeat = window.setInterval(() => {
            if (this.current !== peer) return
            if (missed || peer.readyState !== WebSocket.OPEN) {
              this.lost()
              return
            }
            missed = true
            peer.send('ping')
          }, 10000)
          peer.onmessage = (e) => {
            if (this.current !== peer) return
            missed = false
            if (e.data === 'pong') return
            const m = JSON.parse(e.data)
            if (m.event === 'state') this.events.state?.(m.data)
            else if (m.event === 'removed') {
              this.seated = false
              this.reset()
              this.events.removed?.(m.data)
            } else if (m.id === this.seq && this.pending) {
              const call = this.pending
              this.pending = undefined
              clearTimeout(call.timer)
              if (m.reply.token) {
                this.seated = true
                this.delay = 400
              }
              if (
                (call.request.action === 'leave' && !m.reply.error) ||
                (m.reply.error && ['create', 'join', 'resume'].includes(call.request.action))
              ) {
                this.seated = false
                this.reset()
              }
              call.callback(null, m.reply)
            }
          }
        }
        peer.onclose = () => {
          if (this.current === peer) this.lost()
        }
      },
    }
  }
}
