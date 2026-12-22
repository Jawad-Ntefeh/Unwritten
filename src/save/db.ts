import Dexie, { type Table } from 'dexie'
import type { NarrativeRecord } from '../ai/narrator'
import type { Action, GameState } from '../engine'

/**
 * IndexedDB storage. IndexedDB is shared by every GitHub Pages project on the
 * same github.io account, so the database name carries the 'unwritten' prefix.
 */
export const DB_NAME = 'unwritten'

/** The single life in progress. There is only ever one record, with id 'current'. */
export interface RunRecord {
  id: 'current'
  state: GameState
  /** Every action taken this run, in order; lets the run be replayed and verified. */
  history: Action[]
  /** Fingerprint of `state`, checked on load. */
  stateHash: string
  savedAt: number
}

/** Read-only memorial of finished lives (filled in Phase 8). */
export interface BookOfLivesEntry {
  id?: number
  endedAt: number
  [field: string]: unknown
}

export class UnwrittenDB extends Dexie {
  runs!: Table<RunRecord, string>
  bookOfLives!: Table<BookOfLivesEntry, number>
  /** Story AI text, kept beside the save and never inside GameState. */
  narrative!: Table<NarrativeRecord, string>

  constructor(name: string = DB_NAME) {
    super(name)
    this.version(1).stores({
      runs: 'id',
      bookOfLives: '++id, endedAt',
    })
    this.version(2).stores({
      runs: 'id',
      bookOfLives: '++id, endedAt',
      narrative: 'id, runId',
    })
  }
}

let appDb: UnwrittenDB | null = null

/** The app's one database connection, shared by the game and the story. */
export function getAppDb(): UnwrittenDB {
  appDb ??= new UnwrittenDB()
  return appDb
}
