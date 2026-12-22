import type { Rng } from './rng'

/**
 * Rarity odds. All weights are integers out of ODDS_SCALE (100,000 = 100%), so
 * tables are exact and identical in every browser.
 *
 * Order of adjustments: base odds -> luck -> soft pity -> Unwritten weight ->
 * floor and ceiling (from knowledge or material rarity).
 */

export const RARITIES = [
  'Common',
  'Uncommon',
  'Rare',
  'Epic',
  'Legendary',
  'Mythic',
  'Unwritten',
] as const
export type Rarity = (typeof RARITIES)[number]
export type RarityTable = Record<Rarity, number>

export const ODDS_SCALE = 100_000

/** Common 60%, Uncommon 25%, Rare 10.5%, Epic 3.5%, Legendary 0.9%, Mythic 0.1%, Unwritten 0%. */
export const BASE_ODDS: Readonly<RarityTable> = {
  Common: 60_000,
  Uncommon: 25_000,
  Rare: 10_500,
  Epic: 3_500,
  Legendary: 900,
  Mythic: 100,
  Unwritten: 0,
}

export const ROLL_CATEGORIES = [
  'talent',
  'skill',
  'loot',
  'material',
  'craft',
  'event',
  'growth',
] as const
export type RollCategory = (typeof ROLL_CATEGORIES)[number]

/**
 * Soft pity: after `softStart` rolls in a row below Epic, each further roll
 * moves `stepWeight` from Common to Epic, Legendary and Mythic (in their base
 * proportions), up to `maxBonus`. Never a guarantee: at most ~14.5% Epic+.
 */
export interface PityRule {
  softStart: number
  stepWeight: number
  maxBonus: number
}

export const PITY_RULES: Readonly<Record<RollCategory, PityRule | null>> = {
  talent: null,
  skill: { softStart: 20, stepWeight: 250, maxBonus: 10_000 },
  loot: { softStart: 40, stepWeight: 150, maxBonus: 8_000 },
  material: { softStart: 40, stepWeight: 150, maxBonus: 8_000 },
  craft: { softStart: 30, stepWeight: 200, maxBonus: 8_000 },
  event: { softStart: 30, stepWeight: 200, maxBonus: 6_000 },
  /** Stat gains on level-up: no pity, so breakthroughs stay rare. */
  growth: null,
}

/** Luck nudge: each point of Luck away from 10 scales Uncommon..Mythic by 1.5%, within limits. */
export const LUCK_NEUTRAL = 10
export const LUCK_PERMILLE_PER_POINT = 15
export const LUCK_PERMILLE_MIN = -150
export const LUCK_PERMILLE_MAX = 300

export interface RarityRollOptions {
  category: RollCategory
  /** Effective Luck stat of the roller. Defaults to neutral. */
  luck?: number
  /** Rolls in a row below Epic for this category (soft pity counter). */
  pity?: number
  /** Lowest possible result (knowledge raises it). */
  floor?: Rarity
  /** Highest possible result (knowledge, or material rarity when crafting). */
  ceiling?: Rarity
  /** Weight for Unwritten. 0 unless the life is severed or through defiance acts. */
  unwrittenWeight?: number
}

export function rarityIndex(r: Rarity): number {
  return RARITIES.indexOf(r)
}

export function rarityAtLeast(r: Rarity, min: Rarity): boolean {
  return rarityIndex(r) >= rarityIndex(min)
}

export function maxRarity(a: Rarity, b: Rarity): Rarity {
  return rarityIndex(a) >= rarityIndex(b) ? a : b
}

const NON_COMMON: Rarity[] = ['Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic']
const EPIC_PLUS: Rarity[] = ['Epic', 'Legendary', 'Mythic']

export function luckPermille(luck: number): number {
  const raw = Math.round((luck - LUCK_NEUTRAL) * LUCK_PERMILLE_PER_POINT)
  return Math.min(LUCK_PERMILLE_MAX, Math.max(LUCK_PERMILLE_MIN, raw))
}

export function pityBonus(category: RollCategory, pity: number): number {
  const rule = PITY_RULES[category]
  if (!rule) return 0
  const excess = Math.floor(pity) - rule.softStart
  return excess > 0 ? Math.min(rule.maxBonus, excess * rule.stepWeight) : 0
}

/** The final odds for a roll, as integer weights summing to ODDS_SCALE. */
export function rarityTable(opts: RarityRollOptions): RarityTable {
  const w: RarityTable = { ...BASE_ODDS }

  // Luck
  const lp = luckPermille(opts.luck ?? LUCK_NEUTRAL)
  for (const r of NON_COMMON) w[r] = Math.round((w[r] * (1000 + lp)) / 1000)

  // Soft pity
  const bonus = pityBonus(opts.category, opts.pity ?? 0)
  if (bonus > 0) {
    const base = EPIC_PLUS.reduce((s, r) => s + w[r], 0)
    let given = 0
    for (const r of EPIC_PLUS) {
      const share = Math.floor((bonus * w[r]) / base)
      w[r] += share
      given += share
    }
    w.Epic += bonus - given
  }

  // Unwritten
  w.Unwritten = Math.max(0, Math.floor(opts.unwrittenWeight ?? 0))

  // Common takes whatever is left.
  const others = RARITIES.reduce((s, r) => (r === 'Common' ? s : s + w[r]), 0)
  w.Common = ODDS_SCALE - others
  if (w.Common < 0) throw new RangeError('rarityTable: odds exceed 100%')

  // Floor and ceiling fold weights into the boundary tier.
  const lo = rarityIndex(opts.floor ?? 'Common')
  const hi = rarityIndex(opts.ceiling ?? 'Unwritten')
  if (lo > hi) throw new RangeError('rarityTable: floor above ceiling')
  RARITIES.forEach((r, i) => {
    if (i < lo) {
      w[RARITIES[lo]!] += w[r]
      w[r] = 0
    } else if (i > hi) {
      w[RARITIES[hi]!] += w[r]
      w[r] = 0
    }
  })
  return w
}

export interface RarityRollResult {
  rarity: Rarity
  table: RarityTable
  /** Pity counter after this roll. */
  pity: number
}

/** Rolls a rarity. Uses exactly one draw from `rng`. */
export function rollRarity(rng: Rng, opts: RarityRollOptions): RarityRollResult {
  const table = rarityTable(opts)
  let r = rng.int(0, ODDS_SCALE - 1)
  let rarity: Rarity = 'Common'
  for (const tier of RARITIES) {
    if (r < table[tier]) {
      rarity = tier
      break
    }
    r -= table[tier]
  }
  const pity = rarityAtLeast(rarity, 'Epic') ? 0 : (opts.pity ?? 0) + 1
  return { rarity, table, pity }
}

/** Formats a weight as a percentage, e.g. 10500 -> "10.5%". */
export function formatOdds(weight: number): string {
  const pct = (weight * 100) / ODDS_SCALE
  return `${Number(pct.toFixed(3))}%`
}
