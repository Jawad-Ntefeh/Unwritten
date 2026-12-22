import type { LifeChapter } from './chapters'
import {
  AGE_CAP_NEAR_PERCENT,
  AGE_CAP_PERCENT,
  AGE_GROWTH_PERCENT,
  BIRTH_SHARE_PERCENT,
  FATIGUE_HALF,
  FATIGUE_MAX,
  FATIGUE_PER_HOUR,
  FATIGUE_RECOVERY_PER_HOUR,
  LEVEL_UP_BREAKTHROUGH,
  LEVEL_UP_GAIN,
  LEVEL_UP_STAT,
  MENTAL_AGE_GROWTH_PERCENT,
  MENTAL_STATS,
  NATURAL_SHARE_PERCENT,
  NATURAL_UNITS_PER_SEASON,
  POTENTIAL_ROLL,
  STAMINA_TRAINED_STATS,
  STAT_HARD_MAX,
  STAT_UNIT,
  TALENT_POTENTIAL_SHIFT,
  TRAIN_POOL_COST_PERCENT,
  TRAIN_UNITS_PER_HOUR,
  UNWRITTEN_BREAKTHROUGH,
} from './growthConfig'
import { rollRarity } from './rarity'
import type { Rng } from './rng'
import {
  CORE_STATS,
  type CoreStat,
  type GameState,
  type Modifiers,
  type SkillCategory,
  type StatProgress,
  type TalentDef,
} from './state'

/**
 * Stat growth. Every stat has a hidden potential rolled at birth. Age caps
 * how much of it can be reached (Childhood 35%, Youth 75%, Prime 100%), and
 * growth slows as a stat nears its cap: gain = rate * (1 - current / cap)^2.
 * Training costs time and Stamina or Focus and tires; everyday life raises
 * stats a little each season, toward an ordinary adult's level. Every number
 * is in growthConfig.ts.
 */

export type GrowthTarget = { kind: 'core'; stat: CoreStat } | { kind: 'world'; id: string }

const coreTarget = (stat: CoreStat): GrowthTarget => ({ kind: 'core', stat })

export function progressOf(state: GameState, target: GrowthTarget): StatProgress {
  const p =
    target.kind === 'core'
      ? state.character.stats[target.stat]
      : state.character.worldStats[target.id]
  if (!p) throw new RangeError('Unknown stat')
  return p
}

export function fatigueKey(target: GrowthTarget): string {
  return target.kind === 'core' ? target.stat : `world:${target.id}`
}

// ---------------------------------------------------------------------------
// Birth

export function rollPotential(rng: Rng): number {
  let total = POTENTIAL_ROLL.plus
  for (let i = 0; i < POTENTIAL_ROLL.dice; i++) total += rng.int(1, POTENTIAL_ROLL.sides)
  return total
}

/** A newborn's stat: a small share of its potential. */
export function newbornStat(rng: Rng, potential: number): StatProgress {
  const share = rng.int(BIRTH_SHARE_PERCENT[0], BIRTH_SHARE_PERCENT[1])
  return {
    base: Math.max(1, Math.floor((potential * share) / 100)),
    trained: 0,
    xp: 0,
    potential,
    breakthrough: 0,
  }
}

/** Stats an Innate Talent touches: those it gives a bonus, a faster growth or potential to. */
export function talentStats(talent: TalentDef): CoreStat[] {
  const m = talent.modifiers
  return CORE_STATS.filter(
    (s) => m.stats?.[s] !== undefined || m.statGrowth?.[s] !== undefined || m.potential?.[s],
  )
}

/** Shifts the potential of the stats a talent touches, more for rarer talents. */
export function applyTalentPotential(stats: Record<CoreStat, StatProgress>, talent: TalentDef) {
  const shift = TALENT_POTENTIAL_SHIFT[talent.rarity]
  for (const s of talentStats(talent)) stats[s].potential += shift
}

/** The Luck a newborn will grow into, used for the talent roll at birth. */
export function innateLuck(potential: number): number {
  return Math.round((potential * NATURAL_SHARE_PERCENT) / 100)
}

// ---------------------------------------------------------------------------
// Potential and caps

function modifiers(state: GameState): Modifiers[] {
  const { world, character } = state
  const out: Modifiers[] = []
  const origin = world.origins.find((o) => o.id === character.originId)
  if (origin) out.push(origin.modifiers)
  const talent = world.talents.find((t) => t.id === character.talentId)
  if (talent) out.push(talent.modifiers)
  for (const t of character.titles) {
    const def = world.titles.find((d) => d.id === t.defId)
    if (def) out.push(def.modifiers)
  }
  return out
}

/** Potential as it stands now: the birth roll, breakthroughs and rare passives. */
export function effectivePotential(state: GameState, target: GrowthTarget): number {
  const p = progressOf(state, target)
  const passive =
    target.kind === 'core'
      ? modifiers(state).reduce((sum, m) => sum + (m.potential?.[target.stat] ?? 0), 0)
      : 0
  return Math.min(STAT_HARD_MAX, p.potential + p.breakthrough + passive)
}

/** Most a stat can be at this age, in progress units. */
export function ageCapUnits(state: GameState, target: GrowthTarget, chapter?: LifeChapter): number {
  const pct = AGE_CAP_PERCENT[chapter ?? state.life.chapter]
  return Math.floor((effectivePotential(state, target) * STAT_UNIT * pct) / 100)
}

export function currentUnits(p: StatProgress): number {
  return (p.base + p.trained) * STAT_UNIT + p.xp
}

/** Adds progress, turning whole units into points of the given kind. Never past `cap`. */
function addUnits(p: StatProgress, units: number, cap: number, kind: 'base' | 'trained'): number {
  const before = p.base + p.trained
  const room = Math.max(0, Math.min(cap, STAT_HARD_MAX * STAT_UNIT) - currentUnits(p))
  p.xp += Math.max(0, Math.min(units, room))
  while (p.xp >= STAT_UNIT) {
    p.xp -= STAT_UNIT
    p[kind] += 1
  }
  return p.base + p.trained - before
}

function ageGrowthPercent(state: GameState, target: GrowthTarget): number {
  const chapter = state.life.chapter
  return target.kind === 'core' && MENTAL_STATS.includes(target.stat)
    ? MENTAL_AGE_GROWTH_PERCENT[chapter]
    : AGE_GROWTH_PERCENT[chapter]
}

/** Talent, origin and title growth multipliers for a stat. */
function growthMultiplier(state: GameState, target: GrowthTarget): number {
  if (target.kind !== 'core') return 1
  return modifiers(state).reduce((m, mod) => m * (mod.statGrowth?.[target.stat] ?? 1), 1)
}

/** Diminishing returns: full speed far from the cap, a crawl close to it. */
export function diminish(units: number, current: number, cap: number): number {
  if (cap <= 0 || current >= cap) return 0
  const left = (cap - current) / cap
  return Math.floor(units * left * left)
}

// ---------------------------------------------------------------------------
// Training

/** Which pool training this target spends. */
export function trainingPool(target: GrowthTarget): 'stamina' | 'focus' {
  return target.kind === 'core' && STAMINA_TRAINED_STATS.includes(target.stat) ? 'stamina' : 'focus'
}

/** Practice draws on the pool of the stat the skill's level-ups raise. */
export function practicePool(category: SkillCategory): 'stamina' | 'focus' {
  return trainingPool(coreTarget(LEVEL_UP_STAT[category]))
}

/** Stamina or Focus one hour of effort costs, given the pool's maximum. */
export function hourCost(maxPool: number, percent = TRAIN_POOL_COST_PERCENT): number {
  return Math.max(1, Math.ceil((maxPool * percent) / 100))
}

/** Gain from one hour of training, in progress units, before it is applied. */
export function trainingHourUnits(state: GameState, target: GrowthTarget): number {
  const p = progressOf(state, target)
  const fatigue = state.character.fatigue[fatigueKey(target)] ?? 0
  const rate =
    (TRAIN_UNITS_PER_HOUR * ageGrowthPercent(state, target) * growthMultiplier(state, target)) / 100
  const tired = FATIGUE_HALF / (FATIGUE_HALF + fatigue)
  return diminish(rate * tired, currentUnits(p), ageCapUnits(state, target))
}

/** Applies one hour of training (the pool is already paid). Returns points gained. */
export function trainOneHour(state: GameState, target: GrowthTarget): number {
  const p = progressOf(state, target)
  const key = fatigueKey(target)
  const fatigue = state.character.fatigue[key] ?? 0
  const cap = ageCapUnits(state, target)
  const rate =
    (TRAIN_UNITS_PER_HOUR * ageGrowthPercent(state, target) * growthMultiplier(state, target)) / 100
  const units = diminish((rate * FATIGUE_HALF) / (FATIGUE_HALF + fatigue), currentUnits(p), cap)
  state.character.fatigue[key] = Math.min(FATIGUE_MAX, fatigue + FATIGUE_PER_HOUR)
  return addUnits(p, units, cap, 'trained')
}

/** Rest: fatigue fades a little every hour. */
export function recoverFatigue(state: GameState, hours: number): void {
  const f = state.character.fatigue
  for (const key of Object.keys(f)) {
    const left = f[key]! - FATIGUE_RECOVERY_PER_HOUR * hours
    if (left > 0) f[key] = left
    else delete f[key]
  }
}

// ---------------------------------------------------------------------------
// Natural growth, level-ups and breakthroughs

/** One season of everyday life: every core stat drifts toward an ordinary adult's level. */
export function naturalGrowthSeason(state: GameState): void {
  // Core stats only: world stats (magic and the like) grow only when trained.
  for (const stat of CORE_STATS) {
    const target = coreTarget(stat)
    const p = progressOf(state, target)
    const natural = Math.floor(
      (effectivePotential(state, target) * STAT_UNIT * NATURAL_SHARE_PERCENT) / 100,
    )
    const cap = Math.min(natural, ageCapUnits(state, target))
    const rate = (NATURAL_UNITS_PER_SEASON * ageGrowthPercent(state, target)) / 100
    addUnits(p, diminish(rate, currentUnits(p), cap), cap, 'base')
  }
}

export interface LevelUpGain {
  stat: CoreStat
  points: number
  breakthrough: number
}

/**
 * A skill level-up may raise its stat: the size is rolled on the rarity table.
 * Rare rolls can also raise the stat's potential (a breakthrough).
 */
export function levelUpGain(
  state: GameState,
  category: SkillCategory,
  luck: number,
  rng: Rng,
): LevelUpGain {
  const stat = LEVEL_UP_STAT[category]
  const roll = rollRarity(rng, { category: 'growth', luck })
  const [min, max] = LEVEL_UP_GAIN[roll.rarity]
  const target = coreTarget(stat)
  const p = progressOf(state, target)
  const breakthrough = LEVEL_UP_BREAKTHROUGH[roll.rarity]
  p.breakthrough += breakthrough
  const cap = ageCapUnits(state, target)
  // Like all growth, a level-up gives less the closer the stat is to its cap.
  const units = diminish(rng.int(min, max) * STAT_UNIT, currentUnits(p), cap)
  const points = addUnits(p, units, cap, 'base')
  return { stat, points, breakthrough }
}

/** Becoming Unwritten loosens every limit fate had set. */
export function unwrittenBreakthrough(state: GameState): void {
  for (const stat of CORE_STATS) state.character.stats[stat].breakthrough += UNWRITTEN_BREAKTHROUGH
}

/** Brings stats down to what the age allows (used when loading saves from older rules). */
export function clampToAgeCaps(state: GameState): void {
  const targets: GrowthTarget[] = [
    ...CORE_STATS.map(coreTarget),
    ...Object.keys(state.character.worldStats).map((id) => ({ kind: 'world' as const, id })),
  ]
  for (const target of targets) {
    const p = progressOf(state, target)
    const cap = Math.floor(ageCapUnits(state, target) / STAT_UNIT)
    let over = p.base + p.trained - cap
    if (over <= 0) continue
    const fromTrained = Math.min(p.trained, over)
    p.trained -= fromTrained
    over -= fromTrained
    p.base = Math.max(0, p.base - over)
    p.xp = 0
  }
}

// ---------------------------------------------------------------------------
// What the player may know

/** A stat's progress as a share of its potential, in percent (hidden from the player). */
export function potentialPercent(state: GameState, target: GrowthTarget): number {
  const pot = effectivePotential(state, target)
  return pot > 0
    ? Math.floor((currentUnits(progressOf(state, target)) * 100) / (pot * STAT_UNIT))
    : 0
}

/** The stat is close to what its age allows (it will crawl until it grows older). */
export function nearAgeCap(state: GameState, target: GrowthTarget): boolean {
  const cur = currentUnits(progressOf(state, target))
  return cur * 100 >= ageCapUnits(state, target) * AGE_CAP_NEAR_PERCENT
}

/** Words for why a session of training gave so little (null when it went well). */
export function trainingNote(state: GameState, target: GrowthTarget): string | null {
  if (nearAgeCap(state, target) && AGE_CAP_PERCENT[state.life.chapter] < 100) {
    return 'Your years hold you back; time will open more.'
  }
  if ((state.character.fatigue[fatigueKey(target)] ?? 0) >= FATIGUE_HALF) {
    return 'You are worn out from the same drills; rest would help.'
  }
  return null
}

/** A hint about a stat's growth, in words only. Never shows potential or caps. */
export function statHint(state: GameState, stat: CoreStat): string {
  const target = coreTarget(stat)
  const pct = potentialPercent(state, target)
  const body = stat === 'Body' || stat === 'Agility'
  if (pct >= 99)
    return body
      ? 'Your body has reached its limit.'
      : `Your ${stat.toLowerCase()} has reached its limit.`
  if (nearAgeCap(state, target) && AGE_CAP_PERCENT[state.life.chapter] < 100) {
    return 'You have grown as far as your years allow. Time will open more.'
  }
  if (pct < 40) return 'You feel you have barely begun.'
  if (pct < 70) return 'There is far more in you yet.'
  if (pct < 90) return 'You are nearing the height of what you can be.'
  return 'Only a sliver of growth remains.'
}
