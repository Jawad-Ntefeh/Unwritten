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
  /** Daily speed: walk a visible route to a neighbouring location. */
  z.object({ type: z.literal('travel'), to: z.string().min(1) }),
  /** Scene speed: talk with someone at your location. */
  z.object({ type: z.literal('talk'), npcId: z.string().min(1) }),
  /** Scene speed: ask someone who trusts you to travel with you. */
  z.object({ type: z.literal('recruit'), npcId: z.string().min(1) }),
  /** Scene speed: send a companion home. */
  z.object({ type: z.literal('dismiss'), npcId: z.string().min(1) }),
  /** Daily speed: explore the current location in 4-hour blocks; danger may find you. */
  z.object({ type: z.literal('explore'), hours: z.number().int() }),
  /** Scene speed: use a consumable outside combat. */
  z.object({ type: z.literal('useItem'), itemId: z.string().min(1) }),
  /** Daily speed: gather one kind of material here, in 2-hour blocks. */
  z.object({ type: z.literal('gather'), kind: z.string().min(1), hours: z.number().int() }),
  /** Daily speed: study a field of knowledge at a settlement or library. */
  z.object({ type: z.literal('study'), fieldId: z.string().min(1), hours: z.number().int() }),
  /** Daily speed: craft a recipe; `inputs[i]` is the item used for slot i. */
  z.object({
    type: z.literal('craft'),
    recipeId: z.string().min(1),
    inputs: z.array(z.string().min(1)).max(8),
  }),
  /** Daily speed: refine a piece of gear with one ore. Can break it from +3. */
  z.object({ type: z.literal('refine'), gearUid: z.string().min(1), oreId: z.string().min(1) }),
  /** Scene speed: put on or take off gear. */
  z.object({ type: z.literal('equip'), gearUid: z.string().min(1) }),
  z.object({ type: z.literal('unequip'), slot: z.enum(['weapon', 'armor']) }),
  /** A manga chapter: take one of the current scene's choices (src/engine/saga.ts). */
  z.object({ type: z.literal('saga/choose'), optionId: z.string().min(1) }),
  /** Scene speed: answer a choice a Fate Thread put before you. */
  z.object({
    type: z.literal('fate/choose'),
    threadId: z.string().min(1),
    optionId: z.string().min(1),
  }),
  /** Combat: attack with a skill (null = basic Strike). */
  z.object({
    type: z.literal('combat/attack'),
    skillId: z.string().min(1).nullable(),
    target: z.string().min(1),
  }),
  z.object({ type: z.literal('combat/item'), itemId: z.string().min(1) }),
  z.object({ type: z.literal('combat/defend') }),
  z.object({ type: z.literal('combat/flee') }),
  z.object({ type: z.literal('combat/talk') }),
  z.object({ type: z.literal('combat/observe') }),
  /** Developer tool: start a fight with a given enemy. */
  z.object({ type: z.literal('debug/fight'), enemyId: z.string().min(1) }),
  /** Developer tool: add items to the inventory. */
  z.object({
    type: z.literal('debug/give'),
    itemId: z.string().min(1),
    qty: z.number().int().min(1).max(99),
  }),
  /** Developer tool: add knowledge levels to a field. */
  z.object({
    type: z.literal('debug/knowledge'),
    fieldId: z.string().min(1),
    levels: z.number().int().min(-10).max(10),
  }),
  /** Developer tool: add hidden defiance (negative to remove). */
  z.object({ type: z.literal('debug/defiance'), amount: z.number().int().min(-200).max(200) }),
  /** Developer tool: set current HP. */
  z.object({ type: z.literal('debug/setHp'), hp: z.number().int().min(1) }),
  /** Developer tool: change reputation with a faction. */
  z.object({
    type: z.literal('debug/reputation'),
    factionId: z.string().min(1),
    delta: z.number().int().min(-200).max(200),
  }),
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
