import { describe, expect, it } from 'vitest'
import { FANTASY_THREADS } from '../content/genres/lowFantasy/destiny'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import { effectiveStat } from './character'
import {
  DEFIANCE_LAPSED,
  destinyOutcome,
  fallbackEnding,
  journal,
  stageFor,
  unwrittenWeight,
  UNWRITTEN_WEIGHT_FRACTURE,
  UNWRITTEN_WEIGHT_SEVERED,
} from './destiny'
import { applyAction, createRun, replay } from './engine'
import { rarityTable } from './rarity'
import { parseGameState, type GameState, type ThreadState, type WorldRules } from './state'
import { minutesPerYear } from './time'

function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}

/** The test world with only some threads in its pool. */
const worldWith = (...ids: string[]): WorldRules => ({
  ...TEST_WORLD,
  threads: FANTASY_THREADS.filter((t) => ids.includes(t.id)),
})
const born = (world: WorldRules, seed = 'fate') => createRun({ runId: 'r', seed, world })
const thread = (s: GameState, id: string) => s.destiny.threads.find((t) => t.defId === id)!
/** Skips until the first thread window opens (fated events stop skips). */
function toFirstWindow(s: GameState): GameState {
  for (let i = 0; i < 10; i++) {
    const r = applyAction(s, { type: 'skip', seasons: 40 })
    s = r.state
    if (r.interruptedBy) return s
  }
  throw new Error('no window opened')
}
const years = (s: GameState) => minutesPerYear(s.world.calendar)

describe('weaving a destiny', () => {
  it('weaves 4 to 7 threads with windows inside the lifespan, hidden at birth', () => {
    for (let i = 0; i < 15; i++) {
      const s = born(TEST_WORLD, `weave-${i}`)
      const threads = s.destiny.threads
      expect(threads.length).toBeGreaterThanOrEqual(4)
      expect(threads.length).toBeLessThanOrEqual(7)
      expect(new Set(threads.map((t) => t.defId)).size).toBe(threads.length)
      for (const t of threads) {
        expect(t.state).toBe('Pending')
        expect(t.discovered).toBe(false)
        expect(t.opensAt).toBeGreaterThan(s.life.birthTime)
        expect(t.closesAt).toBeGreaterThanOrEqual(t.opensAt)
        expect(t.closesAt).toBeLessThanOrEqual(s.life.birthTime + 80 * years(s))
        expect(s.scheduled.some((e) => e.threadId === t.defId && e.at === t.opensAt)).toBe(true)
      }
      expect(journal(s)).toEqual([])
    }
  })

  it('is the same for the same seed', () => {
    expect(born(TEST_WORLD, 'same').destiny).toEqual(born(TEST_WORLD, 'same').destiny)
  })

  it('only picks threads this world can fulfil', () => {
    const noShrine: WorldRules = {
      ...worldWith('hidden-light', 'first-blade'),
      locations: TEST_WORLD.locations.filter((l) => l.kind !== 'shrine'),
      routes: TEST_WORLD.routes.filter((r) => r.from !== 'ember-shrine' && r.to !== 'ember-shrine'),
    }
    expect(born(noShrine).destiny.threads.map((t) => t.defId)).toEqual(['first-blade'])
  })

  it("resolves 'any faction' to a real one", () => {
    const s = born(worldWith('under-a-banner'))
    const c = thread(s, 'under-a-banner').condition
    expect(c.kind).toBe('reputation')
    if (c.kind === 'reputation') {
      expect(TEST_WORLD.factions.map((f) => f.id)).toContain(c.factionId)
    }
  })
})

describe('thread windows and choices', () => {
  it('a window opening interrupts a skip and reveals the thread and its choice', () => {
    const s = toFirstWindow(born(worldWith('first-blade')))
    const t = thread(s, 'first-blade')
    expect(s.clock).toBe(t.opensAt)
    expect(t.discovered).toBe(true)
    expect(t.choice).toBe('pending')
    const page = journal(s)
    expect(page).toHaveLength(1)
    expect(page[0]!.title).toBe('The First Blade')
    expect(page[0]!.choice!.options.map((o) => o.id)).toEqual(['take', 'price', 'refuse'])
    // The journal never carries hidden values.
    expect(JSON.stringify(page)).not.toMatch(/defiance|tags|outcome/)
    expect(
      s.log.some((e) => e.text === '[DESTINY] A thread of your fate is revealed: The First Blade.'),
    ).toBe(true)
  })

  it('refusing cuts the thread and adds hidden defiance', () => {
    const s = toFirstWindow(born(worldWith('first-blade')))
    const after = act(s, { type: 'fate/choose', threadId: 'first-blade', optionId: 'refuse' })
    expect(thread(after, 'first-blade').state).toBe('Severed')
    expect(after.destiny.defiance).toBe(12)
    expect(after.destiny.pattern).toEqual({ refusal: 1 })
    expect(journal(after)[0]!.answered).toBe('You push the sword away.')
    expect(() =>
      applyAction(after, { type: 'fate/choose', threadId: 'first-blade', optionId: 'take' }),
    ).toThrow('No choice waits here.')
  })

  it('embracing keeps the thread open and eases defiance', () => {
    let s = toFirstWindow(born(worldWith('first-blade')))
    s.destiny.defiance = 20
    s = act(s, { type: 'fate/choose', threadId: 'first-blade', optionId: 'take' })
    expect(thread(s, 'first-blade').state).toBe('Pending')
    expect(thread(s, 'first-blade').choice).toBe('take')
    expect(s.destiny.defiance).toBe(15)
  })

  it('rejects unknown threads and options', () => {
    const s = toFirstWindow(born(worldWith('first-blade')))
    expect(() =>
      applyAction(s, { type: 'fate/choose', threadId: 'first-blade', optionId: 'nope' }),
    ).toThrow('not one of the choices')
    expect(() =>
      applyAction(s, { type: 'fate/choose', threadId: 'great-beast', optionId: 'hunt' }),
    ).toThrow('not part of this life')
  })
})

describe('resolving threads', () => {
  it('is Fulfilled when met inside its window', () => {
    let s = toFirstWindow(born(worldWith('first-blade')))
    s.destiny.defiance = 30
    s.deeds.maxTierDefeated = 2
    s = act(s, { type: 'scene', minutes: 1 })
    expect(thread(s, 'first-blade').state).toBe('Fulfilled')
    expect(s.destiny.defiance).toBe(20)
    expect(journal(s)[0]!.choice).toBeNull()
  })

  it('a real victory counts as a deed', () => {
    let s = toFirstWindow(born(worldWith('first-blade')))
    s = act(s, { type: 'debug/fight', enemyId: 'wolf' })
    s.combat!.enemies[0]!.hp = 1
    s = act(s, { type: 'combat/attack', skillId: null, target: 'e0' })
    expect(s.deeds.maxTierDefeated).toBe(2)
    expect(thread(s, 'first-blade').state).toBe('Fulfilled')
  })

  it('is Bent when met before its time, and shows up in the journal then', () => {
    let s = born(worldWith('first-blade'))
    s.deeds.maxTierDefeated = 5
    s = act(s, { type: 'scene', minutes: 1 })
    const t = thread(s, 'first-blade')
    expect(t.state).toBe('Bent')
    expect(t.discovered).toBe(true)
    expect(s.destiny.pattern).toEqual({ haste: 1 })
    // The window still opens later, but nothing waits there.
    s = toFirstWindow(s)
    expect(thread(s, 'first-blade').choice).toBeNull()
  })

  it('Fades when its window closes unmet', () => {
    let s = toFirstWindow(born(worldWith('first-blade')))
    for (let i = 0; i < 4; i++) s = act(s, { type: 'skip', seasons: 20 })
    const t = thread(s, 'first-blade')
    expect(s.clock).toBeGreaterThan(t.closesAt)
    expect(t.state).toBe('Faded')
    expect(s.destiny.pattern.neglect).toBe(1)
    expect(s.destiny.defiance).toBe(DEFIANCE_LAPSED)
  })
})

describe('fate pressure', () => {
  it('stages follow defiance', () => {
    expect([0, 11, 12, 28, 44, 45, 64, 65].map(stageFor)).toEqual([
      'None',
      'None',
      'Omens',
      'Correction',
      'Correction',
      'Fracture',
      'Fracture',
      'Severance',
    ])
  })

  it('correction costs Luck, fracture lets the Unwritten in', () => {
    const base = born(TEST_WORLD_UNFATED)
    const luck = effectiveStat(base, 'Luck')
    const omens = act(base, { type: 'debug/defiance', amount: 15 })
    expect(omens.destiny.stage).toBe('Omens')
    expect(omens.log.at(-1)!.text).toContain('watchful')
    expect(effectiveStat(omens, 'Luck')).toBe(luck)

    const corr = act(omens, { type: 'debug/defiance', amount: 20 })
    expect(corr.destiny.stage).toBe('Correction')
    expect(effectiveStat(corr, 'Luck')).toBe(Math.max(0, luck - 2))
    expect(unwrittenWeight(corr)).toBe(0)

    const frac = act(corr, { type: 'debug/defiance', amount: 25 })
    expect(frac.destiny.stage).toBe('Fracture')
    expect(effectiveStat(frac, 'Luck')).toBe(Math.max(0, luck - 4))
    expect(unwrittenWeight(frac)).toBe(UNWRITTEN_WEIGHT_FRACTURE)
    expect(
      rarityTable({ category: 'loot', unwrittenWeight: unwrittenWeight(frac) }).Unwritten,
    ).toBe(30)

    // Pressure can ease again before Severance.
    const calm = act(frac, { type: 'debug/defiance', amount: -60 })
    expect(calm.destiny.stage).toBe('None')
    expect(effectiveStat(calm, 'Luck')).toBe(luck)
  })

  it('Severance makes the player Unwritten for good', () => {
    let s = born(TEST_WORLD, 'sever')
    const luck = effectiveStat(s, 'Luck')
    s = act(s, { type: 'debug/defiance', amount: 95 })
    expect(s.destiny.unwritten).toBe(true)
    expect(s.destiny.threads.every((t) => t.state === 'Severed' && t.discovered)).toBe(true)
    expect(s.log.some((e) => e.text.startsWith('[SEVERANCE]'))).toBe(true)
    expect(effectiveStat(s, 'Luck')).toBe(luck)
    expect(unwrittenWeight(s)).toBe(UNWRITTEN_WEIGHT_SEVERED)
    s = act(s, { type: 'debug/defiance', amount: -95 })
    expect(s.destiny.unwritten).toBe(true)
    expect(destinyOutcome(s).type).toBe('Unwritten')
  })

  it('omens and misfortunes come with the seasons', () => {
    let s = act(born(TEST_WORLD_UNFATED), { type: 'debug/defiance', amount: 40 })
    const before = s.log.length
    s = act(s, { type: 'skip', seasons: 40 })
    const fate = s.log.slice(before).filter((e) => e.kind === 'destiny')
    expect(fate.some((e) => e.text.startsWith('Misfortune finds you'))).toBe(true)
    expect(fate.some((e) => s.world.omens.some((o) => o.text === e.text))).toBe(true)

    let quiet = born(TEST_WORLD_UNFATED)
    const n = quiet.log.length
    quiet = act(quiet, { type: 'skip', seasons: 40 })
    expect(quiet.log.slice(n).filter((e) => e.kind === 'destiny')).toEqual([])
  })

  it('fleeing and mercy leave marks in the pattern', () => {
    const outcomes: Record<string, number>[] = []
    for (let i = 0; i < 20; i++) {
      let s = born(TEST_WORLD_UNFATED, `mark-${i}`)
      s = act(s, { type: 'debug/fight', enemyId: 'bandit' }, { type: 'combat/talk' })
      if (s.combat) s = act(s, { type: 'combat/flee' })
      outcomes.push(s.destiny.pattern)
    }
    const tags = new Set(outcomes.flatMap((p) => Object.keys(p)))
    expect(tags.has('mercy') || tags.has('flight')).toBe(true)
  })
})

describe('endings', () => {
  function withStates(states: ThreadState[]): GameState {
    const s = born(worldWith('first-blade', 'healers-hands', 'deep-places', 'kindred-road'))
    s.destiny.threads.forEach((t, i) => {
      t.state = states[i]!
      t.discovered = t.state !== 'Pending'
    })
    return s
  }

  it('classifies the life by its threads', () => {
    expect(destinyOutcome(withStates(['Fulfilled', 'Fulfilled', 'Bent', 'Pending'])).type).toBe(
      'Fulfilled',
    )
    expect(destinyOutcome(withStates(['Fulfilled', 'Severed', 'Bent', 'Pending'])).type).toBe(
      'Bent',
    )
    expect(destinyOutcome(withStates(['Severed', 'Severed', 'Fulfilled', 'Bent'])).type).toBe(
      'Broken',
    )
    expect(destinyOutcome(withStates(['Pending', 'Pending', 'Fulfilled', 'Pending'])).type).toBe(
      'Unfinished',
    )
  })

  it('does not call a life Broken because time ran out', () => {
    // Threads that faded are missed chances, not refusals.
    expect(destinyOutcome(withStates(['Faded', 'Faded', 'Faded', 'Faded'])).type).toBe('Unfinished')
    expect(destinyOutcome(withStates(['Faded', 'Faded', 'Fulfilled', 'Bent'])).type).toBe('Bent')
    expect(destinyOutcome(withStates(['Fulfilled', 'Fulfilled', 'Faded', 'Faded'])).type).toBe(
      'Fulfilled',
    )
    expect(destinyOutcome(withStates(['Severed', 'Severed', 'Faded', 'Faded'])).type).toBe('Broken')
    const o = destinyOutcome(withStates(['Faded', 'Severed', 'Fulfilled', 'Pending']))
    expect(o).toMatchObject({ faded: 1, severed: 1, fulfilled: 1, pending: 1 })
  })

  it('has a templated ending without the Story AI', () => {
    const s = withStates(['Fulfilled', 'Fulfilled', 'Bent', 'Pending'])
    s.destiny.pattern = { refusal: 1, flight: 3 }
    expect(destinyOutcome(s).pattern).toEqual(['flight', 'refusal'])
    const text = fallbackEnding(s, 'Aren')
    expect(text).toMatch(/^Aren walked the road fate laid down/)
    expect(text).toContain('(fulfilled)')
  })
})

describe('saves', () => {
  it('round-trips and replays with choices', () => {
    const opts = { runId: 'r', seed: 'fate-replay', world: worldWith('first-blade', 'great-beast') }
    let s = createRun(opts)
    const actions: Action[] = []
    for (let i = 0; i < 10; i++) {
      const a: Action = { type: 'skip', seasons: 40 }
      const r = applyAction(s, a)
      actions.push(a)
      s = r.state
      if (r.interruptedBy) break
    }
    const choose: Action = { type: 'fate/choose', threadId: 'first-blade', optionId: 'price' }
    actions.push(choose)
    s = applyAction(s, choose).state
    expect(parseGameState(JSON.parse(JSON.stringify(s)))).toEqual(s)
    expect(replay(opts, actions)).toEqual(s)
    expect(s.destiny.pattern).toEqual({ cunning: 1 })
  })
})
