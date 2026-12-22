import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../content/testWorld'
import { applyAction, createRun } from './engine'
import { ageCapUnits, currentUnits } from './growth'
import { loadGameState } from './migrate'
import { asVersion8 } from './oldSaves'
import { CORE_STATS, OutdatedSaveError, SAVE_SCHEMA_VERSION, type GameState } from './state'

/** The old exploit: a three-year-old who trained Body 50 points. */
function exploitedChild(): GameState {
  let s = createRun({ runId: 'r', seed: 'migrate', world: TEST_WORLD_UNFATED })
  s = applyAction(s, { type: 'skip', seasons: 12 }).state
  s.character.stats.Body.trained = 50
  s.character.stats.Mind.base = 14
  return s
}

describe('save migration', () => {
  it('saves from the current version load unchanged', () => {
    const s = createRun({ runId: 'r', seed: 'migrate', world: TEST_WORLD_UNFATED })
    const loaded = loadGameState(structuredClone(s))
    expect(loaded.migratedFrom).toBeNull()
    expect(loaded.state).toEqual(s)
  })

  it('version 8 gets hidden potentials and stats clamped to the age cap', () => {
    const old = asVersion8(exploitedChild())
    const { state, migratedFrom } = loadGameState(old)
    expect(migratedFrom).toBe(8)
    expect(state.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(state.migratedFrom).toBe(8)
    expect(state.character.fatigue).toEqual({})
    for (const stat of CORE_STATS) {
      const p = state.character.stats[stat]
      expect(p.potential).toBeGreaterThan(0)
      expect(currentUnits(p)).toBeLessThanOrEqual(ageCapUnits(state, { kind: 'core', stat }))
    }
    const body = state.character.stats.Body
    expect(body.base + body.trained).toBeLessThanOrEqual(Math.floor((body.potential * 35) / 100))
    expect(state.log.at(-1)!.text).toContain('Body')
    expect(state.log.at(-1)!.text).toContain('brought back')
  })

  it('migration is deterministic and does not touch the saved object', () => {
    const old = asVersion8(exploitedChild())
    const copy = structuredClone(old)
    expect(loadGameState(old).state).toEqual(loadGameState(old).state)
    expect(old).toEqual(copy)
  })

  it('a migrated life plays on under the new rules', () => {
    const { state } = loadGameState(asVersion8(exploitedChild()))
    const r = applyAction(state, { type: 'train', target: 'Body', hours: 24 })
    expect(r.state.life.alive).toBe(true)
  })

  it('saves older than version 8 stay outdated', () => {
    const old = asVersion8(exploitedChild()) as Record<string, unknown>
    old.schemaVersion = 7
    expect(() => loadGameState(old)).toThrow(OutdatedSaveError)
  })
})
