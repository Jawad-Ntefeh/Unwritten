import { BookEntrySchema, type BookOfLivesEntry, type UnwrittenDB } from './db'

/**
 * Closes a finished life: writes its Book of Lives entry, then removes the
 * save, the story text, the pictures and the recordings, all in one transaction. A crash part-way leaves
 * either the dead life (closable again) or the entry, never both or neither.
 */
export async function closeLife(db: UnwrittenDB, entry: BookOfLivesEntry): Promise<number> {
  const checked = BookEntrySchema.parse(entry)
  return db.transaction(
    'rw',
    [db.runs, db.bookOfLives, db.narrative, db.art, db.voice],
    async () => {
      const current = await db.runs.get('current')
      if (!current || current.state.runId !== checked.runId) {
        throw new Error('That life is not the one in progress.')
      }
      if (current.state.life.alive) throw new Error('This life has not ended.')
      const record: BookOfLivesEntry = { ...checked }
      delete record.id
      const id = await db.bookOfLives.add(record)
      await db.runs.delete('current')
      await db.narrative.where('runId').equals(checked.runId).delete()
      await db.art.where('runId').equals(checked.runId).delete()
      await db.voice.where('runId').equals(checked.runId).delete()
      return id
    },
  )
}

/** Every recorded life, newest first. Entries that fail validation are skipped. */
export async function listBook(db: UnwrittenDB): Promise<BookOfLivesEntry[]> {
  const all = await db.bookOfLives.orderBy('endedAt').reverse().toArray()
  return all.flatMap((e) => {
    const parsed = BookEntrySchema.safeParse(e)
    return parsed.success ? [parsed.data] : []
  })
}
