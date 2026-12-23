import { z } from 'zod'
import { LIFE_CHAPTERS } from './chapters'
import { RARITIES, ROLL_CATEGORIES } from './rarity'
import { STREAM_NAMES } from './rng'
import {
  FactionSchema,
  LocationSchema,
  NpcSchema,
  RegionSchema,
  ResourceDefSchema,
  RouteSchema,
  TravelEventDefSchema,
} from './worldTypes'

/**
 * Game state types. Each type is defined once as a Zod schema, so saves
 * loaded from IndexedDB are validated against exactly what the engine uses.
 */

/** Bump whenever GameState changes shape. Older saves cannot be continued. */
/**
 * Pending until resolved. Fulfilled: met inside its window; Bent: met early.
 * Severed: refused (or cut when the player becomes Unwritten). Faded: its
 * window closed unmet; time ran out rather than the player turning away.
 */
export const THREAD_STATES = ['Pending', 'Fulfilled', 'Bent', 'Severed', 'Faded'] as const
export type ThreadState = (typeof THREAD_STATES)[number]

export const SAVE_SCHEMA_VERSION = 10

const uint32 = z.number().int().min(0).max(0xffffffff)
export const RngStateSchema = z.tuple([uint32, uint32, uint32, uint32])
export const RngStatesSchema = z.partialRecord(z.enum(STREAM_NAMES), RngStateSchema)

export const LifeChapterSchema = z.enum(LIFE_CHAPTERS)
export const RaritySchema = z.enum(RARITIES)

export const CORE_STATS = ['Body', 'Agility', 'Mind', 'Spirit', 'Presence', 'Luck'] as const
export type CoreStat = (typeof CORE_STATS)[number]
export const CoreStatSchema = z.enum(CORE_STATS)

export const SKILL_CATEGORIES = [
  'combat',
  'arcane',
  'craft',
  'gathering',
  'social',
  'knowledge',
  'survival',
] as const
export type SkillCategory = (typeof SKILL_CATEGORIES)[number]
export const SkillCategorySchema = z.enum(SKILL_CATEGORIES)

/** Passive effects from talents and titles. */
export const ModifiersSchema = z.object({
  /** Flat bonus to core stats. */
  stats: z.partialRecord(CoreStatSchema, z.number().int()).optional(),
  /** Multiplier on stat training gains, e.g. 1.25. */
  statGrowth: z.partialRecord(CoreStatSchema, z.number().min(0)).optional(),
  /** Raises a stat's hidden potential while held: rare passives only (Epic and above). */
  potential: z.partialRecord(CoreStatSchema, z.number().int().min(0)).optional(),
  /** Multiplier on skill practice gains per category. */
  skillGrowth: z.partialRecord(SkillCategorySchema, z.number().min(0)).optional(),
  /** Flat bonus to world stats, by world stat id. */
  worldStats: z.record(z.string(), z.number().int()).optional(),
})
export type Modifiers = z.infer<typeof ModifiersSchema>

export const WorldStatDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  /** Inclusive range of the value rolled at birth. */
  start: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
})
export type WorldStatDef = z.infer<typeof WorldStatDefSchema>

export const TalentDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: RaritySchema,
  description: z.string(),
  modifiers: ModifiersSchema,
})
export type TalentDef = z.infer<typeof TalentDefSchema>

/** Passive combat effects a skill can grant. */
export const COMBAT_PASSIVES = ['lastStand', 'beastSpeech', 'keenEye'] as const

/** How a skill works in combat. Tags combine into combos and meet enemy weaknesses. */
export const SkillCombatSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('attack'),
    tags: z.array(z.string().min(1)).min(1),
    power: z.number().int().min(1),
    scaling: CoreStatSchema,
    stamina: z.number().int().min(0),
    focus: z.number().int().min(0),
  }),
  z.object({ kind: z.literal('passive'), effect: z.enum(COMBAT_PASSIVES) }),
])
export type SkillCombat = z.infer<typeof SkillCombatSchema>

/** Where and to whom the player is born. Rolled at birth; shown when picking a world. */
export const OriginDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  weight: z.number().min(0),
  modifiers: ModifiersSchema,
  /** Extra items at birth. */
  startingItems: z.array(z.object({ itemId: z.string().min(1), qty: z.number().int().min(1) })),
})
export type OriginDef = z.infer<typeof OriginDefSchema>

export const SkillDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: SkillCategorySchema,
  rarity: RaritySchema,
  description: z.string(),
  /** Can be learned from nothing by practising. */
  learnable: z.boolean(),
  /** Can be granted by an Awakening roll. */
  awakenable: z.boolean(),
  maxLevel: z.number().int().min(1).max(20),
  /** Evolutions at level milestones. Requirements are hidden from the player. */
  evolutions: z.array(
    z.object({
      atLevel: z.number().int().min(1),
      into: z.string().min(1),
      requires: z.object({ stat: CoreStatSchema, min: z.number().int() }).optional(),
    }),
  ),
  combat: SkillCombatSchema.optional(),
})
export type SkillDef = z.infer<typeof SkillDefSchema>

export const ItemDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: RaritySchema,
  kind: z.enum(['consumable', 'material', 'gear']),
  description: z.string(),
  /** For materials: what kind of material it is (herb, ore, wood, hide...). Recipes ask for kinds. */
  materialKind: z.string().min(1).optional(),
  /** For gear: the slot it goes in and what it adds. Each piece can be refined +1 to +10. */
  gear: z
    .object({
      slot: z.enum(['weapon', 'armor']),
      attack: z.number().int().min(0),
      defense: z.number().int().min(0),
    })
    .optional(),
  /** Consumable effects. */
  effect: z
    .object({
      heal: z.number().int().min(0).optional(),
      stamina: z.number().int().min(0).optional(),
      focus: z.number().int().min(0).optional(),
      /** Heals every injury that is not permanent. */
      cureInjuries: z.boolean().optional(),
      /** Used up automatically at death: you survive with this percent of max HP. */
      revivePercent: z.number().int().min(1).max(100).optional(),
    })
    .optional(),
})
export type ItemDef = z.infer<typeof ItemDefSchema>

export const EnemyDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  /** 1-10; an enemy appears where danger is at least tier - 1. Never scaled to the player. */
  tier: z.number().int().min(1).max(10),
  hp: z.number().int().min(1),
  attack: z.number().int().min(0),
  defense: z.number().int().min(0),
  agility: z.number().int().min(0),
  tags: z.array(z.string()),
  weak: z.array(z.string()),
  resist: z.array(z.string()),
  /** Can be talked down; `resolve` is how hard that is. */
  talkable: z.boolean(),
  resolve: z.number().int().min(0),
  special: z
    .object({
      name: z.string().min(1),
      power: z.number().int().min(0),
      chance: z.number().int().min(0).max(100),
    })
    .optional(),
  /** Percent chance to drop loot; the rarity is rolled on the loot table. */
  dropChance: z.number().int().min(0).max(100),
  drops: z.array(z.string()),
})
export type EnemyDef = z.infer<typeof EnemyDefSchema>

/** A field of knowledge, raised by study and by doing. */
export const KnowledgeDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  /** Material kinds this knowledge helps you gather. */
  kinds: z.array(z.string().min(1)),
  /** Skills that help with this field (the best one you have counts). */
  skills: z.array(z.string().min(1)),
})
export type KnowledgeDef = z.infer<typeof KnowledgeDefSchema>

export const RecipeDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  /** Knowledge field used for this recipe. */
  discipline: z.string().min(1),
  /** Knowledge level needed before the recipe appears. */
  minKnowledge: z.number().int().min(0).max(10),
  hours: z.number().int().min(1).max(24),
  /** Only at a settlement (a forge, a still, a workshop). */
  needsSettlement: z.boolean(),
  /** Material slots: each takes `qty` of one item whose material kind is in `kinds`. */
  slots: z
    .array(z.object({ kinds: z.array(z.string().min(1)).min(1), qty: z.number().int().min(1) }))
    .min(1),
  /** Possible results; the rarity roll picks among them. */
  outputs: z.array(z.string().min(1)).min(1),
})
export type RecipeDef = z.infer<typeof RecipeDefSchema>

/** What a Fate Thread asks of a life. `'*'` ids are resolved at birth. */
export const FateConditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('visitKind'), locationKind: z.string().min(1) }),
  z.object({
    kind: z.literal('skillLevel'),
    level: z.number().int().min(1),
    category: SkillCategorySchema.optional(),
  }),
  z.object({ kind: z.literal('reputation'), factionId: z.string().min(1), min: z.number().int() }),
  z.object({ kind: z.literal('defeatTier'), tier: z.number().int().min(1) }),
  z.object({ kind: z.literal('knowledge'), fieldId: z.string().min(1), level: z.number().int() }),
  z.object({ kind: z.literal('companions'), count: z.number().int().min(1) }),
  z.object({ kind: z.literal('craftRarity'), rarity: RaritySchema }),
])
export type FateCondition = z.infer<typeof FateConditionSchema>

export const FateChoiceOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  /** What the choice does to the thread: keep to it, leave it open, or cut it. */
  outcome: z.enum(['embrace', 'defer', 'refuse']),
  /** Hidden: how much this choice defies fate. */
  defiance: z.number().int().min(0),
  /** Hidden: tags that build the defiance pattern. */
  tags: z.array(z.string().min(1)),
  /** Text shown after choosing. */
  response: z.string().min(1),
})

/** A Fate Thread in a world's pool. 4 to 7 are woven into each life at birth. */
export const ThreadDefSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  /** Journal text once the thread is discovered. */
  journal: z.string().min(1),
  /** Logged when the thread's window opens. */
  omen: z.string().min(1),
  /** Age window as fractions of the lifespan, e.g. [0.15, 0.3]. */
  window: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
  condition: FateConditionSchema,
  choice: z
    .object({ prompt: z.string().min(1), options: z.array(FateChoiceOptionSchema).min(2).max(4) })
    .optional(),
  weight: z.number().int().min(1),
})
export type ThreadDef = z.infer<typeof ThreadDefSchema>

export const FATE_STAGES = ['None', 'Omens', 'Correction', 'Fracture', 'Severance'] as const
export type FateStage = (typeof FATE_STAGES)[number]

/** Two tags used on consecutive turns form a combo. Order does not matter. */
export const TagComboSchema = z.object({
  a: z.string().min(1),
  b: z.string().min(1),
  name: z.string().min(1),
})
export type TagCombo = z.infer<typeof TagComboSchema>

export const TitleConditionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('skillLevel'),
    level: z.number().int(),
    category: SkillCategorySchema.optional(),
  }),
  z.object({ kind: z.literal('chapter'), chapter: LifeChapterSchema }),
  z.object({ kind: z.literal('statTrained'), stat: CoreStatSchema, points: z.number().int() }),
  z.object({ kind: z.literal('skillRarity'), rarity: RaritySchema }),
  z.object({ kind: z.literal('skillCount'), count: z.number().int() }),
])
export type TitleCondition = z.infer<typeof TitleConditionSchema>

export const TitleDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: RaritySchema,
  description: z.string(),
  condition: TitleConditionSchema,
  modifiers: ModifiersSchema,
})
export type TitleDef = z.infer<typeof TitleDefSchema>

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
  /** 1 to 3 genre stats, e.g. Aether in a fantasy world. */
  worldStats: z.array(WorldStatDefSchema).min(1).max(3),
  talents: z.array(TalentDefSchema).min(1),
  origins: z.array(OriginDefSchema).min(1),
  skills: z.array(SkillDefSchema),
  titles: z.array(TitleDefSchema),
  regions: z.array(RegionSchema).min(1),
  locations: z.array(LocationSchema).min(1),
  routes: z.array(RouteSchema),
  factions: z.array(FactionSchema).min(3).max(6),
  resources: z.array(ResourceDefSchema),
  travelEvents: z.array(TravelEventDefSchema),
  items: z.array(ItemDefSchema),
  enemies: z.array(EnemyDefSchema),
  combos: z.array(TagComboSchema),
  knowledge: z.array(KnowledgeDefSchema),
  recipes: z.array(RecipeDefSchema),
  /** Location kinds where study goes twice as fast (libraries, cities). */
  studyBonusKinds: z.array(z.string().min(1)),
  /** Fate Thread pool for destinies in this world. */
  threads: z.array(ThreadDefSchema),
  /** Flavour lines logged as fate pressure builds, per stage. */
  omens: z.array(z.object({ stage: z.enum(FATE_STAGES), text: z.string().min(1) })),
  /** Items the player starts with. */
  startingItems: z.array(z.object({ itemId: z.string().min(1), qty: z.number().int().min(1) })),
  /** Where the player is born. */
  startLocationId: z.string().min(1),
  /** Whether NPCs can be recruited as companions in this world. */
  allowCompanions: z.boolean(),
  npcNames: z.object({
    given: z.array(z.string().min(1)).min(1),
    family: z.array(z.string().min(1)).min(1),
  }),
})
export type WorldRules = z.infer<typeof WorldRulesSchema>

export const ScheduledEventSchema = z.object({
  id: z.number().int().min(0),
  at: z.number().int(),
  kind: z.enum(['fated', 'scheduled']),
  title: z.string().min(1),
  /** Interrupting events stop daily actions and time skips at their time. */
  interrupts: z.boolean(),
  /** Set when the event opens the window of a Fate Thread */
  threadId: z.string().min(1).optional(),
})
export type ScheduledEvent = z.infer<typeof ScheduledEventSchema>

export const StatProgressSchema = z.object({
  /** Points from birth, everyday growth and level-ups. */
  base: z.number().int().min(0),
  /** Points gained by training. */
  trained: z.number().int().min(0),
  /** Progress toward the next point, in STAT_UNIT parts of a point. */
  xp: z.number().int().min(0),
  /** Hidden: the most this stat can grow to, rolled at birth. Never shown. */
  potential: z.number().int().min(1),
  /** Hidden: potential raised later by breakthroughs. */
  breakthrough: z.number().int().min(0),
})
export type StatProgress = z.infer<typeof StatProgressSchema>

export const SkillStateSchema = z.object({
  defId: z.string().min(1),
  level: z.number().int().min(1),
  xp: z.number().int().min(0),
  acquiredAt: z.number().int(),
})
export type SkillState = z.infer<typeof SkillStateSchema>

export const CharacterSchema = z.object({
  stats: z.record(CoreStatSchema, StatProgressSchema),
  worldStats: z.record(z.string(), StatProgressSchema),
  talentId: z.string().min(1),
  originId: z.string().min(1),
  skills: z.array(SkillStateSchema),
  titles: z.array(z.object({ defId: z.string().min(1), acquiredAt: z.number().int() })),
  awakened: z.boolean(),
  /** Hidden: training fatigue per stat (by stat name, or 'world:id'); fades with rest. */
  fatigue: z.record(z.string(), z.number().int().min(0)),
  /** Current HP, Stamina and Focus (maximums are derived from stats). */
  pools: z.object({
    hp: z.number().int().min(0),
    stamina: z.number().int().min(0),
    focus: z.number().int().min(0),
  }),
  injuries: z.array(
    z.object({
      id: z.string().min(1),
      at: z.number().int(),
      /** null = permanent. */
      healsAt: z.number().int().nullable(),
    }),
  ),
})
export type Character = z.infer<typeof CharacterSchema>

export const LOG_KINDS = [
  'birth',
  'scene',
  'daily',
  'skip',
  'event',
  'fated',
  'chapter',
  /** A manga chapter of the life: "Chapter 12: The Hunt" (src/engine/saga.ts). */
  'episode',
  'talent',
  'train',
  'skill',
  'awakening',
  'title',
  'travel',
  'discovery',
  'npc',
  'combat',
  'loot',
  'injury',
  'death',
  'destiny',
  'gather',
  'study',
  'craft',
  'system',
] as const
export const LogEntrySchema = z.object({
  seq: z.number().int().min(0),
  at: z.number().int(),
  kind: z.enum(LOG_KINDS),
  text: z.string(),
})
export type LogEntry = z.infer<typeof LogEntrySchema>

export const CombatEnemySchema = z.object({
  uid: z.string().min(1),
  defId: z.string().min(1),
  name: z.string().min(1),
  hp: z.number().int(),
  maxHp: z.number().int().min(1),
})

export const CombatStateSchema = z.object({
  enemies: z.array(CombatEnemySchema).min(1),
  round: z.number().int().min(1),
  /** Tags of the player's previous action, for combos. */
  lastTags: z.array(z.string()),
  defending: z.boolean(),
  /** Whether the player has observed the enemies (shows weaknesses). */
  observed: z.boolean(),
  /** A last-stand skill can save you once per fight. */
  lastStandUsed: z.boolean(),
  origin: z.enum(['travel', 'explore', 'gather', 'debug']),
  locationId: z.string().min(1),
})
export type CombatState = z.infer<typeof CombatStateSchema>

export const GameStateSchema = z.object({
  schemaVersion: z.literal(SAVE_SCHEMA_VERSION),
  runId: z.string().min(1),
  seed: z.string().min(1),
  /**
   * The save version this life was migrated from (null if it began under the
   * current rules). A migrated life cannot be rebuilt by replaying its actions.
   */
  migratedFrom: z.number().int().nullable(),
  world: WorldRulesSchema,
  rng: RngStatesSchema,
  /** Minutes since the start of year 0 of the world calendar. */
  clock: z.number().int().min(0),
  life: z.object({
    birthTime: z.number().int().min(0),
    chapter: LifeChapterSchema,
    alive: z.boolean(),
    deathTime: z.number().int().nullable(),
    causeOfDeath: z.string().nullable(),
  }),
  character: CharacterSchema,
  /** Soft pity counters: rolls in a row below Epic, per roll category. */
  pity: z.partialRecord(z.enum(ROLL_CATEGORIES), z.number().int().min(0)),
  /** Rarest thing found this life (for the Book of Lives). */
  rarestFind: z
    .object({ rarity: RaritySchema, label: z.string(), at: z.number().int() })
    .nullable(),
  location: z.object({
    current: z.string().min(1),
    /** Locations the player has been to. */
    visited: z.array(z.string()),
    /** Locations the player knows exist (visited or seen on a route from a visited place). */
    known: z.array(z.string()),
  }),
  /** Hidden routes whose condition has been met (announced once). */
  revealedRoutes: z.array(z.string()),
  npcs: z.array(NpcSchema),
  nextNpcId: z.number().int().min(0),
  /** Reputation per faction id, -100..100. */
  reputation: z.record(z.string(), z.number().int().min(-100).max(100)),
  /** NPC ids travelling with the player. */
  companions: z.array(z.string()),
  inventory: z.array(z.object({ itemId: z.string().min(1), qty: z.number().int().min(1) })),
  /** Gear pieces carried, each with its own refine level. */
  gear: z.array(
    z.object({
      uid: z.string().min(1),
      itemId: z.string().min(1),
      refine: z.number().int().min(0).max(10),
    }),
  ),
  equipped: z.object({ weapon: z.string().nullable(), armor: z.string().nullable() }),
  nextGearId: z.number().int().min(0),
  /** Knowledge level and progress per field id. */
  knowledge: z.record(
    z.string(),
    z.object({ level: z.number().int().min(0).max(10), xp: z.number().int().min(0) }),
  ),
  /** Hidden: the life's destiny. Only discovered threads are ever shown. */
  destiny: z.object({
    threads: z.array(
      z.object({
        defId: z.string().min(1),
        state: z.enum(THREAD_STATES),
        discovered: z.boolean(),
        opensAt: z.number().int(),
        closesAt: z.number().int(),
        /** The condition with any '*' resolved. */
        condition: FateConditionSchema,
        /** null = no choice; 'pending' = waiting for an answer; else the option chosen. */
        choice: z.string().nullable(),
        resolvedAt: z.number().int().nullable(),
      }),
    ),
    defiance: z.number().int().min(0),
    pattern: z.record(z.string(), z.number().int().min(0)),
    stage: z.enum(FATE_STAGES),
    unwritten: z.boolean(),
  }),
  /** Deeds that Fate Threads can ask for. */
  deeds: z.object({
    maxTierDefeated: z.number().int().min(0),
    bestCraft: RaritySchema.nullable(),
  }),
  /** The fight in progress, if any. While set, only combat actions are allowed. */
  combat: CombatStateSchema.nullable(),
  /** Pending events, kept sorted by (at, id). */
  scheduled: z.array(ScheduledEventSchema),
  nextEventId: z.number().int().min(0),
  log: z.array(LogEntrySchema),
  nextLogSeq: z.number().int().min(0),
  actionCount: z.number().int().min(0),
  /** The life told as manga chapters (src/engine/saga.ts): how many have been told. */
  saga: z.object({ episode: z.number().int().min(0) }),
})
export type GameState = z.infer<typeof GameStateSchema>

export class OutdatedSaveError extends Error {
  readonly version: unknown
  constructor(version: unknown) {
    super(`This life was saved by an older version of the game (save format ${String(version)}).`)
    this.name = 'OutdatedSaveError'
    this.version = version
  }
}

/**
 * Validates unknown data (e.g. a loaded save). Throws OutdatedSaveError for
 * saves from an older format, or a ZodError if invalid.
 */
export function parseGameState(data: unknown): GameState {
  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion
  if (typeof version === 'number' && version < SAVE_SCHEMA_VERSION) {
    throw new OutdatedSaveError(version)
  }
  return GameStateSchema.parse(data)
}
