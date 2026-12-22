import type { ArtRecord, ArtStore } from '../ai/art/director'
import type { UnwrittenDB } from './db'

/** Art AI pictures in IndexedDB, one table shared by every run (keyed by run id). */
export function dexieArtStore(db: UnwrittenDB): ArtStore {
  return {
    get: (id) => db.art.get(id),
    list: (runId) => db.art.where('runId').equals(runId).toArray(),
    async put(record: ArtRecord) {
      await db.art.put(record)
    },
    async deleteOtherRuns(runId) {
      await db.art.where('runId').notEqual(runId).delete()
    },
  }
}

/** In-memory store, for tests and for running without IndexedDB. */
export function memoryArtStore(): ArtStore & { records: Map<string, ArtRecord> } {
  const records = new Map<string, ArtRecord>()
  return {
    records,
    get: async (id) => records.get(id),
    list: async (runId) => [...records.values()].filter((r) => r.runId === runId),
    async put(record) {
      records.set(record.id, structuredClone(record))
    },
    async deleteOtherRuns(runId) {
      for (const [id, r] of records) if (r.runId !== runId) records.delete(id)
    },
  }
}
