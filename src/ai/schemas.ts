import { z } from 'zod'
import { CharacterLockSchema } from './art/lock'

/**
 * Reply shapes sent to the Story AI. Kept plain (objects, arrays, strings),
 * because structured output accepts only simple JSON Schema. Lengths are
 * asked for in the prompt and enforced afterwards by `clip`.
 */

export const WorldBibleReplySchema = z.object({
  premise: z.string(),
  history: z.string(),
  voice: z.string(),
  regions: z.array(z.object({ id: z.string(), description: z.string() })),
  factions: z.array(z.object({ id: z.string(), description: z.string() })),
})
export type WorldBibleReply = z.infer<typeof WorldBibleReplySchema>

export const PassageReplySchema = z.object({ passage: z.string() })
export const SummaryReplySchema = z.object({ summary: z.string() })
export const EndingReplySchema = z.object({
  title: z.string(),
  ending: z.string(),
  epitaph: z.string(),
})
export const PingReplySchema = z.object({ ok: z.boolean() })

/** The World Bible as stored: one per run, written once at birth. */
export const WorldBibleSchema = z.object({
  premise: z.string(),
  history: z.string(),
  voice: z.string(),
  /** Descriptions by region and faction id. Names always stay the engine's. */
  regions: z.record(z.string(), z.string()),
  factions: z.record(z.string(), z.string()),
  /**
   * The player's look, fixed at birth (docs/ART_BIBLE.md, Character lock).
   * Optional: bibles written by earlier versions have none, and art then
   * makes the same lock from the run id.
   */
  character: CharacterLockSchema.optional(),
})
export type WorldBible = z.infer<typeof WorldBibleSchema>

export const EndingSchema = z.object({
  title: z.string(),
  ending: z.string(),
  epitaph: z.string(),
})
export type Ending = z.infer<typeof EndingSchema>

export const LIMITS = {
  premise: 600,
  history: 900,
  voice: 300,
  description: 280,
  passage: 1000,
  summary: 1600,
  title: 60,
  ending: 1800,
  epitaph: 160,
} as const

/**
 * Cleans model text for display: drops control characters and markdown
 * emphasis, collapses whitespace and cuts overlong text at a sentence end.
 */
export function clip(text: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  let t = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  t = t
    .replace(/[*_#`]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return end > max / 2 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`
}
