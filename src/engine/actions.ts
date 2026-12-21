import { z } from 'zod'

/**
 * Player (and debug) actions. Actions are plain data, so a run can be
 * replayed exactly from its seed and action history.
 */

export const TIME_LIMITS = {
  /** Scene speed: minutes. */
  scene: { min: 1, max: 240 },
  /** Daily speed: hours (up to one week). */
  daily: { min: 1, max: 168 },
  /** Time skip: years, at most this many in one action. */
  skipMaxYears: 10,
} as const

export const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('scene'), minutes: z.number().int() }),
  z.object({ type: z.literal('daily'), hours: z.number().int() }),
  z.object({ type: z.literal('skip'), seasons: z.number().int() }),
  /** Daily speed: train a core stat or world stat (by name or world stat id). */
  z.object({ type: z.literal('train'), target: z.string().min(1), hours: z.number().int() }),
  /** Daily speed: practise a known skill, or learn a learnable one. */
  z.object({ type: z.literal('practice'), skillId: z.string().min(1), hours: z.number().int() }),
  /** Developer tool: an extra Awakening roll (uses and updates skill pity). */
  z.object({ type: z.literal('debug/awaken') }),
  /** Developer tool: schedule a fated event that interrupts skips. */
  z.object({
    type: z.literal('debug/scheduleFated'),
    inDays: z.number().int().min(0),
    title: z.string().min(1).max(120),
  }),
])
export type Action = z.infer<typeof ActionSchema>
