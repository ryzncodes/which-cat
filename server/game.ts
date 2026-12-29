import { randomInt, randomUUID } from 'node:crypto'
import raw from './cats.json' with { type: 'json' }
import {
  icons,
  modeIds,
  modes,
  words,
  type Mode,
  type Request,
  type Phase,
  type Cat,
  type View,
  type Recap,
  type Choice,
  type Step,
} from '../src/common.ts'
import { check } from './policy.ts'
export function clean(s: unknown, max: number) {
  check(typeof s === 'string', 'Enter some text first.')
  const value = s
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim()
    .replace(/\s+/gu, ' ')
  check(/[^\p{C}\p{Z}\p{M}]/u.test(value), 'Please enter visible text.')
  check(value.length > 0 && value.length <= max, 'Use 1 to ' + max + ' characters.')
  return value
}
function shuffle<T>(arr: T[]) {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
const prompts = [
  'Who just hit “reply all” by mistake?',
  'Who would secretly run a second company?',
  'Who forgot the meeting was on camera?',
  'Who would bring snacks for everyone?',
  'Who looks like they know your password?',
  'Who just shipped on a Friday afternoon?',
  'Who would nap through a fire alarm?',
  'Who got away with stealing your lunch?',
  'Who would you trust to plan a holiday?',
  'Who is about to ask one last question?',
  'Who would be the best detective?',
  'Who has a very strong opinion about fonts?',
]
const cats = raw.map((c) => ({ id: c.id, src: '/cats/' + c.id + '.' + c.ext, alt: c.alt }))
// Build the play pool from overlapping CATAAS tags. Never select unreviewed photos.
// Solo clues are written for the curated primary groups.
const groups = [...new Set(raw.map((c) => c.group))]
const pinned = groups.map((g) => cats.filter((_, i) => raw[i].group === g))
const sharedGroups = [...groups, 'cute', 'orange', 'funny', 'tabby', 'black,white']
const related = sharedGroups
  .map((g) => cats.filter((_, i) => g.split(',').every((tag) => raw[i].tags.includes(tag))))
  .filter((pool) => pool.length >= 4)
export type Member = {
  id: string
  token: string
  name: string
  seat: number
  socket: string
  points: number
  order: Cat[]
}
export class Game {
  code: string
  host = ''
  mode: Mode = 'classic'
  solo = false
  rounds = 3
  turn = 0
  phase: Phase = 'lobby'
  key: string = randomUUID()
  players: Member[] = []
  prompt = ''
  notice = ''
  notes: Recap[] = []
  touched = Date.now()
  hostOfflineSince = 0
  #standings: View['standings']
  #team = false
  #indices: number[] = []
  #questions: string[] = []
  #lead = 0
  #step = 0
  #board: Cat[] = []
  #goal!: Cat
  #clue = ''
  #chain: Step[] = []
  #picks = new Map<string, string>()
  #texts = new Map<string, string>()
  #writers = new Map<string, string>()
  #earned: string[] = []
  constructor(code: string, r: Request) {
    this.code = code
    this.solo = r.solo === true
    this.settings(r)
    if (this.solo) {
      this.mode = 'classic'
      this.rounds = 5
    }
  }
  // Server-only, versioned persistence. Never send this record to players.
  snapshot() {
    return JSON.stringify({
      version: 1,
      fields: { ...this },
      standings: this.#standings,
      team: this.#team,
      indices: this.#indices,
      questions: this.#questions,
      lead: this.#lead,
      step: this.#step,
      board: this.#board,
      goal: this.#goal,
      clue: this.#clue,
      chain: this.#chain,
      picks: [...this.#picks],
      texts: [...this.#texts],
      writers: [...this.#writers],
      earned: this.#earned,
    })
  }
  static restore(record: string) {
    const d = JSON.parse(record)
    if (d.version !== 1) throw Error('Unsupported room version')
    const g = new Game(d.fields.code, { action: 'create' })
    Object.assign(g, d.fields)
    g.#standings = d.standings
    g.#team = d.team
    g.#indices = d.indices
    g.#questions = d.questions
    g.#lead = d.lead
    g.#step = d.step
    g.#board = d.board
    g.#goal = d.goal
    g.#clue = d.clue
    g.#chain = d.chain
    g.#picks = new Map(d.picks)
    g.#texts = new Map(d.texts)
    g.#writers = new Map(d.writers)
    g.#earned = d.earned
    return g
  }
  settings(r: Request) {
    check(!r.mode || modeIds.includes(r.mode), 'Choose a game.')
    check(!r.rounds || [1, 3, 5, 10].includes(r.rounds), 'Choose a round count.')
    if (r.mode) this.mode = r.mode
    if (r.rounds) this.rounds = r.rounds
  }
  add(name: unknown, socket: string) {
    check(
      this.phase === 'lobby' && (!this.solo || !this.players.length),
      'This game has started. Ask the host to return to the lobby.',
    )
    check(this.players.length < 12, 'Room is full.')
    const n = clean(name, 20).replace(/[\u200b-\u200f\u2060-\u2069\ufeff]/g, '')
    check(
      !this.players.some(
        (p) => p.name.normalize('NFKC').toLowerCase() === n.normalize('NFKC').toLowerCase(),
      ),
      'That name is in use. Try a different one.',
    )
    let seat = 0
    while (this.players.some((p) => p.seat === seat)) seat++
    const p: Member = {
      id: randomUUID(),
      token: randomUUID(),
      name: n,
      seat,
      socket,
      points: 0,
      order: [],
    }
    this.players.push(p)
    if (!this.host) this.host = p.id
    this.touched = Date.now()
    if (this.solo) this.start()
    return p
  }
  change(phase: Phase) {
    this.phase = phase
    this.key = randomUUID()
    this.touched = Date.now()
  }
  member(id: string) {
    return this.players.find((p) => p.id === id)
  }
  transfer() {
    const next = this.players.find((p) => p.socket)
    if (next && !this.member(this.host)?.socket) {
      this.host = next.id
      this.hostOfflineSince = 0
    }
  }
  private finish() {
    this.#standings = this.players.map(({ id, name, seat, points }) => ({
      id,
      name,
      seat,
      points,
      online: true,
      done: false,
    }))
    this.change('finish')
  }
  remove(id: string) {
    const member = this.member(id)
    if (!member) return
    const active = this.phase !== 'lobby' && this.phase !== 'finish'
    const tooFew = this.players.length - 1 < modes[this.mode].min
    // Preserve completed rounds even if the current player quits.
    if (active && tooFew && this.notes.length) this.finish()
    this.players = this.players.filter((p) => p.id !== id)
    if (this.host === id) {
      this.host = this.players.find((p) => p.socket)?.id || this.players[0]?.id || ''
      this.hostOfflineSince = this.member(this.host)?.socket ? 0 : Date.now() - 15000
    }
    if (!active || !this.players.length) return
    if (tooFew) {
      if (!this.notes.length) this.reset()
      this.notice =
        member.name +
        ' left. Too few players to continue.' +
        (this.notes.length ? ' Completed rounds are saved here.' : '')
    } else if (this.phase === 'reveal') {
      this.notice = member.name + ' left. The completed round still counts.'
    } else {
      this.turn--
      this.round(this.prompt)
      this.notice = member.name + ' left. Replaying this round with the remaining players.'
    }
  }
  private reset() {
    this.#standings = undefined
    this.turn = 0
    this.notice = ''
    this.notes = []
    this.prompt = ''
    this.#picks.clear()
    this.#texts.clear()
    this.#writers.clear()
    this.#earned = []
    this.#chain = []
    this.#clue = ''
    for (const p of this.players) {
      p.points = 0
      p.order = []
    }
    this.change('lobby')
  }
  private start(prompt?: string) {
    check(this.solo || this.players.length >= modes[this.mode].min, 'Invite more players first.')
    check(
      this.players.every((p) => p.socket),
      'Wait for everyone to reconnect or remove offline players.',
    )
    const text = this.mode === 'brief' ? clean(prompt, 140) : ''
    this.reset()
    this.#team = this.players.length === 2 && this.mode !== 'brief'
    this.#indices = shuffle((this.solo ? pinned : related).map((_, i) => i))
    this.#questions = shuffle(prompts)
    this.round(text)
  }
  private round(prompt: string) {
    this.notice = ''
    this.turn++
    this.#lead = (this.turn - 1) % this.players.length
    this.#step = 0
    this.#picks.clear()
    this.#texts.clear()
    this.#writers.clear()
    this.#earned = []
    this.#chain = []
    this.#clue = ''
    this.prompt = this.mode === 'same' ? this.#questions[this.turn - 1] : prompt
    if (this.mode === 'brief') {
      this.change('write')
      return
    }
    if (!this.#indices.length) {
      this.#indices = shuffle(related.map((_, i) => i))
      if (related[this.#indices.at(-1)!].includes(this.#goal)) this.#indices.reverse()
    }
    this.#board = shuffle((this.solo ? pinned : related)[this.#indices.pop()!]).slice(0, 4)
    this.#goal = this.#board[randomInt(4)]
    for (const p of this.players) p.order = shuffle(this.#board)
    if (this.solo) this.#clue = raw.find((c) => c.id === this.#goal.id)!.clue
    this.change(this.solo || this.mode === 'same' ? 'pick' : 'write')
  }
  get actor() {
    return this.players[(this.#lead + this.#step) % this.players.length]?.id || ''
  }
  get current() {
    return this.#chain.at(-1)?.cat || this.#goal
  }
  private write(p: Member, value: unknown) {
    check(this.phase === 'write', 'No clue needed now.')
    if (this.mode === 'brief') {
      check(!this.#texts.has(p.id), 'Already submitted.')
      this.#texts.set(p.id, clean(value, 180))
      if (this.#texts.size === this.players.length) {
        this.#board = shuffle(cats).slice(0, this.players.length)
        shuffle(this.players).forEach((m, i) => this.#writers.set(this.#board[i].id, m.id))
        // Keep anonymous proposal labels identical for the group discussion.
        this.players.forEach((m) => (m.order = this.#board))
        this.change('vote')
      }
      return
    }
    check(p.id === this.actor, 'Wait for your turn.')
    const clue = clean(value, 64)
    if (this.mode === 'silent') {
      const parts = clue.split(' ')
      check(parts.length <= 3 && parts.every((x) => icons.includes(x)), 'Choose up to three symbols.')
    } else check(words(clue) <= 5, 'Use five words or fewer.')
    this.#clue = clue
    if (this.mode === 'phone') {
      if (!this.#step) this.#chain.push({ player: p.id, cat: this.#goal, clue })
      else this.#chain.at(-1)!.clue = clue
      this.#step++
    }
    this.change('pick')
  }
  private pick(p: Member, value: unknown) {
    check(this.phase === 'pick' || this.phase === 'vote', 'Voting is closed.')
    check(!this.#picks.has(p.id), 'Already locked in.')
    const cat = p.order.find((c) => c.id === value)
    check(cat, 'Choose one of the photos.')
    if (this.mode === 'phone') {
      check(p.id === this.actor, 'Wait for your turn.')
      this.#chain.push({ player: p.id, cat, clue: '' })
      this.#picks.set(p.id, cat.id)
      if (this.#chain.length === this.players.length) this.reveal()
      else this.change('write')
      return
    }
    const allVote = this.mode === 'same' || this.mode === 'brief' || this.solo
    check(allVote || p.id !== this.actor, 'The clue giver sits out this vote.')
    this.#picks.set(p.id, cat.id)
    if (this.#picks.size === this.players.length - (allVote ? 0 : 1)) this.reveal()
  }
  private votes(id: string) {
    return [...this.#picks].filter(([, v]) => v === id).map(([p]) => p)
  }
  private sharedTags() {
    const photos = raw.filter((c) => this.#board.some((b) => b.id === c.id))
    return photos[0].tags.filter((tag) => photos.every((c) => c.tags.includes(tag)))
  }
  private reveal() {
    let detail = '',
      title = this.#clue
    if (this.mode === 'phone') {
      this.#earned = this.#chain
        .filter((s, i, a) => s.cat.id === a[(i + a.length - 1) % a.length].cat.id)
        .map((s) => s.player)
      title = this.#chain.at(-1)!.cat.id === this.#goal.id ? 'Original survived' : 'Cat changed'
      detail = this.#chain
        .map(
          (s) => this.member(s.player)?.name + ' · ' + s.cat.alt + (s.clue ? ' — “' + s.clue + '”' : ''),
        )
        .join('\n')
    } else if (this.mode === 'same' || this.mode === 'brief') {
      title = this.prompt
      const list = this.#board
        .map((c) => ({ cat: c, count: this.votes(c.id).length }))
        .sort((a, b) => b.count - a.count)
      if (this.mode === 'same')
        this.#earned = this.players
          .filter((p) => this.votes(this.#picks.get(p.id)!).length > 1)
          .map((p) => p.id)
      detail = list
        .map(
          ({ cat, count }) =>
            count +
            ' × ' +
            (this.mode === 'same' ? cat.alt : this.#texts.get(this.#writers.get(cat.id)!)),
        )
        .join('\n')
    } else {
      const wins = this.votes(this.#goal.id)
      this.#earned = [...wins]
      if (wins.length && !this.solo) this.#earned.push(this.actor)
      detail = wins.length + ' of ' + this.#picks.size + ' matched · ' + this.#goal.alt
    }
    for (const p of this.players) if (this.#earned.includes(p.id)) p.points++
    this.notes.push({ title, detail })
    this.change('reveal')
  }
  act(p: Member, r: Request) {
    check(this.players.includes(p) && r.key === this.key, 'That turn has already ended.')
    if (r.action === 'write') return this.write(p, r.value)
    if (r.action === 'pick') return this.pick(p, r.value)
    check(this.host === p.id, 'Only the host can do that.')
    switch (r.action) {
      case 'settings':
        check(this.phase === 'lobby', 'Game already started.')
        this.settings(r)
        break
      case 'start':
        check(this.phase === 'lobby' || this.phase === 'finish', 'Game already started.')
        this.start(r.prompt)
        break
      case 'lobby':
        if (this.phase !== 'finish' && this.notes.length) {
          this.finish()
          return
        }
        this.reset()
        break
      case 'next': {
        check(this.phase === 'reveal', 'Finish the current round first.')
        const last = this.turn === this.rounds
        const prompt = !last && this.mode === 'brief' ? clean(r.prompt, 140) : ''
        if (this.mode === 'brief' && r.value)
          this.notes.at(-1)!.detail += '\nAgreed wording — ' + clean(r.value, 180)
        if (last) this.finish()
        else this.round(prompt)
        break
      }
      default:
        throw Error('Unknown action.')
    }
  }
  view(p: Member): View {
    const { mode, phase, solo } = this
    const reveal = phase === 'reveal'
    const phone = mode === 'phone',
      brief = mode === 'brief',
      same = mode === 'same'
    const writing = phase === 'write',
      voting = phase === 'pick' || phase === 'vote'
    const canPick =
      voting && (solo || brief || same || (phone ? p.id === this.actor : p.id !== this.actor))
    const seeGoal =
      !brief &&
      !same &&
      (reveal || (!solo && !phone && p.id === this.actor && voting) || (writing && this.actor === p.id))
    const options: Choice[] = (reveal || canPick ? p.order : []).map((cat) => ({
      cat,
      text: brief ? this.#texts.get(this.#writers.get(cat.id)!) : undefined,
      picks: reveal && !brief ? this.votes(cat.id) : undefined,
      count: reveal ? this.votes(cat.id).length : undefined,
    }))
    return {
      code: this.code,
      standings: this.#standings,
      completed: this.notes.length,
      team: this.#team,
      host: this.host,
      me: p.id,
      mode,
      phase,
      key: this.key,
      rounds: this.rounds,
      turn: this.turn,
      solo,
      actor: brief || same || solo ? '' : this.actor,
      players: this.players.map((m) => ({
        id: m.id,
        name: m.name,
        points: m.points,
        seat: m.seat,
        online: !!m.socket,
        done:
          brief && m.id !== p.id
            ? false
            : writing
              ? brief
                ? this.#texts.has(m.id)
                : phone && !!this.#chain.find((s) => s.player === m.id && s.clue)
              : voting &&
                (this.#picks.has(m.id) ||
                  (!brief && !same && !solo && m.id === (phone ? this.#chain[0]?.player : this.actor))),
      })),
      shared: reveal && !brief ? this.sharedTags() : undefined,
      options,
      chosen: this.phase !== 'finish' ? this.#picks.get(p.id) : undefined,
      draft: brief && writing ? this.#texts.get(p.id) : undefined,
      clue: (voting && (!phone || canPick)) || reveal ? this.#clue : '',
      target: seeGoal ? (reveal ? this.#goal : this.current) : undefined,
      chain: phone && reveal ? this.#chain : [],
      prompt: this.prompt,
      notice: this.notice,
      earned: reveal ? this.#earned : [],
      notes: phase === 'finish' ? this.notes : [],
    }
  }
}
