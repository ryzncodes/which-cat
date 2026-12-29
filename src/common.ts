export const modes = {
  classic: {
    title: 'Which Cat?',
    min: 2,
    desc: 'Give a five-word clue. Find the right cat.',
    rules: [
      'One player sees a secret photo and writes up to five words.',
      'Everyone else picks from the same four cats in a different order.',
      'Each match earns a point. The writer gets one if anyone matches. Take turns writing.',
    ],
  },
  same: {
    title: 'Same Brain',
    min: 2,
    desc: 'One question. Can you read the room?',
    rules: [
      'Everyone gets the same question and four cats.',
      'Pick privately. Try to guess which cat others will choose.',
      'You get one point if at least one other player agrees with you.',
    ],
  },
  silent: {
    title: 'Silent Brief',
    min: 2,
    desc: 'Describe a cat with only three emojis.',
    rules: [
      'One player sees the secret cat. Pick up to three symbols, in order.',
      'Everyone else sees only those emojis and picks a cat.',
      'Each match earns a point. The sender gets one if anyone matches.',
    ],
  },
  phone: {
    title: 'Cat Telephone',
    min: 3,
    desc: 'Pass the clue. See what gets lost.',
    rules: [
      'The first player describes the cat in five words or fewer.',
      'The next player guesses, then describes their pick in a fresh clue. The last player only guesses.',
      'Earn a point for matching the previous cat. The first player scores if the original reaches the end.',
    ],
  },
  brief: {
    title: 'Real Brief',
    min: 2,
    desc: 'Turn a fuzzy request into a clear task.',
    rules: [
      'The host brings a project request. Everyone writes a change their team could verify.',
      'Each proposal gets a random cat. Vote privately for the clearest idea, including your own.',
      'Discuss the results, agree on final wording and copy your team’s notes. No points in this mode.',
    ],
  },
} as const
export type Mode = keyof typeof modes
export const modeIds = Object.keys(modes) as Mode[]
export const icons = [
  '🖤',
  '🤍',
  '🧡',
  '🤎',
  '🩶',
  '💛',
  '💚',
  '💙',
  '🩷',
  '👀',
  '👅',
  '👃',
  '🐾',
  '🐈',
  '🐈‍⬛',
  '🐣',
  '🦈',
  '🍉',
  '🌳',
  '🌱',
  '🛋️',
  '🛏️',
  '📖',
  '📦',
  '🛍️',
  '🧱',
  '⌨️',
  '👒',
  '🧶',
  '👯',
  '🤫',
  '💤',
  '🙃',
  '😉',
  '😾',
  '🥺',
  '😛',
  '😱',
  '⬆️',
  '⬇️',
  '👈',
  '👉',
]
export const examples = [
  'Make checkout easier.',
  'Make the dashboard feel less busy.',
  'Make sign-up feel safer.',
  'Help customers find the right product.',
  'Make the empty state more useful.',
]
export const words = (s: string) => s.trim().split(/\s+/u).filter(Boolean).length
export type Phase = 'lobby' | 'write' | 'pick' | 'vote' | 'reveal' | 'finish'
export type Cat = { id: string; src: string; alt: string }
export type Person = {
  id: string
  name: string
  seat: number
  online: boolean
  points: number
  done: boolean
}
export type Choice = { cat: Cat; text?: string; picks?: string[]; count?: number }
export type Step = { player: string; cat: Cat; clue: string }
export type Recap = { title: string; detail: string }
export type View = {
  code: string
  me: string
  host: string
  solo: boolean
  mode: Mode
  phase: Phase
  turn: number
  rounds: number
  key: string
  players: Person[]
  standings?: Person[]
  completed: number
  team: boolean
  actor: string
  options: Choice[]
  clue: string
  prompt: string
  target?: Cat
  chosen?: string
  chain: Step[]
  earned: string[]
  notes: Recap[]
  notice: string
  draft?: string
  shared?: string[]
}
export type Request = {
  action:
    | 'create'
    | 'join'
    | 'resume'
    | 'settings'
    | 'start'
    | 'next'
    | 'lobby'
    | 'write'
    | 'pick'
    | 'kick'
    | 'leave'
  code?: string
  name?: string
  token?: string
  key?: string
  solo?: boolean
  mode?: Mode
  rounds?: number
  prompt?: string
  value?: string
}
export type Reply = { error?: string; token?: string; code?: string }
