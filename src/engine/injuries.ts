import type { CoreStat } from './state'

/**
 * Lasting injuries. A heavy hit can leave one; it lowers stats until it heals
 * (or forever, if `days` is null).
 */
export interface InjuryDef {
  id: string
  name: string
  stats: Partial<Record<CoreStat, number>>
  /** Days to heal; null = permanent. */
  days: number | null
  weight: number
}

export const INJURIES: readonly InjuryDef[] = [
  { id: 'concussion', name: 'Concussion', stats: { Mind: -2 }, days: 14, weight: 3 },
  { id: 'cracked-ribs', name: 'Cracked Ribs', stats: { Body: -2 }, days: 30, weight: 3 },
  { id: 'broken-arm', name: 'Broken Arm', stats: { Agility: -2, Body: -1 }, days: 60, weight: 2 },
  { id: 'deep-scar', name: 'Deep Scar', stats: { Presence: -1 }, days: null, weight: 2 },
  { id: 'lost-eye', name: 'Lost Eye', stats: { Agility: -2, Presence: -1 }, days: null, weight: 1 },
]

/** A hit that leaves HP at or below this percent of max can cause an injury. */
export const INJURY_HP_PERCENT = 25
/** Chance (percent) of an injury from such a hit. */
export const INJURY_CHANCE = 25

export function injuryDef(id: string): InjuryDef {
  const def = INJURIES.find((i) => i.id === id)
  if (!def) throw new RangeError(`Unknown injury: ${id}`)
  return def
}
