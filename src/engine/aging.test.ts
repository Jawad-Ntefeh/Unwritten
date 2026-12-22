import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import { agingStartYears, oldAgeDeathPerMille } from './aging'
import { originDef, previewOrigin, effectiveStat } from './character'
import { applyAction, createRun, replay, ageInYears, InvalidActionError } from './engine'
import type { Action } from './actions'
import { lifeRecord, LifeRecordSchema } from './lifeRecord'
import { parseGameState, type GameState } from './state'
import { minutesPerYear } from './time'

/** Skips ten years at a time until the life ends (or 200 years pass). */
function liveOut(state: GameState, actions: Action[] = []): GameState {
  for (let i = 0; i < 20 && state.life.alive; i++) {
    const action: Action = { type: 'skip', seasons: 40 }
    actions.push(action)
    state = applyAction(state, action).state
  }
  return state
}

describe('old age', () => {
  it('has no risk before nine tenths of the lifespan, then rises to certainty', () => {
    const s = createRun({ runId: 'r', seed: 'age', world: TEST_WORLD_UNFATED })
    expect(agingStartYears(s)).toBe(72)
    const at = (years: number) => ({
      ...s,
      clock: s.life.birthTime + years * minutesPerYear(s.world.calendar),
    })
    expect(oldAgeDeathPerMille(at(71))).toBe(0)
    expect(oldAgeDeathPerMille(at(72))).toBe(4)
    expect(oldAgeDeathPerMille(at(80))).toBe(4 + 48 + 64)
    expect(oldAgeDeathPerMille(at(110))).toBe(1000)
  })

  it('ends every life eventually, during a skip, and the skip stops there', () => {
    for (const seed of ['old-1', 'old-2', 'old-3', 'old-4']) {
      const s = liveOut(createRun({ runId: 'r', seed, world: TEST_WORLD_UNFATED }))
      expect(s.life.alive).toBe(false)
      expect(s.life.causeOfDeath).toMatch(/old age/)
      const age = ageInYears(s)
      expect(age).toBeGreaterThanOrEqual(72)
      expect(age).toBeLessThan(105)
      expect(s.clock).toBe(s.life.deathTime)
      expect(s.log.at(-1)!.kind).toBe('death')
      expect(() => applyAction(s, { type: 'scene', minutes: 10 })).toThrow(InvalidActionError)
      expect(() => parseGameState(s)).not.toThrow()
    }
  })

  it('replays to the same death', () => {
    const actions: Action[] = []
    const options = { runId: 'r', seed: 'old-replay', world: TEST_WORLD_UNFATED }
    const s = liveOut(createRun(options), actions)
    expect(replay(options, actions)).toEqual(s)
  })
})

describe('origins', () => {
  it('are rolled at birth, logged, and match the world-choice preview', () => {
    for (let i = 0; i < 10; i++) {
      const seed = `origin-${i}`
      const s = createRun({ runId: 'r', seed, world: TEST_WORLD })
      expect(s.character.originId).toBe(previewOrigin(TEST_WORLD, seed).id)
      expect(s.log.some((e) => e.text.startsWith('[ORIGIN]'))).toBe(true)
    }
  })

  it('apply their modifiers and keepsakes', () => {
    const world = {
      ...TEST_WORLD,
      origins: [
        {
          id: 'only',
          name: 'Only',
          description: '',
          weight: 1,
          modifiers: { stats: { Mind: 3 } },
          startingItems: [{ itemId: 'clarity-tea', qty: 2 }],
        },
      ],
    }
    const plain = createRun({
      runId: 'r',
      seed: 'mods',
      world: { ...world, origins: [{ ...world.origins[0]!, modifiers: {}, startingItems: [] }] },
    })
    const s = createRun({ runId: 'r', seed: 'mods', world })
    expect(originDef(s.world, s.character.originId).name).toBe('Only')
    expect(effectiveStat(s, 'Mind')).toBe(effectiveStat(plain, 'Mind') + 3)
    expect(s.inventory.find((x) => x.itemId === 'clarity-tea')?.qty).toBe(2)
  })

  it('are spread by weight', () => {
    const counts = new Map<string, number>()
    for (let i = 0; i < 400; i++) {
      const id = previewOrigin(TEST_WORLD, `spread-${i}`).id
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    expect(counts.get('farmers-child')!).toBeGreaterThan(counts.get('minor-noble') ?? 0)
    expect(counts.size).toBeGreaterThanOrEqual(6)
  })
})

describe('life record', () => {
  it('summarises a finished life for the Book of Lives', () => {
    const s = liveOut(createRun({ runId: 'r', seed: 'record', world: TEST_WORLD_UNFATED }))
    const rec = lifeRecord(s)
    expect(LifeRecordSchema.parse(rec)).toEqual(rec)
    expect(rec.ageAtDeath).toBe(Math.floor(ageInYears(s)))
    expect(rec.role).toBe(originDef(s.world, s.character.originId).name)
    expect(rec.causeOfDeath).toMatch(/old age/)
    expect(rec.endingType).toBeDefined()
  })

  it('never shows threads that were not found', () => {
    const s = createRun({ runId: 'r', seed: 'record-fate', world: TEST_WORLD })
    const dead = { ...s, life: { ...s.life, alive: false, deathTime: s.clock, causeOfDeath: 'x' } }
    const rec = lifeRecord(dead)
    expect(rec.threads).toEqual([])
    expect(rec.unfoundThreads).toBe(s.destiny.threads.length)
    expect(() => lifeRecord(s)).toThrow()
  })
})
