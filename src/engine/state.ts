import { z } from 'zod'
import { LIFE_CHAPTERS } from './chapters'
import { STREAM_NAMES } from './rng'

/**
 * Game state types. Each type is defined once as a Zod schema, so saves
 * loaded from IndexedDB are validated against exactly what the engine uses.
 */

export const SAVE_SCHEMA_VERSION = 1

const uint32 = z.number().int().min(0).max(0xffffffff)
export const RngStateSchema = z.tuple([uint32, uint32, uint32, uint32])
export const RngStatesSchema = z.partialRecord(z.enum(STREAM_NAMES), RngStateSchema)

export const LifeChapterSchema = z.enum(LIFE_CHAPTERS)

export const CalendarSchema = z.object({
  daysPerSeason: z.number().int().min(1).max(365),
  seasonNames: z.array(z.string().min(1)).min(1).max(12),
  yearLabel: z.string().min(1),
})

export const SkipEventDefSchema = z.object({
  id: z.string().min(1),
  weight: z.number().min(0),
  text: z.string().min(1),
  /** Chapters in which this event can happen; all chapters if omitted. */
  chapters: z.array(LifeChapterSchema).optional(),
})
export type SkipEventDef = z.infer<typeof SkipEventDefSchema>

/** The rules of the world a run takes place in, copied into the save. */
export const WorldRulesSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  genre: z.string().min(1),
  calendar: CalendarSchema,
  /** Year in which runs in this world begin (the player's birth year). */
  startYear: z.number().int().min(0),
  /** Expected natural lifespan of the player's people, in years. */
  lifespanYears: z.number().min(10).max(2000),
  /** Event table rolled once per season during time skips. */
  skipEvents: z.array(SkipEventDefSchema),
})
export type WorldRules = z.infer<typeof WorldRulesSchema>

export const ScheduledEventSchema = z.object({
  id: z.number().int().min(0),
  at: z.number().int(),
  kind: z.enum(['fated', 'scheduled']),
  title: z.string().min(1),
  /** Interrupting events stop daily actions and time skips at their time. */
  interrupts: z.boolean(),
})
export type ScheduledEvent = z.infer<typeof ScheduledEventSchema>

export const LOG_KINDS = [
  'birth',
  'scene',
  'daily',
  'skip',
  'event',
  'fated',
  'chapter',
  'system',
] as const
export const LogEntrySchema = z.object({
  seq: z.number().int().min(0),
  at: z.number().int(),
  kind: z.enum(LOG_KINDS),
  text: z.string(),
})
export type LogEntry = z.infer<typeof LogEntrySchema>

export const GameStateSchema = z.object({
  schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
  runId: z.string().min(1),
  seed: z.string().min(1),
  world: WorldRulesSchema,
  rng: RngStatesSchema,
  /** Minutes since the start of year 0 of the world calendar. */
  clock: z.number().int().min(0),
  life: z.object({
    birthTime: z.number().int().min(0),
    chapter: LifeChapterSchema,
    alive: z.boolean(),
  }),
  /** Pending events, kept sorted by (at, id). */
  scheduled: z.array(ScheduledEventSchema),
  nextEventId: z.number().int().min(0),
  log: z.array(LogEntrySchema),
  nextLogSeq: z.number().int().min(0),
  actionCount: z.number().int().min(0),
})
export type GameState = z.infer<typeof GameStateSchema>

/** Validates unknown data (e.g. a loaded save). Throws a ZodError if invalid. */
export function parseGameState(data: unknown): GameState {
  return GameStateSchema.parse(data)
}
