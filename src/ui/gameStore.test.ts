import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { hashValue, replay } from '../engine'
import { TEST_WORLD } from '../content/testWorld'
import { UnwrittenDB } from '../save'
import { createGameStore } from './gameStore'

let n = 0
const dbs: UnwrittenDB[] = []
const freshName = () => `unwritten-store-test-${n++}`
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete()
})
function open(name: string) {
  const db = new UnwrittenDB(name)
  dbs.push(db)
  return createGameStore(db)
}

describe('game store (ironman)', () => {
  it('starts with no life in progress', async () => {
    const store = open(freshName())
    await store.getState().init()
    expect(store.getState().status).toBe('none')
  })

  it('saves every action: a "refresh" resumes exactly where play stopped', async () => {
    const name = freshName()
    const store = open(name)
    await store.getState().init()
    await store.getState().startRun({ seed: 'ironman' })
    await store.getState().dispatch({ type: 'skip', seasons: 6 })
    await store.getState().dispatch({ type: 'daily', hours: 12 })
    const live = store.getState().state

    const reopened = open(name) // simulates a page refresh
    await reopened.getState().init()
    expect(reopened.getState().status).toBe('active')
    expect(reopened.getState().state).toEqual(live)
    expect(reopened.getState().history).toHaveLength(2)
  })

  it('history replays to the saved state', async () => {
    const store = open(freshName())
    await store.getState().init()
    await store.getState().startRun({ seed: 'replay-me' })
    await store.getState().dispatch({ type: 'skip', seasons: 10 })
    await store.getState().dispatch({ type: 'scene', minutes: 30 })
    const { state, history } = store.getState()
    const rebuilt = replay({ runId: state!.runId, seed: 'replay-me', world: TEST_WORLD }, history)
    expect(hashValue(rebuilt)).toBe(hashValue(state))
  })

  it('can start in a world built from the run seed', async () => {
    const store = open(freshName())
    await store.getState().init()
    await store.getState().startRun({
      seed: 'gen-seed',
      world: (seed) => ({ ...TEST_WORLD, id: `built-from-${seed}` }),
    })
    expect(store.getState().state?.world.id).toBe('built-from-gen-seed')
  })

  it('allows only one life at a time', async () => {
    const store = open(freshName())
    await store.getState().init()
    await store.getState().startRun({ seed: 'one' })
    const first = store.getState().state
    await store.getState().startRun({ seed: 'two' })
    expect(store.getState().state).toBe(first)
    expect(store.getState().error).toMatch(/already in progress/)
  })

  it('invalid actions change nothing and report an error', async () => {
    const store = open(freshName())
    await store.getState().init()
    await store.getState().startRun({ seed: 'x' })
    const before = store.getState().state
    expect(await store.getState().dispatch({ type: 'scene', minutes: 9999 })).toBe(false)
    expect(store.getState().state).toBe(before)
    expect(store.getState().history).toHaveLength(0)
    expect(store.getState().error).toBeTruthy()
  })

  it('an outdated save can only be abandoned', async () => {
    const name = freshName()
    const store = open(name)
    await store.getState().init()
    await store.getState().startRun({ seed: 'old' })
    const db = new UnwrittenDB(name)
    dbs.push(db)
    const record = (await db.runs.get('current'))!
    const old = { ...record.state, schemaVersion: 1 }
    await db.runs.put({ ...record, state: old as never, stateHash: hashValue(old) })
    const reopened = open(name)
    await reopened.getState().init()
    expect(reopened.getState().status).toBe('outdated')
    await reopened.getState().startRun({ seed: 'new' })
    expect(reopened.getState().status).toBe('outdated')
    await reopened.getState().abandonRun()
    expect(reopened.getState().status).toBe('none')
  })

  it('abandoning clears the saved life', async () => {
    const name = freshName()
    const store = open(name)
    await store.getState().init()
    await store.getState().startRun({ seed: 'bye' })
    await store.getState().abandonRun()
    const reopened = open(name)
    await reopened.getState().init()
    expect(reopened.getState().status).toBe('none')
  })
})

describe('closing a life', () => {
  it('writes the Book of Lives and frees the slot for a new life', async () => {
    const store = open(freshName())
    await store.getState().init()
    await store.getState().startRun({ seed: 'close' })
    const ending = { title: 'T', text: 'E', epitaph: 'P', source: 'templated' as const }
    expect(await store.getState().closeLife(ending)).toBe(false) // still alive
    // End the life by fighting something that always wins.
    const s = store.getState().state!
    s.world.enemies.push({
      ...s.world.enemies[0]!,
      id: 'reaper',
      name: 'Reaper',
      attack: 500,
      agility: 99,
    })
    await store.getState().dispatch({ type: 'debug/fight', enemyId: 'reaper' })
    while (store.getState().state!.life.alive) {
      await store.getState().dispatch({ type: 'combat/defend' })
    }
    expect(await store.getState().closeLife(ending)).toBe(true)
    expect(store.getState()).toMatchObject({ status: 'none', state: null })
    expect(store.getState().book).toHaveLength(1)
    expect(store.getState().book[0]!.ending.title).toBe('T')
    await store.getState().startRun({ seed: 'next' })
    expect(store.getState().status).toBe('active')
  })
})
