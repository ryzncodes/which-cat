import { Photo } from './Photo'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { EdgeSocket } from './edgeSocket'
import { io } from 'socket.io-client'
import {
  Plus,
  Users,
  ArrowRight,
  ArrowUpRight,
  Play,
  Volume2,
  VolumeX,
  HelpCircle,
  X,
  DoorOpen,
} from 'lucide-react'
import { modes, modeIds, type Mode, type Request, type View, type Reply, type Person } from './common'
import { Logo, bg, clr } from './ui'
import { Game, People } from './Game'
import { ModeArt, Star } from './art'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/dm-sans'
import './app.css'
const hosted = import.meta.env.MODE === 'edge'
const socket = hosted
  ? (new EdgeSocket() as unknown as ReturnType<typeof io>)
  : io({ transports: ['websocket'], autoConnect: false })
const initialJoin =
  new URLSearchParams(location.hash.slice(1) || location.search).get('join')?.toUpperCase() || ''
if (initialJoin) history.replaceState(null, '', '/')
export type ModalState =
  'join' | 'create' | 'help' | 'leave' | 'stop' | 'players' | 'kick' | 'mode' | 'rules' | ''
export type SendGame = (request: Request) => void
// Sessions still work in-memory if the browser blocks site storage.
const fallback = new Map<string, string>()
function storage(key: string, value?: string | null) {
  const local = key !== 'seat'
  try {
    const target = local ? window.localStorage : window.sessionStorage
    if (value === undefined) return target.getItem(key) ?? fallback.get(key)
    if (value === null) target.removeItem(key)
    else target.setItem(key, value)
  } catch {
    if (value === undefined) return fallback.get(key)
    if (value === null) fallback.delete(key)
    else fallback.set(key, value)
  }
}
let sound = storage('sound') !== 'off'
let ctx: AudioContext | undefined
function ping(high = false) {
  if (!sound || !window.AudioContext) return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  const a = ctx.createOscillator(),
    v = ctx.createGain(),
    t = ctx.currentTime
  a.type = 'sine'
  a.frequency.setValueAtTime(high ? 585 : 345, t)
  a.frequency.exponentialRampToValueAtTime(high ? 860 : 470, t + 0.08)
  v.gain.setValueAtTime(0.001, t)
  v.gain.exponentialRampToValueAtTime(0.058, t + 0.012)
  v.gain.exponentialRampToValueAtTime(0.001, t + 0.13)
  a.connect(v).connect(ctx.destination)
  a.start(t)
  a.stop(t + 0.14)
}
function Modal({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    const input = el.querySelector<HTMLInputElement>('input:not([disabled])')
    if (input)
      (input.value && input.className === 'codeInput'
        ? el.querySelector<HTMLInputElement>('input[autocomplete=nickname]')
        : input
      )?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialogTitle"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <button className="circle close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function HeroCards() {
  const [pick, set] = useState(-1)
  const [index, cycle] = useState(0)
  const questions = [
    'Who’s typing?',
    'Who’s a shark?',
    'Who’s licking their nose?',
    'Who has a big mane?',
  ]
  const answer = [1, 3, 2, 0][index]
  useEffect(() => {
    if (pick !== answer) return
    const timer = window.setTimeout(() => {
      cycle((index + 1) % 4)
      set(-1)
    }, 1650)
    return () => window.clearTimeout(timer)
  }, [pick, index, answer])
  const cards = [
    ['2fd0caa6-408c-456c-93b2-224bcc935bb2', 'Tabby with a fluffy mane'],
    ['98qvAp6CYXZMLztN', 'Ginger kitten on a keyboard'],
    ['6p48P80uDGCaRw48', 'Grey cat licking its nose'],
    ['kE3LIjkUG6sBcc8T', 'Cat wearing a shark hat'],
  ]
  return (
    <div className="hero-art">
      <Star className="s1" />
      <Star className="s2" />
      <Star className="s3" />
      <svg className="loop" viewBox="0 0 136 78" fill="none" aria-hidden="true">
        <path
          d="M3 72C77 87 119 12 75 20C25 29 96 91 131 4M111 12L132 3L130 25"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="bubble" aria-live="polite">
        {pick === answer ? 'You got it!' : pick === -1 ? questions[index] : 'Try another cat!'}
      </div>
      {cards.map(([id, desc], i) => (
        <button
          key={id}
          className={'print p' + i + (i === pick ? (pick === answer ? ' correct' : ' incorrect') : '')}
          onClick={() => {
            if (pick !== answer) {
              ping(i === answer)
              set(i)
            }
          }}
          aria-label={'ABCD'[i] + ' — ' + desc}
        >
          <Photo src={'/cats/' + id + '.jpg'} alt={desc} />
          <span>{'ABCD'[i]}</span>
        </button>
      ))}
    </div>
  )
}
function Home({ open, solo }: { open: (to: ModalState, m?: Mode) => void; solo: () => void }) {
  return (
    <main>
      <section className="sky">
        <div className="wrap hero">
          <div className="welcome">
            <h1>
              One clue.
              <br />
              Four cats.
              <svg viewBox="0 0 53 53" aria-hidden="true" className="burst">
                <path
                  d="M5 24L15 4M17 32L43 13M23 44L49 42"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>
            </h1>
            <p>
              Describe a cat in five words or fewer.
              <br />
              Can your friends pick the right one?
            </p>
            <div className="actions">
              <button className="btn primary" onClick={() => open('create', 'classic')}>
                <Plus />
                Create room
              </button>
              <button className="btn" onClick={() => open('join')}>
                <DoorOpen />
                Join room
              </button>
            </div>
            <button className="textbtn solo" onClick={solo}>
              <Play fill="currentColor" size={15} />
              Try solo practice
            </button>
          </div>
          <HeroCards />
        </div>
      </section>
      <section className="wrap modes">
        <h2>Game modes</h2>
        <div className="catalog">
          {modeIds.map((m) => (
            <button key={m} className="box" style={bg(clr(m))} onClick={() => open('mode', m)}>
              <span className="players">
                <Users size={15} />
                {modes[m].min}–12
              </span>
              <ArrowUpRight size={20} />
              <ModeArt id={m} />
              <strong>{modes[m].title}</strong>
              <span>{modes[m].desc}</span>
            </button>
          ))}
        </div>
        <footer>
          <span>
            Cat photos by{' '}
            <a href="https://cataas.com/" target="_blank" rel="noreferrer">
              CATAAS
            </a>
          </span>
          <button className="textbtn" onClick={() => open('help')}>
            How to play <HelpCircle size={16} />
          </button>
        </footer>
      </section>
    </main>
  )
}
function Instructions({
  mode,
  solo = false,
  create,
}: {
  mode: Mode
  solo?: boolean
  create?: () => void
}) {
  return (
    <>
      <div className="ruleArt" style={bg(clr(mode))}>
        <ModeArt id={mode} />
      </div>
      <h2 id="dialogTitle">{solo ? 'Solo practice' : modes[mode].title}</h2>
      <p>{solo ? '1 player · 5 rounds' : modes[mode].min + '–12 players · 1–10 rounds'}</p>
      <ol className="rules">
        {(solo
          ? [
              'Read the clue and pick one of four photos.',
              'Get a point for each correct pick. Try to match all five.',
            ]
          : modes[mode].rules
        ).map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ol>
      {!solo && mode !== 'brief' && mode !== 'phone' && (
        <p>With two players, each match counts toward a shared team result.</p>
      )}
      {create && (
        <button className="btn full primary" onClick={create}>
          Create room <ArrowRight />
        </button>
      )}
    </>
  )
}
function Enter({
  mode,
  join = false,
  send,
  busy,
}: {
  mode: Mode
  join?: boolean
  send: SendGame
  busy: boolean
}) {
  const [name, setName] = useState(join ? '' : storage('catName') || ''),
    [code, setCode] = useState(initialJoin.slice(0, 6))
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!join) storage('catName', name.trim())
        send(join ? { action: 'join', name, code } : { action: 'create', name, mode })
      }}
    >
      <h2 id="dialogTitle">{join ? 'Join a room' : 'Create a room'}</h2>
      {join ? (
        <label>
          Room code
          <input
            spellCheck={false}
            autoCapitalize="characters"
            className="codeInput"
            value={code}
            required
            maxLength={6}
            minLength={6}
            placeholder="BCDF23"
            autoComplete="off"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
        </label>
      ) : (
        <p>
          Hosting <b>{modes[mode].title}</b>. You can change modes in the lobby.
        </p>
      )}
      <label>
        Your name
        <input
          autoComplete="nickname"
          placeholder="Enter a nickname"
          value={name}
          maxLength={20}
          required
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button
        disabled={busy || !name.trim() || (join && code.length !== 6)}
        className="btn primary full"
      >
        {join ? 'Join room' : 'Create room'}
        <ArrowRight />
      </button>
    </form>
  )
}
function App() {
  const [v, set] = useState<View | null>(null),
    [modal, open] = useState<ModalState>(initialJoin ? 'join' : ''),
    [mode, choose] = useState<Mode>('classic'),
    [online, connected] = useState(false),
    [error, notify] = useState(''),
    [muted, mute] = useState(!sound),
    [busy, pending] = useState(false),
    [candidate, kick] = useState<Person>()
  const working = useRef(false)
  function close() {
    open('')
    notify('')
  }
  function clear() {
    storage('seat', null)
    set(null)
    history.replaceState(null, '', '/')
    close()
  }
  function send(r: Request) {
    if (!socket.connected) {
      notify('Reconnecting. Try again in a moment.')
      return
    }
    if (working.current) return
    working.current = true
    pending(true)
    notify('')
    socket.timeout(4500).emit('request', { key: v?.key, ...r }, (err: Error | null, res: Reply) => {
      working.current = false
      pending(false)
      if (err) {
        notify('Lost contact with the room. Refresh to reconnect.')
        return
      }
      if (res.error) {
        if (r.action === 'resume') clear()
        notify(res.error)
        return
      }
      if (res.token) {
        storage('seat', JSON.stringify({ token: res.token, code: res.code }))
        history.replaceState(null, '', '/')
      }
      if (r.action === 'leave') clear()
      else if (r.action !== 'settings') close()
    })
  }
  useEffect(() => {
    socket.on('connect', () => {
      connected(true)
      const saved = storage('seat')
      if (saved) {
        try {
          const { token, code } = JSON.parse(saved)
          if (typeof token !== 'string' || typeof code !== 'string') throw Error()
          send({ action: 'resume', token, code })
        } catch {
          clear()
          notify('Saved seat was invalid. Join the room again.')
        }
      }
    })
    socket.on('disconnect', () => {
      connected(false)
      working.current = false
      pending(false)
    })
    socket.on('removed', (s: string) => {
      working.current = false
      pending(false)
      clear()
      notify(s)
    })
    socket.on('state', (next: View) => {
      set(next)
      notify('')
    })
    socket.connect()
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    if (v?.phase === 'reveal') ping(true)
    if (v) {
      open('')
      const id = requestAnimationFrame(() => {
        const heading = document.querySelector<HTMLElement>('main h1')
        if (!heading || document.querySelector('dialog[open]')) return
        heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      })
      return () => cancelAnimationFrame(id)
    }
  }, [v?.key])
  useEffect(() => {
    if (!v || modal || v.chosen || !['vote', 'pick'].includes(v.phase)) return
    function press(e: KeyboardEvent) {
      if (
        !e.shiftKey ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        e.key.length !== 1
      )
        return
      const item = v?.options['ABCDEFGHIJKL'.indexOf(e.key.toUpperCase())]
      if (item) {
        e.preventDefault()
        send({ action: 'pick', value: item.cat.id })
      }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [v, modal])
  function requestKick(p: Person) {
    kick(p)
    open('kick')
  }
  const headerIssue = !online
    ? v
      ? 'Connection lost. Rejoining your room…'
      : 'Connecting to the game…'
    : error
  const issue = headerIssue && (
    <div className="errorMessage" role="alert">
      {headerIssue}
      {online && !!error && (
        <button className="icon" aria-label="Dismiss" onClick={() => notify('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
  return (
    <div
      className={v ? 'playing' : 'home'}
      aria-busy={busy}
      onClick={(e) => {
        if ((e.target as Element).closest('button:not([disabled])')) ping()
      }}
    >
      <header>
        <div className="wrap nav">
          <Logo />
          <div className="actions">
            {v && !v.solo && v.phase !== 'lobby' && <span className="roomTag">{v.code}</span>}
            <button
              className="circle"
              title={muted ? 'Turn sound on' : 'Turn sound off'}
              aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
              onClick={() => {
                sound = !sound
                storage('sound', sound ? 'on' : 'off')
                mute(!sound)
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              className="btn help"
              aria-label="How to play"
              onClick={() => open(v ? 'rules' : 'help')}
            >
              <HelpCircle size={19} />
              <span>How to play</span>
            </button>
          </div>
        </div>
      </header>
      {busy && (
        <div role="status" className="pendingAction">
          Connecting…
        </div>
      )}
      {!modal && issue}
      {v ? (
        <Game v={v} send={send} open={open} kick={requestKick} />
      ) : (
        <Home
          open={(m, id) => {
            if (id) choose(id)
            open(m)
          }}
          solo={() => send({ action: 'create', name: 'You', solo: true })}
        />
      )}
      {modal && (
        <Modal key={modal} close={close}>
          {modal === 'help' && (
            <>
              <h2 id="dialogTitle">How to play</h2>
              <p>
                Pick a game below for the rules. Create a room and invite friends with the six-character
                code.{' '}
                {hosted
                  ? 'Each player needs a separate tab or device.'
                  : 'Each player needs their own tab.'}
              </p>
              <div className="helpList">
                {modeIds.map((id) => (
                  <button
                    key={id}
                    onClick={() => {
                      choose(id)
                      open('mode')
                    }}
                    style={bg(clr(id))}
                  >
                    <ModeArt id={id} />
                    {modes[id].title}
                    <ArrowRight size={20} />
                  </button>
                ))}
              </div>
            </>
          )}
          {modal === 'mode' && <Instructions mode={mode} create={() => open('create')} />}
          {modal === 'rules' && v && <Instructions mode={v.mode} solo={v.solo} />}
          {(modal === 'create' || modal === 'join') && (
            <Enter mode={mode} join={modal === 'join'} send={send} busy={busy} />
          )}
          {v && modal === 'players' && (
            <>
              <h2 id="dialogTitle">Room {v.code}</h2>
              <People v={v} rank={v.phase !== 'lobby'} kick={requestKick} />
            </>
          )}
          {v && ['leave', 'stop', 'kick'].includes(modal) && (
            <>
              <h2 id="dialogTitle">
                {modal === 'kick'
                  ? 'Remove ' + candidate?.name + '?'
                  : modal === 'stop'
                    ? 'End this game?'
                    : 'Leave the game?'}
              </h2>
              <p>
                {v.solo
                  ? 'Your practice score will be lost.'
                  : v.phase === 'finish'
                    ? 'Copy your notes before leaving.'
                    : v.phase === 'lobby'
                      ? modal === 'kick'
                        ? 'This player can rejoin while the room is open.'
                        : 'You can join again while the lobby is open.'
                      : modal === 'stop'
                        ? v.completed
                          ? 'Completed rounds will be available in the recap.'
                          : 'There are no completed rounds to save yet.'
                        : v.players.length <= modes[v.mode].min
                          ? 'Without enough players, the game ends. Any completed rounds stay in the recap for remaining players.'
                          : v.phase === 'reveal'
                            ? 'The other players can continue.'
                            : 'The current round will restart. Completed rounds are kept.'}
              </p>
              <div className="actions">
                <button className="btn" onClick={close}>
                  Cancel
                </button>
                <button
                  className="btn danger"
                  onClick={() =>
                    send(
                      modal === 'kick'
                        ? { action: 'kick', value: candidate?.id }
                        : { action: modal === 'stop' ? 'lobby' : 'leave' },
                    )
                  }
                >
                  {modal === 'kick' ? 'Remove' : modal === 'stop' ? 'End game' : 'Leave'}
                </button>
              </div>
            </>
          )}
          {issue}
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
