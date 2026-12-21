import { z } from 'zod'
import {
  ActionSchema,
  hashValue,
  OutdatedSaveError,
  parseGameState,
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
  let state: GameState
  let history: Action[]
  try {
    state = parseGameState(record.state)
    history = z.array(ActionSchema).parse(record.history)
  } catch (err) {
    if (err instanceof OutdatedSaveError) throw err
    throw new CorruptSaveError(`Save failed validation: ${(err as Error).message}`)
  }
  if (hashValue(state) !== record.stateHash) {
    throw new CorruptSaveError('Save fingerprint does not match its contents.')
  }
  return { state, history, savedAt: record.savedAt }
}

/** Removes the life in progress (used when a run ends, or by the debug panel). */
export async function deleteRun(db: UnwrittenDB): Promise<void> {
  await db.runs.delete('current')
}
