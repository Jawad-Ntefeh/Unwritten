import { z } from 'zod'
import { LIFE_CHAPTERS } from './chapters'
import { RARITIES } from './rarity'

/**
 * Geography, factions and NPCs. Static parts (regions, locations, routes,
 * factions, resources) belong to WorldRules; NPCs and reputation change
 * during a run and live in GameState.
 */

const CoreStatEnum = z.enum(['Body', 'Agility', 'Mind', 'Spirit', 'Presence', 'Luck'])
const SkillCategoryEnum = z.enum([
  'combat',
  'arcane',
  'craft',
  'gathering',
  'social',
  'knowledge',
  'survival',
])

/** Conditions that hide a route until met. Never shown to the player. */
export const RouteConditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stat'), stat: CoreStatEnum, min: z.number().int() }),
  z.object({ kind: z.literal('worldStat'), id: z.string().min(1), min: z.number().int() }),
  z.object({
    kind: z.literal('skillCategory'),
    category: SkillCategoryEnum,
    level: z.number().int().min(1),
  }),
  z.object({ kind: z.literal('title'), titleId: z.string().min(1) }),
  z.object({ kind: z.literal('reputation'), factionId: z.string().min(1), min: z.number().int() }),
  z.object({ kind: z.literal('chapter'), chapter: z.enum(LIFE_CHAPTERS) }),
  z.object({ kind: z.literal('visited'), locationId: z.string().min(1) }),
])
export type RouteCondition = z.infer<typeof RouteConditionSchema>

export const ResourceDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.string().min(1),
  rarity: z.enum(RARITIES),
})
export type ResourceDef = z.infer<typeof ResourceDefSchema>

export const FactionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  homeRegionId: z.string().min(1),
  /** Reputation at birth, -100..100. */
  startingReputation: z.number().int().min(-100).max(100),
})
export type Faction = z.infer<typeof FactionSchema>

export const RegionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  /** Controlling faction, if any. */
  factionId: z.string().nullable(),
  /** Enemy ids that roam this region. */
  enemies: z.array(z.string()),
})
export type Region = z.infer<typeof RegionSchema>

export const ResidentSlotSchema = z.object({
  role: z.string().min(1),
  factionId: z.string().nullable(),
  /** Youngest age for this role (an elder is not 20). Default 16. */
  minAge: z.number().int().min(0).optional(),
})

export const LocationSchema = z.object({
  id: z.string().min(1),
  regionId: z.string().min(1),
  name: z.string().min(1),
  kind: z.string().min(1),
  description: z.string(),
  /** 0 (safe) to 10 (deadly). */
  danger: z.number().int().min(0).max(10),
  /** Resource ids found here (gathered from Phase 5). */
  resources: z.array(z.string()),
  /** NPCs who live here at birth; a replacement arrives when one dies. */
  residents: z.array(ResidentSlotSchema),
  settlement: z.boolean(),
})
export type Location = z.infer<typeof LocationSchema>

export const RouteSchema = z.object({
  id: z.string().min(1),
  /** Routes can be walked both ways. */
  from: z.string().min(1),
  to: z.string().min(1),
  hours: z.number().int().min(1).max(240),
  danger: z.number().int().min(0).max(10),
  /** A hidden route: invisible and unusable until the condition is met. */
  condition: RouteConditionSchema.optional(),
})
export type Route = z.infer<typeof RouteSchema>

export const TravelEventDefSchema = z.object({
  id: z.string().min(1),
  weight: z.number().min(0),
  text: z.string().min(1),
  minDanger: z.number().int().min(0).max(10),
})
export type TravelEventDef = z.infer<typeof TravelEventDefSchema>

export const NpcMemorySchema = z.object({
  at: z.number().int(),
  kind: z.enum(['met', 'talked', 'rebuffed', 'recruited', 'parted']),
  text: z.string(),
})
export type NpcMemory = z.infer<typeof NpcMemorySchema>

export const NpcSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  factionId: z.string().nullable(),
  homeLocationId: z.string().min(1),
  /** Where the NPC is now (companions follow the player). */
  locationId: z.string().min(1),
  birthTime: z.number().int(),
  lifespanYears: z.number().int().min(1),
  alive: z.boolean(),
  deathTime: z.number().int().nullable(),
  /** Feeling toward the player, -100..100. */
  disposition: z.number().int().min(-100).max(100),
  /** When the player first met them. */
  metAt: z.number().int().nullable(),
  /** Most recent memories of the player, oldest first. */
  memories: z.array(NpcMemorySchema),
})
export type Npc = z.infer<typeof NpcSchema>
