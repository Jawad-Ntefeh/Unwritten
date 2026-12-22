import type { NarrativeRecord, NarrativeStore } from '../ai/narrator'
import type { UnwrittenDB } from './db'

/** The narrator's text in IndexedDB, one table shared by every run (keyed by run id). */
export function dexieNarrativeStore(db: UnwrittenDB): NarrativeStore {
  return {
    get: (id) => db.narrative.get(id),
    list: (runId) => db.narrative.where('runId').equals(runId).toArray(),
    async put(record: NarrativeRecord) {
      await db.narrative.put(record)
    },
    async deleteRun(runId) {
      await db.narrative.where('runId').equals(runId).delete()
    },
    async deleteOtherRuns(runId) {
      await db.narrative.where('runId').notEqual(runId).delete()
    },
  }
}

/** In-memory store, for tests and for running without IndexedDB. */
export function memoryNarrativeStore(): NarrativeStore & { records: Map<string, NarrativeRecord> } {
  const records = new Map<string, NarrativeRecord>()
  return {
    records,
    get: async (id) => records.get(id),
    list: async (runId) => [...records.values()].filter((r) => r.runId === runId),
    async put(record) {
      records.set(record.id, structuredClone(record))
    },
    async deleteRun(runId) {
      for (const [id, r] of records) if (r.runId === runId) records.delete(id)
    },
    async deleteOtherRuns(runId) {
      for (const [id, r] of records) if (r.runId !== runId) records.delete(id)
    },
  }
}
