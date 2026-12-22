import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../content/testWorld'
import { applyAction, createRun, OutdatedSaveError, type Action } from '../engine'
import { asVersion8 } from '../engine/oldSaves'
import { UnwrittenDB } from './db'
import { CorruptSaveError, deleteRun, loadRun, saveRun } from './runStore'

let n = 0
const dbs: UnwrittenDB[] = []
function freshDb() {
  const db = new UnwrittenDB(`unwritten-test-${n++}`)
  dbs.push(db)
  return db
}
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete()
})

describe('run storage', () => {
  it('uses the unwritten-prefixed database name by default', () => {
    const db = new UnwrittenDB()
    expect(db.name).toBe('unwritten')
    db.close()
  })

  it('returns null when no life is in progress', async () => {
    expect(await loadRun(freshDb())).toBeNull()
  })

  it('round-trips state and history', async () => {
    const db = freshDb()
    const action: Action = { type: 'skip', seasons: 4 }
    const state = applyAction(createRun({ runId: 'r', seed: 's', world: TEST_WORLD }), action).state
    await saveRun(db, state, [action])
    const loaded = await loadRun(db)
    expect(loaded?.state).toEqual(state)
    expect(loaded?.history).toEqual([action])
  })

  it('keeps one slot: saving again overwrites', async () => {
    const db = freshDb()
    const a = createRun({ runId: 'a', seed: 'a', world: TEST_WORLD })
    const b = createRun({ runId: 'b', seed: 'b', world: TEST_WORLD })
    await saveRun(db, a, [])
    await saveRun(db, b, [])
    expect(await db.runs.count()).toBe(1)
    expect((await loadRun(db))?.state.runId).toBe('b')
  })

  it('rejects tampered or invalid saves', async () => {
    const db = freshDb()
    const state = createRun({ runId: 'r', seed: 's', world: TEST_WORLD })
    await saveRun(db, state, [])
    await db.runs.update('current', { 'state.clock': state.clock + 1 })
    await expect(loadRun(db)).rejects.toBeInstanceOf(CorruptSaveError)
    await db.runs.update('current', { 'state.clock': -5 })
    await expect(loadRun(db)).rejects.toBeInstanceOf(CorruptSaveError)
  })

  it('reports saves from an older format as outdated, not corrupt', async () => {
    const db = freshDb()
    const state = createRun({ runId: 'r', seed: 's', world: TEST_WORLD })
    await saveRun(db, { ...state, schemaVersion: 1 } as never, [])
    await expect(loadRun(db)).rejects.toBeInstanceOf(OutdatedSaveError)
  })

  it('brings a save from the previous version up to date and saves it at once', async () => {
    const db = freshDb()
    const state = createRun({ runId: 'r', seed: 's', world: TEST_WORLD })
    state.character.stats.Body.trained = 50
    await saveRun(db, asVersion8(state) as never, [])
    const loaded = (await loadRun(db))!
    expect(loaded.migratedFrom).toBe(8)
    expect(loaded.state.character.stats.Body.trained).toBeLessThan(50)
    const again = (await loadRun(db))!
    expect(again.migratedFrom).toBeNull()
    expect(again.state).toEqual(loaded.state)
  })

  it('deletes the life in progress', async () => {
    const db = freshDb()
    await saveRun(db, createRun({ runId: 'r', seed: 's', world: TEST_WORLD }), [])
    await deleteRun(db)
    expect(await loadRun(db)).toBeNull()
  })
})
