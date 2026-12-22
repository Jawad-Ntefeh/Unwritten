import type { Rarity } from '../../engine'

/** Pips per tier (Common 1 ... Mythic 6); Unwritten has a glyph instead. */
export const PIPS: Readonly<Record<Rarity, number>> = {
  Common: 1,
  Uncommon: 2,
  Rare: 3,
  Epic: 4,
  Legendary: 5,
  Mythic: 6,
  Unwritten: 0,
}

/** Shown in place of pips for Unwritten. */
export const UNWRITTEN_GLYPH = '⟁'

/**
 * How long each tier's centred reveal plays before it can be dismissed
 * (docs/ART_BIBLE.md, Rarity). Epic leaves by itself; Legendary and up wait
 * for a click.
 */
export const REVEAL_MS = { Epic: 1200, Legendary: 2500, Mythic: 3500, Unwritten: 3500 } as const
