import Dexie, { type Table } from 'dexie'
import type { ArtRecord } from '../ai/art/director'
import { ImageUrlSchema } from '../ai/art/types'
import type { NarrativeRecord } from '../ai/narrator'
import type { VoiceRecord } from '../ai/voice/types'
import { z } from 'zod'
import { LifeRecordSchema, type Action, type GameState } from '../engine'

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

/** Read-only memorial of finished lives. No gameplay effect. */
export const BookEntrySchema = LifeRecordSchema.extend({
  id: z.number().int().optional(),
  endedAt: z.number(),
  ending: z.object({
    title: z.string(),
    text: z.string(),
    epitaph: z.string(),
    /** Who wrote it: the Story AI, or the templated fallback. */
    source: z.enum(['story-ai', 'templated']),
  }),
  /** Final portrait from the Art AI, as a small data: URL; null without art. */
  portrait: ImageUrlSchema.nullable(),
})
export type BookOfLivesEntry = z.infer<typeof BookEntrySchema>

export class UnwrittenDB extends Dexie {
  runs!: Table<RunRecord, string>
  bookOfLives!: Table<BookOfLivesEntry, number>
  /** Story AI text, kept beside the save and never inside GameState. */
  narrative!: Table<NarrativeRecord, string>
  /** Art AI pictures, kept beside the save and never inside GameState. */
  art!: Table<ArtRecord, string>
  /** Voice AI recordings of story passages, so each is paid for once. Never in GameState. */
  voice!: Table<VoiceRecord, string>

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
    this.version(3).stores({
      runs: 'id',
      bookOfLives: '++id, endedAt',
      narrative: 'id, runId',
      art: 'id, runId',
    })
    this.version(4).stores({
      runs: 'id',
      bookOfLives: '++id, endedAt',
      narrative: 'id, runId',
      art: 'id, runId',
      voice: 'id, runId',
    })
  }
}

let appDb: UnwrittenDB | null = null

/** The app's one database connection, shared by the game and the story. */
export function getAppDb(): UnwrittenDB {
  appDb ??= new UnwrittenDB()
  return appDb
}
