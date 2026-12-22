import { CHAPTER_PROFILES, chapterIndex } from './chapters'
import { fateLuckPenalty, unwrittenWeight } from './destiny'
import { injuryDef } from './injuries'
import { rarityAtLeast, rarityIndex, rollRarity, type Rarity } from './rarity'
import { RngStreams, type Rng } from './rng'
import {
  CORE_STATS,
  type Character,
  type CoreStat,
  type GameState,
  type LogEntry,
  type Modifiers,
  type SkillCategory,
  type SkillDef,
  type SkillState,
  type StatProgress,
  type OriginDef,
  type TalentDef,
  type TitleCondition,
  type TitleDef,
  type WorldRules,
} from './state'

/**
 * Character rules: stats, talent, skills, titles. Every number lives here.
 * Only + - * / and Math.floor/round are used on non-integers, so results are
 * identical in every browser.
 */

/** Stat XP per hour of training, before multipliers. */
export const STAT_XP_PER_HOUR = 5
/** Skill XP per hour of practice, before multipliers. */
export const SKILL_XP_PER_HOUR = 10
/** Most points any one stat can gain from training. */
export const TRAINED_CAP = 50
/** Stats affected by the body's age (chapter bodyFactor). */
export const PHYSICAL_STATS: readonly CoreStat[] = ['Body', 'Agility']
/** Rarer skills are slower to learn. */
export const SKILL_LEARN_RATE: Readonly<Record<Rarity, number>> = {
  Common: 1,
  Uncommon: 0.9,
  Rare: 0.8,
  Epic: 0.7,
  Legendary: 0.6,
  Mythic: 0.5,
  Unwritten: 0.5,
}

/** XP needed for the next trained point when `trained` points are already gained. */
export function statPointCost(trained: number): number {
  return 100 * (trained + 1)
}

/** XP needed to go from `level` to `level + 1`. */
export function skillXpToNext(level: number): number {
  return 100 * level * level
}

/** Shared by the engine's step; lets rules write to the life log. */
export interface StepContext {
  readonly state: GameState
  readonly streams: RngStreams
  log(kind: LogEntry['kind'], text: string, at?: number): void
}

export class RuleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RuleError'
  }
}

// ---------------------------------------------------------------------------
// Lookups

export function originDef(world: WorldRules, id: string): OriginDef {
  const def = world.origins.find((o) => o.id === id)
  if (!def) throw new RuleError(`Unknown origin: ${id}`)
  return def
}

/** The origin a seed gives in a world: the same roll createRun makes. */
export function rollOrigin(world: WorldRules, streams: RngStreams): OriginDef {
  const options = world.origins
    .filter((o) => o.weight > 0)
    .map((o) => ({ value: o, weight: o.weight }))
  if (options.length === 0) throw new RuleError('World has no origins')
  return streams.get('origin').weighted(options)
}

/** Preview of the origin a new life would get with this seed (for the world choice). */
export function previewOrigin(world: WorldRules, seed: string): OriginDef {
  return rollOrigin(world, new RngStreams(seed))
}

export function talentDef(world: WorldRules, id: string): TalentDef {
  const def = world.talents.find((t) => t.id === id)
  if (!def) throw new RuleError(`Unknown talent: ${id}`)
  return def
}

export function skillDef(world: WorldRules, id: string): SkillDef {
  const def = world.skills.find((s) => s.id === id)
  if (!def) throw new RuleError(`Unknown skill: ${id}`)
  return def
}

export function titleDef(world: WorldRules, id: string): TitleDef {
  const def = world.titles.find((t) => t.id === id)
  if (!def) throw new RuleError(`Unknown title: ${id}`)
  return def
}

/**
 * Picks a definition of the given rarity. If none exists, steps down one
 * rarity at a time (never up, so content gaps never inflate rewards).
 */
export function pickByRarity<T extends { rarity: Rarity }>(
  defs: readonly T[],
  rarity: Rarity,
  rng: Rng,
): T | undefined {
  for (let i = rarityIndex(rarity); i >= 0; i--) {
    const pool = defs.filter((d) => rarityIndex(d.rarity) === i)
    if (pool.length > 0) return rng.pick(pool)
  }
  return undefined
}

// ---------------------------------------------------------------------------
// Birth

/** Rolls 3 x d5 (3 to 15, average 9). */
function rollBaseStat(rng: Rng): number {
  return rng.int(1, 5) + rng.int(1, 5) + rng.int(1, 5)
}

/** Rolls a new character at birth: base stats, world stats and Innate Talent. */
export function createCharacter(world: WorldRules, streams: RngStreams) {
  const rng = streams.get('character')
  const stats = {} as Record<CoreStat, StatProgress>
  for (const stat of CORE_STATS) stats[stat] = { base: rollBaseStat(rng), trained: 0, xp: 0 }
  const worldStats: Record<string, StatProgress> = {}
  for (const ws of world.worldStats) {
    worldStats[ws.id] = { base: rng.int(ws.start[0], ws.start[1]), trained: 0, xp: 0 }
  }
  const roll = rollRarity(rng, { category: 'talent', luck: stats.Luck.base })
  const talent = pickByRarity(world.talents, roll.rarity, rng)
  if (!talent) throw new RuleError('World has no talents')
  const character: Character = {
    stats,
    worldStats,
    talentId: talent.id,
    originId: rollOrigin(world, streams).id,
    skills: [],
    titles: [],
    awakened: false,
    pools: { hp: 0, stamina: 0, focus: 0 },
    injuries: [],
  }
  return { character, talent }
}

// ---------------------------------------------------------------------------
// Derived values

/** Origin, talent and title modifiers currently in effect. */
export function activeModifiers(state: GameState): Modifiers[] {
  const { world, character } = state
  return [
    originDef(world, character.originId).modifiers,
    talentDef(world, character.talentId).modifiers,
    ...character.titles.map((t) => titleDef(world, t.defId).modifiers),
  ]
}

function flatBonus(state: GameState, stat: CoreStat): number {
  const mods = activeModifiers(state).reduce((sum, m) => sum + (m.stats?.[stat] ?? 0), 0)
  const injuries = state.character.injuries.reduce(
    (sum, i) => sum + (injuryDef(i.id).stats[stat] ?? 0),
    0,
  )
  const fate = stat === 'Luck' ? fateLuckPenalty(state) : 0
  return mods + injuries + fate
}

/** Stat as used by every rule: base + trained + bonuses, scaled by age for physical stats. */
export function effectiveStat(state: GameState, stat: CoreStat): number {
  const p = state.character.stats[stat]
  const raw = p.base + p.trained + flatBonus(state, stat)
  const factor = PHYSICAL_STATS.includes(stat) ? CHAPTER_PROFILES[state.life.chapter].bodyFactor : 1
  return Math.max(0, Math.round(raw * factor))
}

export function effectiveWorldStat(state: GameState, id: string): number {
  const p = state.character.worldStats[id]
  if (!p) throw new RuleError(`Unknown world stat: ${id}`)
  const bonus = activeModifiers(state).reduce((sum, m) => sum + (m.worldStats?.[id] ?? 0), 0)
  return Math.max(0, p.base + p.trained + bonus)
}

export interface DerivedStats {
  maxHp: number
  maxStamina: number
  maxFocus: number
}

export function derivedStats(state: GameState): DerivedStats {
  const s = (stat: CoreStat) => effectiveStat(state, stat)
  return {
    maxHp: 20 + 5 * s('Body') + 2 * s('Spirit'),
    maxStamina: 10 + 3 * s('Body') + 3 * s('Agility') + s('Spirit'),
    maxFocus: 10 + 4 * s('Mind') + 2 * s('Spirit') + s('Presence'),
  }
}

export function statGrowthMultiplier(state: GameState, stat: CoreStat | null): number {
  if (stat === null) return 1
  return activeModifiers(state).reduce((m, mod) => m * (mod.statGrowth?.[stat] ?? 1), 1)
}

export function skillGrowthMultiplier(state: GameState, category: SkillCategory): number {
  return activeModifiers(state).reduce((m, mod) => m * (mod.skillGrowth?.[category] ?? 1), 1)
}

export function noteFind(ctx: StepContext, rarity: Rarity, label: string): void {
  const current = ctx.state.rarestFind
  if (!current || rarityIndex(rarity) > rarityIndex(current.rarity)) {
    ctx.state.rarestFind = { rarity, label, at: ctx.state.clock }
  }
}

export function noteTalentFind(ctx: StepContext, talent: TalentDef): void {
  noteFind(ctx, talent.rarity, `Talent: ${talent.name}`)
}

// ---------------------------------------------------------------------------
// Training

export type TrainTarget = { kind: 'core'; stat: CoreStat } | { kind: 'world'; id: string }

/** Resolves a training target by core stat name or world stat id. */
export function resolveTrainTarget(world: WorldRules, target: string): TrainTarget {
  const core = CORE_STATS.find((s) => s === target)
  if (core) return { kind: 'core', stat: core }
  if (world.worldStats.some((w) => w.id === target)) return { kind: 'world', id: target }
  throw new RuleError(`Cannot train "${target}".`)
}

/** Applies training for the minutes actually spent. Returns trained points gained. */
export function trainStat(ctx: StepContext, target: TrainTarget, minutes: number): number {
  const { state } = ctx
  const progress =
    target.kind === 'core'
      ? state.character.stats[target.stat]
      : state.character.worldStats[target.id]
  if (!progress) throw new RuleError('Unknown training target')
  const name =
    target.kind === 'core'
      ? target.stat
      : (state.world.worldStats.find((w) => w.id === target.id)?.name ?? target.id)

  const growth = CHAPTER_PROFILES[state.life.chapter].growthRate
  const mult = statGrowthMultiplier(state, target.kind === 'core' ? target.stat : null)
  const xp = Math.floor((minutes / 60) * STAT_XP_PER_HOUR * growth * mult)

  let gained = 0
  if (progress.trained < TRAINED_CAP) {
    progress.xp += xp
    while (progress.trained < TRAINED_CAP && progress.xp >= statPointCost(progress.trained)) {
      progress.xp -= statPointCost(progress.trained)
      progress.trained += 1
      gained += 1
    }
    if (progress.trained >= TRAINED_CAP) progress.xp = 0
  }
  const hours = Math.floor(minutes / 60)
  ctx.log(
    'train',
    gained > 0
      ? `You train ${name} for ${hours} hours. ${name} +${gained}.`
      : `You train ${name} for ${hours} hours.`,
  )
  return gained
}

// ---------------------------------------------------------------------------
// Skills

export function findSkill(state: GameState, defId: string): SkillState | undefined {
  return state.character.skills.find((s) => s.defId === defId)
}

/** Adds a skill at level 1. */
export function learnSkill(ctx: StepContext, def: SkillDef, how: 'practice' | 'awakening'): void {
  ctx.state.character.skills.push({ defId: def.id, level: 1, xp: 0, acquiredAt: ctx.state.clock })
  noteFind(ctx, def.rarity, `Skill: ${def.name}`)
  if (how === 'practice') ctx.log('skill', `You learn ${def.name} [${def.rarity}].`)
}

/** Checks the skill is known, or can be learned by practising. */
export function canPractice(state: GameState, defId: string): boolean {
  if (findSkill(state, defId)) return true
  const def = state.world.skills.find((s) => s.id === defId)
  return !!def?.learnable
}

/** Practises a skill for the minutes actually spent; learns it first if needed. */
export function practiceSkill(ctx: StepContext, defId: string, minutes: number): void {
  const { state } = ctx
  let skill = findSkill(state, defId)
  if (!skill) {
    const def = skillDef(state.world, defId)
    if (!def.learnable) throw new RuleError(`${def.name} cannot be learned by practice.`)
    learnSkill(ctx, def, 'practice')
    skill = findSkill(state, defId)!
  }
  const def = skillDef(state.world, skill.defId)
  const growth = CHAPTER_PROFILES[state.life.chapter].growthRate
  const mult = skillGrowthMultiplier(state, def.category) * SKILL_LEARN_RATE[def.rarity]
  const xp = Math.floor((minutes / 60) * SKILL_XP_PER_HOUR * growth * mult)
  ctx.log('skill', `You practise ${def.name} for ${Math.floor(minutes / 60)} hours.`)
  addSkillXp(ctx, skill, xp)
}

export function addSkillXp(ctx: StepContext, skill: SkillState, xp: number): void {
  let def = skillDef(ctx.state.world, skill.defId)
  if (skill.level >= def.maxLevel) return
  skill.xp += xp
  while (skill.level < def.maxLevel && skill.xp >= skillXpToNext(skill.level)) {
    skill.xp -= skillXpToNext(skill.level)
    skill.level += 1
    ctx.log('skill', `${def.name} reaches level ${skill.level}.`)
    def = tryEvolve(ctx, skill, def)
  }
  if (skill.level >= def.maxLevel) skill.xp = 0
}

/** At a level milestone, evolves the skill if an evolution's hidden requirement is met. */
function tryEvolve(ctx: StepContext, skill: SkillState, def: SkillDef): SkillDef {
  const { state } = ctx
  const options = def.evolutions.filter(
    (e) =>
      e.atLevel === skill.level &&
      !findSkill(state, e.into) &&
      (!e.requires || effectiveStat(state, e.requires.stat) >= e.requires.min),
  )
  if (options.length === 0) return def
  const chosen = options.length === 1 ? options[0]! : ctx.streams.get('skills').pick(options)
  const next = skillDef(state.world, chosen.into)
  skill.defId = next.id
  ctx.log('skill', `[EVOLUTION] ${def.name} evolves into ${next.name} [${next.rarity}].`)
  noteFind(ctx, next.rarity, `Skill: ${next.name}`)
  return next
}

/**
 * Awakening: a rarity roll in the 'skill' category grants a new skill.
 * Happens once when Youth begins; soft pity carries over between rolls.
 */
export function awaken(ctx: StepContext): void {
  const { state } = ctx
  const rng = ctx.streams.get('skills')
  const roll = rollRarity(rng, {
    category: 'skill',
    luck: effectiveStat(state, 'Luck'),
    pity: state.pity.skill ?? 0,
    unwrittenWeight: unwrittenWeight(state),
  })
  state.pity.skill = roll.pity
  state.character.awakened = true
  const pool = state.world.skills.filter((s) => s.awakenable && !findSkill(state, s.id))
  const def = pickByRarity(pool, roll.rarity, rng)
  if (!def) {
    ctx.log('awakening', '[AWAKENING] Something stirs within you, then falls quiet.')
    return
  }
  learnSkill(ctx, def, 'awakening')
  ctx.log('awakening', `[AWAKENING] ${withArticle(def.rarity)} skill awakens: ${def.name}.`)
}

/** "A Rare", "An Epic". */
export function withArticle(word: string): string {
  return `${/^[AEIOU]/i.test(word) ? 'An' : 'A'} ${word}`
}

// ---------------------------------------------------------------------------
// Titles

export function titleConditionMet(state: GameState, c: TitleCondition): boolean {
  const skills = state.character.skills
  switch (c.kind) {
    case 'skillLevel':
      return skills.some(
        (s) =>
          s.level >= c.level &&
          (!c.category || skillDef(state.world, s.defId).category === c.category),
      )
    case 'chapter':
      return chapterIndex(state.life.chapter) >= chapterIndex(c.chapter)
    case 'statTrained':
      return state.character.stats[c.stat].trained >= c.points
    case 'skillRarity':
      return skills.some((s) => rarityAtLeast(skillDef(state.world, s.defId).rarity, c.rarity))
    case 'skillCount':
      return skills.length >= c.count
  }
}

/** Grants every title whose condition is now met. */
export function evaluateTitles(ctx: StepContext): void {
  const { state } = ctx
  for (const def of state.world.titles) {
    if (state.character.titles.some((t) => t.defId === def.id)) continue
    if (!titleConditionMet(state, def.condition)) continue
    state.character.titles.push({ defId: def.id, acquiredAt: state.clock })
    noteFind(ctx, def.rarity, `Title: ${def.name}`)
    ctx.log('title', `[TITLE] Earned: ${def.name} [${def.rarity}]. ${def.description}`)
  }
}

/** True if any known skill grants this combat passive. */
export function hasPassive(state: GameState, effect: string): boolean {
  return state.character.skills.some((s) => {
    const c = skillDef(state.world, s.defId).combat
    return c?.kind === 'passive' && c.effect === effect
  })
}
