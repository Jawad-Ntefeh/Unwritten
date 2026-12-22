import type { VoiceCache, VoiceRecord } from '../ai/voice/types'
import type { UnwrittenDB } from './db'

/** Voice AI recordings in IndexedDB, kept per run and removed when the life is closed. */
export function dexieVoiceCache(db: UnwrittenDB): VoiceCache & {
  deleteOtherRuns(runId: string): Promise<void>
} {
  return {
    get: (id) => db.voice.get(id),
    async put(record: VoiceRecord) {
      await db.voice.put(record)
    },
    async deleteOtherRuns(runId) {
      await db.voice.where('runId').notEqual(runId).delete()
    },
  }
}

/** In-memory cache, for tests and for browsers without IndexedDB. */
export function memoryVoiceCache(): VoiceCache & { records: Map<string, VoiceRecord> } {
  const records = new Map<string, VoiceRecord>()
  return {
    records,
    get: async (id) => records.get(id),
    async put(record) {
      records.set(record.id, record)
    },
  }
}
