import { clampToAgeCaps, rollPotential, talentStats } from './growth'
import { TALENT_POTENTIAL_SHIFT } from './growthConfig'
import { Rng } from './rng'
import { CORE_STATS, parseGameState, type GameState } from './state'

/**
 * Brings a save from an older rule set up to date, where that is possible.
 * Saves older than the oldest migration here stay outdated (they can only be
 * abandoned). Pure and deterministic: the same save always migrates the same way.
 */

/** Oldest save version that can still be migrated. */
export const OLDEST_MIGRATABLE_VERSION = 8

export interface LoadedState {
  state: GameState
  /** The version the save was written with, when it had to be migrated. */
  migratedFrom: number | null
}

type Json = Record<string, unknown>

/**
 * Version 8 -> 9: hidden potential and fatigue arrive. Each stat gets a
 * potential (rolled from the run's seed, shifted by the talent as at birth),
 * and any stat above what its age now allows is brought down to that cap.
 */
function from8(data: Json): GameState {
  const character = data.character as Json
  const rng = Rng.fromSeed(`${String(data.seed)}/migrate-9`)
  const stats = character.stats as Record<string, Json>
  for (const stat of CORE_STATS) {
    stats[stat] = { ...stats[stat], potential: rollPotential(rng), breakthrough: 0 }
  }
  const worldStats = character.worldStats as Record<string, Json>
  for (const id of Object.keys(worldStats).sort()) {
    worldStats[id] = { ...worldStats[id], potential: rollPotential(rng), breakthrough: 0 }
  }
  character.fatigue = {}
  data.migratedFrom = 8
  data.schemaVersion = 9
  const state = parseGameState(data)
  const talent = state.world.talents.find((t) => t.id === state.character.talentId)
  if (talent) {
    for (const s of talentStats(talent)) {
      state.character.stats[s].potential += TALENT_POTENTIAL_SHIFT[talent.rarity]
    }
  }
  const before = CORE_STATS.map(
    (s) => state.character.stats[s].base + state.character.stats[s].trained,
  )
  clampToAgeCaps(state)
  const lowered = CORE_STATS.filter(
    (s, i) => state.character.stats[s].base + state.character.stats[s].trained < before[i]!,
  )
  state.log.push({
    seq: state.nextLogSeq++,
    at: state.clock,
    kind: 'system',
    text:
      lowered.length > 0
        ? `[SYSTEM] The rules of growth have changed. ${lowered.join(', ')} ${lowered.length === 1 ? 'was' : 'were'} brought back to what your age allows.`
        : '[SYSTEM] The rules of growth have changed. Your stats are within what your age allows.',
  })
  return state
}

/** Parses a saved state, migrating it first if it was written by an older version. */
export function loadGameState(data: unknown): LoadedState {
  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion
  if (version === 8) {
    const copy = structuredClone(data) as Json
    return { state: from8(copy), migratedFrom: 8 }
  }
  return { state: parseGameState(data), migratedFrom: null }
}
