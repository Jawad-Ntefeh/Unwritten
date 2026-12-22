import type { LifeChapter } from './chapters'
import type { Rarity } from './rarity'
import type { CoreStat, SkillCategory } from './state'

/**
 * Every number behind stat growth, in one place. Tune here, then run the
 * [BALANCE] window (#debug) and the 500-life pacing test (src/balance/pacing/).
 *
 * Scale: an ordinary adult has about 10 in a stat, a trained professional 20,
 * an elite 30, a legend 45 or more.
 */

/** Progress units in one stat point (growth is tracked in fractions of a point). */
export const STAT_UNIT = 10_000

/** No stat ever goes past this, whatever raises it. */
export const STAT_HARD_MAX = 65

/** Hidden potential at birth: dice + flat, so 2d7 + 16 gives 18 to 30 (average 24). */
export const POTENTIAL_ROLL = { dice: 2, sides: 7, plus: 16 } as const

/** Potential added at birth to the stats an Innate Talent touches, by its rarity. */
export const TALENT_POTENTIAL_SHIFT: Readonly<Record<Rarity, number>> = {
  Common: 1,
  Uncommon: 2,
  Rare: 3,
  Epic: 4,
  Legendary: 5,
  Mythic: 6,
  Unwritten: 6,
}

/** A newborn starts at this share of potential (percent, rolled per stat). */
export const BIRTH_SHARE_PERCENT: readonly [number, number] = [8, 14]

/** Most a stat can be at each age, as a percent of potential. */
export const AGE_CAP_PERCENT: Readonly<Record<LifeChapter, number>> = {
  Childhood: 35,
  Youth: 75,
  Prime: 100,
  Decline: 100,
  Twilight: 100,
}

/** Body and Agility as used in play, as a percent of their raw value: they wane in old age. */
export const PHYSICAL_AGE_PERCENT: Readonly<Record<LifeChapter, number>> = {
  Childhood: 100,
  Youth: 100,
  Prime: 100,
  Decline: 92,
  Twilight: 80,
}

/** Stats that keep growing well in old age. */
export const MENTAL_STATS: readonly CoreStat[] = ['Mind', 'Spirit']

/** Speed of stat growth by age, in percent. Youth grows fastest. */
export const AGE_GROWTH_PERCENT: Readonly<Record<LifeChapter, number>> = {
  Childhood: 100,
  Youth: 110,
  Prime: 100,
  Decline: 50,
  Twilight: 25,
}

/** Mind and Spirit slow down far less with age. */
export const MENTAL_AGE_GROWTH_PERCENT: Readonly<Record<LifeChapter, number>> = {
  Childhood: 100,
  Youth: 110,
  Prime: 100,
  Decline: 90,
  Twilight: 70,
}

/**
 * Training: progress units per hour at the very start (far from the cap).
 * gain = rate * age growth * talent/title multipliers * (1 - current / cap)^2 * fatigue
 */
export const TRAIN_UNITS_PER_HOUR = 500

/** Each hour of training costs this percent of max Stamina (Body, Agility) or Focus (the rest). */
export const TRAIN_POOL_COST_PERCENT = 30
export const STAMINA_TRAINED_STATS: readonly CoreStat[] = ['Body', 'Agility']
/**
 * Each hour of skill practice costs this percent of max Stamina or Focus
 * (the pool of the stat its level-ups raise, see LEVEL_UP_STAT).
 */
export const PRACTICE_POOL_COST_PERCENT = 20

/**
 * Fatigue, per thing trained. Each hour trained adds FATIGUE_PER_HOUR; every
 * hour (training or not) removes FATIGUE_RECOVERY_PER_HOUR. Gains are scaled
 * by FATIGUE_HALF / (FATIGUE_HALF + fatigue): at FATIGUE_HALF, half as much.
 */
export const FATIGUE_PER_HOUR = 6
export const FATIGUE_RECOVERY_PER_HOUR = 2
export const FATIGUE_HALF = 48
/** Fatigue stops rising here: training without rest settles at a third of fresh gains. */
export const FATIGUE_MAX = 96

/** Hints say age is holding a stat back once it reaches this percent of its age cap. */
export const AGE_CAP_NEAR_PERCENT = 85

/**
 * Natural growth: every season, each core stat drifts toward NATURAL_SHARE_PERCENT
 * of potential (capped by age), with the same diminishing returns. This is
 * how an untrained person becomes an ordinary adult of about 10.
 */
export const NATURAL_UNITS_PER_SEASON = 6_000
export const NATURAL_SHARE_PERCENT = 45

/** Which stat a skill's level-up can raise, by skill category. */
export const LEVEL_UP_STAT: Readonly<Record<SkillCategory, CoreStat>> = {
  combat: 'Body',
  arcane: 'Spirit',
  craft: 'Agility',
  gathering: 'Body',
  social: 'Presence',
  knowledge: 'Mind',
  survival: 'Agility',
}

/**
 * Stat points from a level-up, by the rarity rolled: [min, max]. Shrunk by the
 * same (1 - current / cap)^2 as all growth, and never past the age cap.
 */
export const LEVEL_UP_GAIN: Readonly<Record<Rarity, readonly [number, number]>> = {
  Common: [0, 1],
  Uncommon: [1, 1],
  Rare: [1, 2],
  Epic: [2, 2],
  Legendary: [2, 3],
  Mythic: [3, 3],
  Unwritten: [3, 3],
}

/** Potential raised by a level-up roll of this rarity (a breakthrough). */
export const LEVEL_UP_BREAKTHROUGH: Readonly<Record<Rarity, number>> = {
  Common: 0,
  Uncommon: 0,
  Rare: 0,
  Epic: 0,
  Legendary: 1,
  Mythic: 2,
  Unwritten: 2,
}

/** Potential every stat gains when fate lets go and the player becomes Unwritten. */
export const UNWRITTEN_BREAKTHROUGH = 2
