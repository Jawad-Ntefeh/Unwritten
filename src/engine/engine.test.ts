import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import { ageInYears, applyAction, createRun, InvalidActionError, replay } from './engine'
import { hashValue } from './hash'
import { parseGameState, type GameState } from './state'
import {
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  minutesPerSeason,
  minutesPerYear,
  toCalendarDate,
} from './time'

const options = { runId: 'run-1', seed: 'engine-test', world: TEST_WORLD_UNFATED }
const cal = TEST_WORLD.calendar

function run(state: GameState, actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}

const SCRIPT: Action[] = [
  { type: 'scene', minutes: 45 },
  { type: 'daily', hours: 8 },
  { type: 'skip', seasons: 12 },
  { type: 'debug/scheduleFated', inDays: 50, title: 'The grey stranger returns' },
  { type: 'skip', seasons: 8 },
  { type: 'daily', hours: 168 },
  { type: 'skip', seasons: 40 },
]

describe('createRun', () => {
  it('is born in the start year at a seeded moment', () => {
    const s = createRun(options)
    expect(toCalendarDate(s.clock, cal).year).toBe(TEST_WORLD.startYear)
    expect(s.clock).toBe(s.life.birthTime)
    expect(s.life.chapter).toBe('Childhood')
    expect(s.log.map((e) => e.kind)).toEqual(['birth', 'birth', 'talent'])
    expect(createRun(options)).toEqual(s)
    expect(createRun({ ...options, seed: 'other' }).life.birthTime).not.toBe(s.life.birthTime)
  })

  it('produces a state that passes save validation', () => {
    expect(() => parseGameState(createRun(options))).not.toThrow()
  })
})

describe('determinism', () => {
  it('same seed and actions give an identical state', () => {
    const a = replay(options, SCRIPT)
    const b = replay(options, SCRIPT)
    expect(hashValue(a)).toBe(hashValue(b))
    expect(a).toEqual(b)
  })

  it('a different seed gives a different life', () => {
    const a = replay(options, SCRIPT)
    const b = replay({ ...options, seed: 'engine-test-2' }, SCRIPT)
    expect(hashValue(a)).not.toBe(hashValue(b))
  })

  it('saving and loading mid-run does not change the outcome', () => {
    let s = createRun(options)
    for (const action of SCRIPT) {
      const roundTripped = parseGameState(JSON.parse(JSON.stringify(s)))
      s = applyAction(roundTripped, action).state
    }
    expect(hashValue(s)).toBe(hashValue(replay(options, SCRIPT)))
  })

  it('never mutates the input state', () => {
    const s = createRun(options)
    const before = JSON.stringify(s)
    applyAction(s, { type: 'skip', seasons: 20 })
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('time speeds', () => {
  it('scene advances minutes', () => {
    const s = createRun(options)
    const r = applyAction(s, { type: 'scene', minutes: 30 })
    expect(r.state.clock - s.clock).toBe(30)
    expect(r.entries.at(-1)!.kind).toBe('scene')
    expect(r.state.actionCount).toBe(1)
  })

  it('daily advances hours', () => {
    const s = createRun(options)
    const r = applyAction(s, { type: 'daily', hours: 10 })
    expect(r.state.clock - s.clock).toBe(10 * MINUTES_PER_HOUR)
  })

  it('skip advances whole seasons and rolls events', () => {
    const s = createRun(options)
    const r = applyAction(s, { type: 'skip', seasons: 40 })
    expect(r.state.clock - s.clock).toBe(40 * minutesPerSeason(cal))
    expect(r.state.rng.skip).toBeDefined()
    // 40 seasons at 35% each: zero events is astronomically unlikely and the seed is fixed.
    expect(r.entries.filter((e) => e.kind === 'event').length).toBeGreaterThan(0)
    expect(r.entries.at(-1)!.kind).toBe('skip')
  })

  it('rejects out-of-range amounts', () => {
    const s = createRun(options)
    expect(() => applyAction(s, { type: 'scene', minutes: 0 })).toThrow(InvalidActionError)
    expect(() => applyAction(s, { type: 'scene', minutes: 241 })).toThrow(InvalidActionError)
    expect(() => applyAction(s, { type: 'daily', hours: 169 })).toThrow(InvalidActionError)
    expect(() => applyAction(s, { type: 'skip', seasons: 41 })).toThrow(InvalidActionError)
    expect(() => applyAction(s, { type: 'skip', seasons: 1.5 })).toThrow(InvalidActionError)
  })

  it('refuses actions once the life has ended', () => {
    const s = createRun(options)
    s.life.alive = false
    expect(() => applyAction(s, { type: 'scene', minutes: 5 })).toThrow(InvalidActionError)
  })
})

describe('fated events', () => {
  it('interrupt a time skip at their exact time', () => {
    let s = createRun(options)
    s = applyAction(s, { type: 'debug/scheduleFated', inDays: 100, title: 'Omen' }).state
    const fateAt = s.scheduled[0]!.at
    const r = applyAction(s, { type: 'skip', seasons: 20 })
    expect(r.interruptedBy?.title).toBe('Omen')
    expect(r.state.clock).toBe(fateAt)
    expect(r.state.scheduled).toHaveLength(0)
    expect(r.entries.some((e) => e.kind === 'fated' && e.text.includes('Omen'))).toBe(true)
  })

  it('interrupt a daily action', () => {
    let s = createRun(options)
    s = applyAction(s, { type: 'debug/scheduleFated', inDays: 2, title: 'Knock at the door' }).state
    const r = applyAction(s, { type: 'daily', hours: 168 })
    expect(r.interruptedBy).toBeDefined()
    expect(r.state.clock - s.clock).toBe(2 * MINUTES_PER_DAY)
  })

  it('fire during a scene without stopping it', () => {
    let s = createRun(options)
    s = applyAction(s, { type: 'debug/scheduleFated', inDays: 0, title: 'Now' }).state
    const r = applyAction(s, { type: 'scene', minutes: 10 })
    expect(r.interruptedBy).toBeUndefined()
    expect(r.state.clock - s.clock).toBe(10)
    expect(r.entries[0]!.kind).toBe('fated')
  })

  it('fire in time order', () => {
    let s = createRun(options)
    s = applyAction(s, { type: 'debug/scheduleFated', inDays: 30, title: 'Second' }).state
    s = applyAction(s, { type: 'debug/scheduleFated', inDays: 10, title: 'First' }).state
    const r1 = applyAction(s, { type: 'skip', seasons: 4 })
    expect(r1.interruptedBy?.title).toBe('First')
    const r2 = applyAction(r1.state, { type: 'skip', seasons: 4 })
    expect(r2.interruptedBy?.title).toBe('Second')
  })
})

describe('aging and chapters', () => {
  it('moves through every chapter over a long life and logs each once', () => {
    let s = createRun(options)
    // Twilight begins at 68; old age can end a life from 72.
    const skips = Math.ceil((70 * minutesPerYear(cal)) / (40 * minutesPerSeason(cal)))
    s = run(
      s,
      Array.from({ length: skips }, () => ({ type: 'skip', seasons: 40 }) as const),
    )
    expect(ageInYears(s)).toBeGreaterThanOrEqual(70)
    expect(s.life.chapter).toBe('Twilight')
    const chapterLogs = s.log.filter((e) => e.kind === 'chapter').map((e) => e.text)
    expect(chapterLogs).toHaveLength(4)
    expect(chapterLogs.join(' ')).toMatch(/Youth.*Prime.*Decline.*Twilight/)
  })

  it('childhood-only events stop after childhood', () => {
    let s = createRun(options)
    s = run(s, [
      { type: 'skip', seasons: 40 },
      { type: 'skip', seasons: 40 },
    ])
    const adult = applyAction(s, { type: 'skip', seasons: 40 }) // ages ~20-30
    const childOnly = TEST_WORLD.skipEvents.filter(
      (e) => e.chapters?.length === 1 && e.chapters[0] === 'Childhood',
    )
    for (const e of adult.entries) {
      expect(childOnly.map((c) => c.text)).not.toContain(e.text)
    }
  })

  it('log sequence numbers are strictly increasing', () => {
    const s = replay(options, SCRIPT)
    s.log.forEach((e, i) => expect(e.seq).toBe(i))
    for (let i = 1; i < s.log.length; i++)
      expect(s.log[i]!.at).toBeGreaterThanOrEqual(s.log[i - 1]!.at)
  })
})
