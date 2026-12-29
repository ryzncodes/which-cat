import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, type Member } from '../server/game.ts'
import { type Mode, type Request } from '../src/common.ts'
import raw from '../server/cats.json' with { type: 'json' }

function room(mode: Mode, n = 3, rounds = 1) {
  const g = new Game('M3WW2', { action: 'create', mode, rounds })
  const ps = Array.from({ length: n }, (_, i) => g.add('Player ' + i, 'socket-' + i))
  function act(p: Member, action: Request['action'], value?: string) {
    g.act(p, { action, key: g.key, value, prompt: 'Simplify checkout.' })
  }
  return { g, ps, act }
}

test('28 reviewed image records have the required CATAAS tags and short clues', () => {
  assert.equal(new Set(raw.map((x) => x.id)).size, 28)
  for (const c of raw) {
    assert.ok(c.group.split(',').every((t) => c.tags.includes(t)))
    assert.ok(c.clue.split(' ').length <= 5)
    assert.match(c.id, /^[a-zA-Z0-9_-]+$/)
    assert.ok(['jpg', 'png'].includes(c.ext))
    assert.ok(c.alt.trim().length && c.width > 0)
  }
})

test('only the writer sees the target, picks are private, host rights and old turns enforced', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('classic', 3, 3)
  assert.throws(() => act(b, 'start'))
  act(a, 'start')
  const key = g.key
  const target = g.view(a).target!
  assert.equal(g.view(b).target, undefined)
  assert.equal(g.view(b).options.length, 0)
  assert.throws(() => act(b, 'write', 'cheat'))
  assert.throws(() => act(a, 'write', 'this clue has too many words'))
  act(a, 'write', 'look at the paws')
  assert.throws(() => g.act(a, { action: 'lobby', key }))
  assert.throws(() => act(a, 'pick', target.id))
  assert.throws(() => act(b, 'pick', 'invalid'))
  act(b, 'pick', target.id)
  assert.throws(() => act(b, 'pick', target.id))
  const waiting = g.view(c)
  assert.equal(waiting.target, undefined)
  assert.ok(waiting.options.every((o) => o.picks === undefined))
  assert.ok(!JSON.stringify(waiting).includes(a.token))
  act(c, 'pick', c.order.find((t) => t.id !== target.id)!.id)
  assert.deepEqual(
    g.players.map((p) => p.points),
    [1, 1, 0],
  )
  assert.ok(g.view(b).shared!.length)
  act(a, 'next')
  assert.equal(g.actor, b.id)
  assert.equal(g.view(a).target, undefined)
})
test('silent allows only the provided symbols in groups of one to three', () => {
  const {
    g,
    ps: [a, b],
    act,
  } = room('silent', 2)
  act(a, 'start')
  for (const text of ['kitten', '', '🖤 🖤 🖤 🖤', '🖤 hello'])
    assert.throws(() => act(a, 'write', text))
  act(a, 'write', '🖤 🐈‍⬛')
  assert.equal(g.view(b).clue, '🖤 🐈‍⬛')
  act(b, 'pick', g.view(a).target!.id)
  assert.equal(g.phase, 'reveal')
})
test('same brain reveals all ties, awards points only for a shared choice', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('same')
  act(a, 'start')
  act(a, 'pick', a.order[0].id)
  act(b, 'pick', a.order[0].id)
  act(c, 'pick', a.order[1].id)
  assert.deepEqual(
    g.players.map((p) => p.points),
    [1, 1, 0],
  )
})
test('telephone passes only the latest clue and keeps the chain secret until the last guess', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('phone')
  act(a, 'start')
  const target = g.view(a).target!
  act(a, 'write', 'first secret')
  assert.equal(g.view(c).clue, '')
  assert.throws(() => act(c, 'pick', target.id))
  const wrong = b.order.find((t) => t.id !== target.id)!
  act(b, 'pick', wrong.id)
  assert.equal(g.view(b).target!.id, wrong.id)
  act(b, 'write', 'second clue')
  const next = g.view(c)
  assert.equal(next.clue, 'second clue')
  assert.equal(next.target, undefined)
  assert.equal(next.chain.length, 0)
  act(c, 'pick', wrong.id)
  assert.equal(g.view(a).chain.length, 3)
  assert.deepEqual(
    g.players.map((p) => p.points),
    [0, 0, 1],
  )
})
test('real brief keeps proposals private until all submit and preserves agreed text', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('brief')
  act(a, 'start')
  act(a, 'write', 'one')
  assert.ok(!JSON.stringify(g.view(b)).includes('"one"'))
  act(b, 'write', 'two')
  act(c, 'write', 'three')
  assert.equal(g.phase, 'vote')
  assert.equal(g.view(c).options.length, 3)
  assert.ok(g.view(b).options.every((o) => !('author' in o)))
  for (const p of [a, b, c]) act(p, 'pick', a.order[0].id)
  for (const player of [a, b, c]) {
    const view = g.view(player)
    assert.ok(view.options.some((o) => o.count === 3))
    assert.ok(view.options.every((o) => !o.picks && !('author' in o)))
    assert.equal(view.chosen, a.order[0].id)
  }
  act(a, 'next', 'Test the result')
  assert.match(g.view(b).notes[0].detail, /Test the result/)
})
test('lobby limits, host succession and mid-round removal', () => {
  const {
    g,
    ps: [a, b],
    act,
  } = room('phone', 2)
  assert.throws(() => act(a, 'start'))
  assert.throws(() => g.add('player 0', 'duplicate'))
  const third = g.add('third', 'x')
  act(a, 'start')
  a.socket = ''
  g.transfer()
  assert.equal(g.host, b.id)
  g.remove(third.id)
  assert.equal(g.phase, 'lobby')
  assert.equal(g.view(b).options.length, 0)
  assert.ok(g.notice)
})
for (const mode of ['classic', 'same', 'silent', 'phone', 'brief'] as const) {
  test(mode + ' plays ten rounds with twelve seats', () => {
    const { g, ps, act } = room(mode, 12, 10)
    assert.throws(() => g.add('too many', 'none'))
    act(ps[0], 'start')
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 26 && g.phase !== 'reveal'; j++) {
        const current = ps.find((p) => p.id === g.actor)!
        if (g.phase === 'write') {
          if (mode === 'brief') for (const p of ps) act(p, 'write', 'Test ' + p.seat)
          else act(current, 'write', mode === 'silent' ? '🖤' : 'one cat')
        } else if (mode === 'phone') act(current, 'pick', current.order[0].id)
        else for (const p of ps) if (g.view(p).options.length) act(p, 'pick', p.order[0].id)
      }
      assert.equal(g.phase, 'reveal')
      act(ps[0], 'next')
    }
    assert.equal(g.phase, 'finish')
    assert.equal(g.view(ps[11]).notes.length, 10)
  })
}

test('a player leaving does not wipe scores or finished work', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('same', 3, 3)
  act(a, 'start')
  for (const m of [a, b, c]) act(m, 'pick', a.order[0].id)
  act(a, 'next')
  const old = g.key
  act(b, 'pick', b.order[0].id)
  g.remove(c.id)
  assert.equal(g.turn, 2)
  assert.equal(g.phase, 'pick')
  assert.notEqual(g.key, old)
  assert.equal(g.view(b).chosen, undefined)
  assert.equal(a.points, 1)
  assert.equal(g.notes.length, 1)
  g.remove(a.id)
  assert.equal(g.host, b.id)
  assert.equal(g.view(b).phase, 'finish')
  assert.equal(g.view(b).notes.length, 1)
  assert.equal(g.view(b).team, false)
})
test('two-player score and final standings survive departures', () => {
  const {
    g,
    ps: [a, b],
    act,
  } = room('same', 2)
  act(a, 'start')
  act(a, 'pick', a.order[0].id)
  act(b, 'pick', a.order[0].id)
  act(a, 'next')
  g.remove(b.id)
  assert.equal(g.view(a).standings?.length, 2)
  assert.equal(g.view(a).team, true)
  act(a, 'lobby')
  assert.equal(g.view(a).standings, undefined)
  assert.equal(g.view(a).notes.length, 0)
})
test('Real Brief sends vote totals, never individual ballots or author mappings', () => {
  const {
    g,
    ps: [a, b, c],
    act,
  } = room('brief')
  act(a, 'start')
  for (const m of [a, b, c]) act(m, 'write', 'Option ' + m.seat)
  const val = (m: Member) => JSON.parse(JSON.stringify(g.view(m)))
  act(a, 'pick', a.order[2].id)
  assert.ok(val(c).players.every((p: Member & { done: boolean }) => !p.done))
  assert.ok(val(c).options.every((o: object) => !('count' in o)))
  act(b, 'pick', a.order[1].id)
  act(c, 'pick', a.order[2].id)
  for (const m of [a, b, c]) {
    assert.deepEqual(
      val(m).options.map((o: { count: number }) => o.count),
      [0, 1, 2],
    )
    for (const o of val(m).options) assert.deepEqual(Object.keys(o).sort(), ['cat', 'count', 'text'])
  }
})
test('invisible and equivalent nicknames do not reserve new seats', () => {
  const { g } = room('same')
  assert.throws(() => g.add('\u200b', 'x'))
  assert.throws(() => g.add('Player\u200d 0', 'y'))
})

test('all modes restore hidden state and continue after every action', () => {
  for (const mode of ['classic', 'phone', 'silent', 'same', 'brief'] as const) {
    let { g } = room(mode, 3, 1)
    function step(m: Member, action: Request['action'], value?: string) {
      g.act(m, { action, key: g.key, value, prompt: 'A clear request' })
      const restored = Game.restore(g.snapshot())
      assert.equal(restored.snapshot(), g.snapshot())
      for (const [i, p] of g.players.entries()) {
        const v = restored.view(restored.players[i])
        assert.deepEqual(v, g.view(p))
        for (const { token } of g.players) assert.ok(!JSON.stringify(v).includes(token))
      }
      g = restored
    }
    step(g.players[0], 'start')
    for (let n = 0; n < 15 && g.phase !== 'reveal'; n++) {
      const p =
        mode === 'brief' || mode === 'same' || (g.phase === 'pick' && mode !== 'phone')
          ? g.players.find(
              (p) =>
                !g.view(p).chosen && (g.phase === 'write' ? !g.view(p).draft : g.view(p).options.length),
            )!
          : g.member(g.actor)!
      if (g.phase === 'write') step(p, 'write', mode === 'silent' ? '🖤' : 'my clue ' + p.seat)
      else step(p, 'pick', p.order[0].id)
    }
    assert.equal(g.phase, 'reveal')
    step(g.players[0], 'next')
    assert.equal(g.phase, 'finish')
    assert.equal(g.notes.length, 1)
  }
})
test('unknown persistent schema is not silently overwritten', () => {
  assert.throws(() => Game.restore('{"version":2}'), /version/)
})
