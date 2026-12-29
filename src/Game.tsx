import { Photo } from './Photo'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import {
  Users,
  ArrowRight,
  Play,
  X,
  Check,
  Crown,
  RotateCcw,
  ChevronDown,
  UserPlus,
  LogOut,
  Link2,
  Clipboard,
  Undo2,
  Trophy,
  EyeOff,
  Send,
  Lightbulb,
} from 'lucide-react'
import {
  modes,
  modeIds,
  icons,
  words,
  examples,
  type Mode,
  type View,
  type Person,
  type Cat,
} from './common'
import { ModeArt } from './art'
import { CopyBtn, Avatar, ModeBadge, clr, bg } from './ui'
import type { ModalState, SendGame } from './main'
export function People({
  v,
  kick,
  rank = false,
}: {
  v: View
  kick?: (p: Person) => void
  rank?: boolean
}) {
  const list = rank ? [...v.players].sort((a, b) => b.points - a.points) : v.players
  return (
    <div className="people">
      {list.map((p) => (
        <div key={p.id} className="person">
          <Avatar person={p} />
          <div>
            <b>{p.name}</b>
            {p.id === v.me ? ' (you)' : ''}
            {p.id === v.host && <Crown size={17} fill="#ffdc58" aria-label="Host" />}
          </div>
          {!p.online ? (
            <small>Offline</small>
          ) : rank && v.mode !== 'brief' ? (
            <strong>
              {p.points} pt{p.points === 1 ? '' : 's'}
            </strong>
          ) : (
            p.done && <Check size={16} />
          )}
          {kick && v.me === v.host && p.id !== v.me && (
            <button className="icon" onClick={() => kick(p)} aria-label={'Remove ' + p.name}>
              <X size={17} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
function Lobby({
  v,
  send,
  kick,
  rules,
}: {
  v: View
  send: SendGame
  kick: (p: Person) => void
  rules: () => void
}) {
  const [brief, setBrief] = useState(examples[0]),
    host = v.me === v.host,
    invite = location.origin + '/#join=' + v.code
  const need = Math.max(modes[v.mode].min - v.players.length, 0)
  return (
    <>
      <div className="lobbyTitle">
        <div>
          <span>Room code</span>
          <h1>{v.code}</h1>
        </div>
        <div className="actions">
          <CopyBtn text={invite}>
            <Link2 />
            Copy invite
          </CopyBtn>
          <a className="btn primary" href={invite} target="_blank" rel="noopener noreferrer">
            <UserPlus />
            Open player tab
          </a>
        </div>
      </div>
      {import.meta.env.MODE === 'edge' ? (
        <div className="inviteHelp">
          <QRCodeSVG value={invite} size={184} marginSize={4} level="M" title="Scan to join this room" />
          <div>
            <strong>Scan to join or share the invite</strong>
            <p>
              Anyone with this code can enter the open lobby. Use nicknames and leave out sensitive
              details.
            </p>
            <details>
              <summary>Room privacy &amp; reconnecting</summary>
              <p>
                If disconnected, reopen this tab. After 15 seconds offline, the host role passes to
                another player. Rooms expire after 2 hours of inactivity or 20 minutes with everyone
                offline. Save your recap before leaving.
              </p>
              <p>Votes show totals only. In a small group, others may still guess how you voted.</p>
            </details>
          </div>
        </div>
      ) : (
        <p className="hint">
          Local room · Invite links work on this computer only. Open a player tab for each extra seat.
        </p>
      )}

      <div className="lobbyGrid">
        <div className="panel">
          <h2>
            Players <small>{v.players.length} / 12</small>
          </h2>
          <People v={v} kick={kick} />
          {need > 0 && (
            <div className="waiting">
              Waiting for {need} more player{need > 1 ? 's' : ''}…
            </div>
          )}
        </div>
        <div className="panel settings">
          <h2>Game setup</h2>
          <div className="selected" style={bg(clr(v.mode))}>
            <ModeArt id={v.mode} />
            <div>
              {host ? (
                <label className="selectmode">
                  {modes[v.mode].title}
                  <ChevronDown />
                  <select
                    aria-label="Game mode"
                    value={v.mode}
                    onChange={(e) => send({ action: 'settings', mode: e.target.value as Mode })}
                  >
                    {modeIds.map((m) => (
                      <option key={m} value={m}>
                        {modes[m].title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <h3>{modes[v.mode].title}</h3>
              )}
              <button className="textbtn" onClick={rules}>
                View rules
              </button>
            </div>
          </div>
          {host ? (
            <>
              <b>Rounds</b>
              <div className="rounds" role="group" aria-label="Rounds">
                {[1, 3, 5, 10].map((n) => (
                  <button
                    key={n}
                    aria-pressed={v.rounds === n}
                    onClick={() => send({ action: 'settings', rounds: n })}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {v.mode === 'brief' && (
                <label>
                  First request
                  <textarea value={brief} maxLength={140} onChange={(e) => setBrief(e.target.value)} />
                </label>
              )}
              <button
                className="btn primary full"
                disabled={
                  need > 0 || v.players.some((p) => !p.online) || (v.mode === 'brief' && !brief.trim())
                }
                onClick={() => send({ action: 'start', prompt: brief })}
              >
                Start game <Play fill="currentColor" size={18} />
              </button>
            </>
          ) : (
            <p>
              {v.rounds} round{v.rounds > 1 ? 's' : ''} · Waiting for the host to start…
            </p>
          )}
        </div>
      </div>
    </>
  )
}
const person = (v: View, id: string) => v.players.find((p) => p.id === id)
const nameOf = (v: View, id: string) => person(v, id)?.name || 'Another player'
function Picture({ cat }: { cat: Cat }) {
  return (
    <div className="photo">
      <Photo key={cat.id} src={cat.src} alt={cat.alt} />
    </div>
  )
}
function Wait({ v }: { v: View }) {
  const phone = v.mode === 'phone',
    writing = v.phase === 'write',
    actor = nameOf(v, v.actor)
  const own = v.options.find((c) => c.cat.id === v.chosen)
  const remaining = v.players.filter((p) => !p.done).length
  return (
    <section className="center wait">
      {v.target ? <Picture cat={v.target} /> : own ? <Picture cat={own.cat} /> : <ModeArt id={v.mode} />}
      <h1>
        {phone || (writing && !v.draft)
          ? actor + (writing ? ' is writing a clue…' : ' is picking a cat…')
          : v.draft
            ? 'Proposal sent!'
            : own
              ? 'Locked in!'
              : 'Clue sent!'}
      </h1>
      <p>
        {own?.text ||
          v.draft ||
          v.clue ||
          (phone
            ? 'Only the next player sees the clue. The full chain appears at the end.'
            : writing
              ? 'The next step will appear here.'
              : 'Waiting for the rest of the room.')}
      </p>
      {!phone && v.mode !== 'brief' && v.phase === 'pick' && (
        <p role="status">
          Waiting for {remaining} more {remaining === 1 ? 'guess' : 'guesses'}…
        </p>
      )}
    </section>
  )
}
function Write({ v, send }: { v: View; send: SendGame }) {
  const [text, setText] = useState(''),
    [selected, select] = useState<string[]>([])
  const silent = v.mode === 'silent',
    brief = v.mode === 'brief',
    value = silent ? selected.join(' ') : text.trim()
  const n = words(value),
    limit = silent ? 3 : 5
  return (
    <section className={'writer ' + (brief ? 'briefWriter' : '')}>
      {v.target && (
        <div className="center">
          <Picture cat={v.target} />
          <p className="private">
            <EyeOff size={16} />
            Only you can see this cat
          </p>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (value && (brief || n <= limit)) send({ action: 'write', value })
        }}
      >
        <h1>{brief ? '“' + v.prompt + '”' : silent ? 'No words allowed.' : 'Describe this cat.'}</h1>
        <p>
          {brief
            ? 'Turn this request into one change the team can test. Your proposal will get a random cat for voting.'
            : silent
              ? 'Pick up to three emojis. Your team sees them in order.'
              : v.mode === 'phone' && v.chosen
                ? 'Pass on your pick in five words or fewer. Use a new clue.'
                : 'Give your team a clue in five words or fewer.'}
        </p>
        {silent ? (
          <>
            <div className="emojis">
              {selected.join(' ') || '· · ·'}
              <button
                type="button"
                className="icon"
                disabled={!n}
                aria-label="Undo emoji"
                onClick={() => select(selected.slice(0, -1))}
              >
                <Undo2 />
              </button>
            </div>
            <div className="keyboard">
              {icons.map((i) => (
                <button
                  type="button"
                  key={i}
                  disabled={n === 3}
                  onClick={() => select([...selected, i])}
                >
                  {i}
                </button>
              ))}
            </div>
          </>
        ) : brief ? (
          <textarea
            aria-label="Proposal"
            value={text}
            rows={4}
            placeholder="For example, show the full cost before payment."
            onChange={(e) => setText(e.target.value)}
            maxLength={180}
          />
        ) : (
          <input
            aria-label="Clue"
            placeholder="Your clue…"
            value={text}
            autoComplete="off"
            maxLength={64}
            onChange={(e) => setText(e.target.value)}
          />
        )}
        <div className="sendRow">
          <span role="status" className={!brief && n > limit ? 'error' : ''}>
            {brief
              ? text.length + ' / 180'
              : n > limit
                ? 'Remove ' + (n - limit) + ' more word' + (n - limit === 1 ? '' : 's')
                : n + ' / ' + limit + (silent ? ' emojis' : ' words')}
          </span>
          <button className="btn primary" disabled={!value || (!brief && n > limit)}>
            {brief ? 'Send proposal' : 'Send clue'} <Send size={19} />
          </button>
        </div>
      </form>
    </section>
  )
}
function Board({ v, send }: { v: View; send: SendGame }) {
  const brief = v.mode === 'brief',
    same = v.mode === 'same',
    reveal = v.phase === 'reveal'
  const high = Math.max(...v.options.map((o) => o.count || 0))
  const count = v.options.find((o) => o.cat.id === v.target?.id)?.count || 0
  let heading = brief || same ? v.prompt : v.clue
  if (reveal)
    heading = brief
      ? v.options.filter((o) => o.count === high).length > 1
        ? 'Split decision.'
        : 'The room’s pick.'
      : same
        ? high === v.options.reduce((n, o) => n + (o.count ?? 0), 0)
          ? 'All on the same page!'
          : high === 1
            ? 'Everyone went their own way.'
            : high + ' picked the same cat!'
        : v.actor === v.me
          ? count + ' of ' + v.options.reduce((n, o) => n + (o.count ?? 0), 0) + ' got it!'
          : v.earned.includes(v.me)
            ? 'You got it!'
            : 'That was a tricky one.'
  return (
    <section className="center">
      <h1 className="question">
        {!reveal && !brief && !same && v.mode !== 'silent' ? '“' + heading + '”' : heading}
      </h1>
      <p>
        {reveal
          ? brief || same
            ? v.prompt
            : 'Clue · ' + v.clue
          : brief
            ? 'Vote for the clearest, most testable proposal.'
            : same
              ? 'Choose the cat you think the others will pick.'
              : v.mode === 'phone'
                ? 'Pick the cat described by the previous player.'
                : 'Which cat fits the clue?'}
      </p>
      {!reveal && (
        <span className="shortcut">
          Your first pick is final.<span className="keyTip"> Or press Shift + the card letter.</span>
        </span>
      )}
      <div className={brief ? 'proposals' : 'board'}>
        {v.options.map(({ cat, text, picks, count: total }, i) => {
          const winner = brief || same ? total === high && (brief || high > 1) : cat.id === v.target?.id
          const mine = cat.id === v.chosen
          const inner = (
            <>
              <Picture cat={cat} />
              <div className="caption">
                <b>{'ABCDEFGHIJKL'[i]}</b>
                {text && <span>{text}</span>}
                {reveal && (
                  <span className="votes">
                    <>
                      {winner && (brief || same) && (
                        <span className="target">
                          <Check size={15} />
                          {brief ? 'Top vote' : 'Match'}
                        </span>
                      )}
                      {winner && !brief && !same && (
                        <span className="target">
                          <Check size={16} />
                          Target
                        </span>
                      )}
                      {!v.solo && (
                        <span>
                          {total} {total === 1 ? 'vote' : 'votes'}
                        </span>
                      )}
                    </>
                  </span>
                )}
              </div>
              {reveal && !brief && (
                <div className="voters">
                  {picks!.map((id) => (
                    <span key={id}>{id === v.me ? 'Your pick' : nameOf(v, id)}</span>
                  ))}
                </div>
              )}
              {reveal && brief && mine && <small>Your vote</small>}
            </>
          )
          return reveal ? (
            <div className={'card ' + (winner ? 'win' : '') + (mine ? ' mine' : '')} key={cat.id}>
              {inner}
            </div>
          ) : (
            <button
              className="card"
              key={cat.id}
              aria-keyshortcuts={'Shift+' + 'ABCDEFGHIJKL'[i]}
              onClick={() => send({ action: 'pick', value: cat.id })}
            >
              {inner}
            </button>
          )
        })}
      </div>
    </section>
  )
}
function Chain({ v }: { v: View }) {
  return (
    <section className="center">
      <h1>{v.chain.at(-1)!.cat.id === v.target?.id ? 'The cat made it!' : 'The cat changed!'}</h1>
      <p>Follow the clues from the original photo to the final pick.</p>
      <div className="chain">
        {v.chain.map((s, i) => (
          <div className="card" key={s.player}>
            <Picture cat={s.cat} />
            <div>
              <strong>
                {i + 1}. {nameOf(v, s.player)}
              </strong>
              <p>{s.clue ? '“' + s.clue + '”' : 'Final pick'}</p>
              <small>
                {i === 0 ? 'Original' : s.cat.id === v.chain[i - 1].cat.id ? '✓ Matched' : 'Changed cat'}
              </small>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
function Next({ v, send }: { v: View; send: SendGame }) {
  const [agreed, set] = useState(''),
    [prompt, setPrompt] = useState(examples[v.turn % examples.length]),
    last = v.turn === v.rounds,
    brief = v.mode === 'brief'
  if (v.me !== v.host) return <p className="center">Waiting for {nameOf(v, v.host)} to continue…</p>
  return (
    <div className="next">
      {brief && (
        <div className="form">
          <label>
            Agreed wording (optional)
            <textarea
              maxLength={180}
              placeholder="What will the team do?"
              value={agreed}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {!last && (
            <label>
              Next request
              <textarea
                rows={2}
                maxLength={140}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </label>
          )}
        </div>
      )}
      <button
        className="btn primary"
        disabled={brief && !last && !prompt.trim()}
        onClick={() => send({ action: 'next', value: agreed.trim(), prompt })}
      >
        {last ? 'See results' : 'Next round'}
        <ArrowRight />
      </button>
    </div>
  )
}
function Results({ v, send }: { v: View; send: SendGame }) {
  const standings = v.standings ?? v.players,
    top = Math.max(...standings.map((p) => p.points)),
    winners = standings.filter((p) => p.points === top),
    brief = v.mode === 'brief'
  const duo = v.team
  const recap =
    modes[v.mode].title +
    ' · ' +
    v.completed +
    (v.completed === 1 ? ' round' : ' rounds') +
    '\n\n' +
    v.notes.map((n, i) => i + 1 + '. ' + n.title + '\n' + n.detail).join('\n\n')
  return (
    <section className="results center">
      <Trophy size={56} fill="#ffdc58" strokeWidth={1.6} />
      <h1>
        {brief
          ? 'Team recap'
          : v.solo
            ? top + ' out of ' + v.completed + '!'
            : duo
              ? 'You matched ' + top + ' of ' + v.completed + '!'
              : winners.length > 1
                ? 'It’s a tie!'
                : winners[0].name + ' wins!'}
      </h1>
      {!brief && !v.solo && !duo && (
        <div className="panel">
          <People v={{ ...v, players: standings }} rank />
        </div>
      )}
      <div className="actions">
        {v.me === v.host ? (
          v.solo ? (
            <button className="btn primary" onClick={() => send({ action: 'start' })}>
              <RotateCcw />
              Play again
            </button>
          ) : (
            <button className="btn primary" onClick={() => send({ action: 'lobby' })}>
              <RotateCcw />
              Back to lobby
            </button>
          )
        ) : (
          <span>Waiting for the host</span>
        )}
        <CopyBtn text={recap}>
          <Clipboard />
          Copy recap
        </CopyBtn>
      </div>
      <div className="panel recap">
        <h2>Round notes</h2>
        <p className="note">Copy these before the host returns to the lobby.</p>
        {v.notes.map((n, i) => (
          <div key={i}>
            <strong>
              {i + 1}. {n.title}
            </strong>
            <p>{n.detail}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
export function Game({
  v,
  send,
  open,
  kick,
}: {
  v: View
  send: SendGame
  open: (m: ModalState) => void
  kick: (p: Person) => void
}) {
  const writing = v.phase === 'write',
    reveal = v.phase === 'reveal',
    lobby = v.phase === 'lobby',
    end = v.phase === 'finish',
    offline = v.players.filter((p) => !p.online)
  const wait = writing
    ? v.mode === 'brief'
      ? !!v.draft
      : v.me !== v.actor
    : !v.options.length || !!v.chosen
  return (
    <main className="wrap room">
      <div className="roomBar">
        <button className="textbtn" onClick={() => open('leave')}>
          <LogOut size={17} />
          {v.solo ? 'Exit practice' : 'Leave'}
        </button>
        {!lobby && (
          <div className="roomInfo">
            <button
              className="icon"
              onClick={() => open('rules')}
              aria-label={modes[v.mode].title + ' rules'}
            >
              <ModeBadge id={v.mode} />
            </button>
            <b>{end ? 'Game over' : 'Round ' + v.turn + ' / ' + v.rounds}</b>
          </div>
        )}
        {!v.solo ? (
          <button className="textbtn" onClick={() => open('players')}>
            <Users size={18} />
            {v.players.length} {v.players.length === 1 ? 'player' : 'players'}
          </button>
        ) : (
          <span>Solo</span>
        )}
      </div>
      {v.notice && (
        <p className="notice" role="status">
          {v.notice}
        </p>
      )}
      {offline.length > 0 && (
        <div className="notice">
          {offline.map((p) => p.name).join(', ')} offline.{' '}
          {offline.some((p) => p.id === v.host)
            ? 'Host transfers after 15 seconds. '
            : v.host === v.me
              ? 'Wait for them to reconnect or remove them from the player list. '
              : ''}
          <button className="textbtn" onClick={() => open('players')}>
            View players
          </button>
        </div>
      )}
      {lobby ? (
        <Lobby v={v} send={send} kick={kick} rules={() => open('rules')} />
      ) : end ? (
        <Results v={v} send={send} />
      ) : (
        <>
          <div key={v.key} className="round" aria-live="polite">
            {reveal && v.mode === 'phone' ? (
              <Chain v={v} />
            ) : !reveal && wait ? (
              <Wait v={v} />
            ) : writing ? (
              <Write v={v} send={send} />
            ) : (
              <Board v={v} send={send} />
            )}
            {reveal && v.shared?.length && v.mode !== 'same' ? (
              <div className="insight">
                <Lightbulb size={20} />
                <span>
                  All four cats share {v.shared.length > 1 ? 'these tags' : 'this tag'} on CATAAS —{' '}
                  <b>{v.shared.join(' · ')}</b>. {v.solo ? '' : 'Which detail sets yours apart?'}
                </span>
              </div>
            ) : null}
            {reveal && <Next v={v} send={send} />}
          </div>
          {!v.solo && (
            <div className="scoreline">
              {v.players.map((p) => (
                <div key={p.id}>
                  <Avatar person={p} />
                  <span>{v.me === p.id ? 'You' : p.name}</span>
                  {p.done ? (
                    <Check size={16} />
                  ) : !reveal && v.actor === p.id ? (
                    <span className="dot" />
                  ) : null}
                  {v.mode !== 'brief' && <b>{p.points}</b>}
                  {v.earned.includes(p.id) && <small>+1</small>}
                </div>
              ))}
            </div>
          )}
          {!v.solo && v.host === v.me && (
            <div className="center">
              <button className="textbtn minor" onClick={() => open('stop')}>
                End game early
              </button>
            </div>
          )}
        </>
      )}
    </main>
  )
}
