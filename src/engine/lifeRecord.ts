import { z } from 'zod'
import { originDef, talentDef } from './character'
import { destinyOutcome, journal } from './destiny'
import { ageInYears } from './engine'
import { RaritySchema, type GameState } from './state'
import { formatDate } from './time'

/**
 * What the Book of Lives keeps of a finished life. Read-only memorial:
 * nothing here ever feeds back into a new run.
 */
export const LifeRecordSchema = z.object({
  runId: z.string(),
  seed: z.string(),
  world: z.object({ name: z.string(), genre: z.string() }),
  /** Who they were born as (the origin). */
  role: z.string(),
  talent: z.object({ name: z.string(), rarity: RaritySchema }),
  born: z.string(),
  died: z.string(),
  ageAtDeath: z.number().int().min(0),
  causeOfDeath: z.string(),
  endingType: z.enum(['Fulfilled', 'Bent', 'Broken', 'Unwritten', 'Unfinished']),
  /** Threads the player came to know, with how they ended. */
  threads: z.array(
    z.object({ title: z.string(), state: z.enum(['Pending', 'Fulfilled', 'Bent', 'Severed']) }),
  ),
  /** Threads that were woven but never found. */
  unfoundThreads: z.number().int().min(0),
  rarestFind: z.object({ rarity: RaritySchema, label: z.string() }).nullable(),
  titles: z.array(z.string()),
})
export type LifeRecord = z.infer<typeof LifeRecordSchema>

/** Builds the Book of Lives record of a life that has ended. */
export function lifeRecord(state: GameState): LifeRecord {
  if (state.life.alive) throw new Error('Only a finished life goes into the Book of Lives.')
  const { world } = state
  const talent = talentDef(world, state.character.talentId)
  const known = journal(state)
  return {
    runId: state.runId,
    seed: state.seed,
    world: { name: world.name, genre: world.genre },
    role: originDef(world, state.character.originId).name,
    talent: { name: talent.name, rarity: talent.rarity },
    born: formatDate(state.life.birthTime, world.calendar),
    died: formatDate(state.life.deathTime ?? state.clock, world.calendar),
    ageAtDeath: Math.max(0, Math.floor(ageInYears(state))),
    causeOfDeath: state.life.causeOfDeath ?? 'unknown',
    endingType: destinyOutcome(state).type,
    threads: known.map((t) => ({ title: t.title, state: t.state })),
    unfoundThreads: state.destiny.threads.length - known.length,
    rarestFind: state.rarestFind
      ? { rarity: state.rarestFind.rarity, label: state.rarestFind.label }
      : null,
    titles: state.character.titles.map((t) => world.titles.find((d) => d.id === t.defId)!.name),
  }
}
