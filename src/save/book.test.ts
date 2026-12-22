import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../content/testWorld'
import { createRun, lifeRecord, type GameState } from '../engine'
import { closeLife, listBook } from './book'
import { UnwrittenDB, type BookOfLivesEntry } from './db'
import { saveRun } from './runStore'

let n = 0
const dbs: UnwrittenDB[] = []
function freshDb() {
  const db = new UnwrittenDB(`unwritten-book-test-${n++}`)
  dbs.push(db)
  return db
}
afterEach(async () => {
  for (const db of dbs.splice(0)) await db.delete()
})

function deadLife(runId: string): GameState {
  const s = createRun({ runId, seed: runId, world: TEST_WORLD })
  s.life = { ...s.life, alive: false, deathTime: s.clock, causeOfDeath: 'of a fever' }
  return s
}

function entry(state: GameState, endedAt = 1): BookOfLivesEntry {
  return {
    ...lifeRecord(state),
    endedAt,
    ending: { title: 'T', text: 'E', epitaph: 'P', source: 'templated' },
    portrait: null,
  }
}

describe('Book of Lives', () => {
  it('records a finished life and clears the save and its story', async () => {
    const db = freshDb()
    const s = deadLife('life-1')
    await saveRun(db, s, [])
    await db.narrative.put({
      id: 'life-1:bible',
      runId: 'life-1',
      kind: 'bible',
      createdAt: 0,
      data: { premise: '', history: '', voice: '', regions: {}, factions: {} },
    })
    await closeLife(db, entry(s))
    expect(await db.runs.count()).toBe(0)
    expect(await db.narrative.count()).toBe(0)
    const book = await listBook(db)
    expect(book).toHaveLength(1)
    expect(book[0]).toMatchObject({ runId: 'life-1', causeOfDeath: 'of a fever', ageAtDeath: 0 })
  })

  it('refuses a life still in progress, or not the current one', async () => {
    const db = freshDb()
    const alive = createRun({ runId: 'alive', seed: 'alive', world: TEST_WORLD })
    await saveRun(db, alive, [])
    const fake = entry(deadLife('alive'))
    await expect(closeLife(db, fake)).rejects.toThrow(/not ended/)
    await expect(closeLife(db, entry(deadLife('other')))).rejects.toThrow(/not the one/)
    expect(await db.bookOfLives.count()).toBe(0)
    expect(await db.runs.count()).toBe(1)
  })

  it('lists lives newest first and skips broken entries', async () => {
    const db = freshDb()
    for (const [id, at] of [
      ['a', 10],
      ['b', 30],
      ['c', 20],
    ] as const) {
      const s = deadLife(id)
      await saveRun(db, s, [])
      await closeLife(db, entry(s, at))
    }
    await db.bookOfLives.add({ endedAt: 99 } as unknown as BookOfLivesEntry)
    expect((await listBook(db)).map((e) => e.runId)).toEqual(['b', 'c', 'a'])
  })
})

describe('Book of Lives portraits', () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

  it('keeps the final portrait and clears the run pictures', async () => {
    const db = freshDb()
    const s = deadLife('painted')
    await saveRun(db, s, [])
    await db.art.put({
      id: 'painted:art:final',
      runId: 'painted',
      key: 'final',
      kind: 'final',
      chapter: 'Childhood',
      ageYears: 0,
      url: png,
      prompt: 'p',
      createdAt: 1,
    })
    await closeLife(db, { ...entry(s), portrait: png })
    expect(await db.art.count()).toBe(0)
    expect((await listBook(db))[0]!.portrait).toBe(png)
  })

  it('refuses a portrait that is not an image', async () => {
    const db = freshDb()
    const s = deadLife('bad-portrait')
    await saveRun(db, s, [])
    await expect(closeLife(db, { ...entry(s), portrait: 'javascript:alert(1)' })).rejects.toThrow()
    expect(await db.runs.count()).toBe(1)
  })
})
