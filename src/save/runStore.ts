import { z } from 'zod'
import {
  ActionSchema,
  hashValue,
  OutdatedSaveError,
  loadGameState,
  type LoadedState,
  type Action,
  type GameState,
} from '../engine'
import type { RunRecord, UnwrittenDB } from './db'

export class CorruptSaveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CorruptSaveError'
  }
}

export interface LoadedRun {
  state: GameState
  history: Action[]
  savedAt: number
  /** Set when the save was written by an older version and brought up to date. */
  migratedFrom: number | null
}

/** Writes the life in progress. Called after every action (ironman). */
export async function saveRun(
  db: UnwrittenDB,
  state: GameState,
  history: readonly Action[],
): Promise<void> {
  const record: RunRecord = {
    id: 'current',
    state,
    history: [...history],
    stateHash: hashValue(state),
    savedAt: Date.now(),
  }
  await db.runs.put(record)
}

/**
 * Loads and validates the life in progress, or returns null if there is none.
 * Throws OutdatedSaveError for an older save format, CorruptSaveError otherwise.
 */
export async function loadRun(db: UnwrittenDB): Promise<LoadedRun | null> {
  const record = await db.runs.get('current')
  if (!record) return null
  // The fingerprint covers the state as it was saved, before any migration.
  if (hashValue(record.state) !== record.stateHash) {
    throw new CorruptSaveError('Save fingerprint does not match its contents.')
  }
  let loaded: LoadedState
  let history: Action[]
  try {
    loaded = loadGameState(record.state)
    history = z.array(ActionSchema).parse(record.history)
  } catch (err) {
    if (err instanceof OutdatedSaveError) throw err
    throw new CorruptSaveError(`Save failed validation: ${(err as Error).message}`)
  }
  // A migrated life is saved straight away in the new format (ironman).
  if (loaded.migratedFrom !== null) await saveRun(db, loaded.state, history)
  return {
    state: loaded.state,
    history,
    savedAt: record.savedAt,
    migratedFrom: loaded.migratedFrom,
  }
}

/** Removes the life in progress (used when a run ends, or by the debug panel). */
export async function deleteRun(db: UnwrittenDB): Promise<void> {
  await db.runs.delete('current')
}
