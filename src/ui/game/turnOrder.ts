import { effectiveStat, enemyDef, type GameState } from '../../engine'

export interface Turn {
  id: string
  name: string
  player: boolean
}

/**
 * Who acts in what order this round: everyone standing, by Agility, ties
 * to the player (the engine's rule in combat.ts). Only the order is shown,
 * never the numbers.
 */
export function turnOrder(state: GameState): Turn[] {
  const combat = state.combat
  if (!combat) return []
  const you = { id: 'you', name: 'You', player: true, agility: effectiveStat(state, 'Agility') }
  const foes = combat.enemies
    .filter((e) => e.hp > 0)
    .map((e) => ({
      id: e.uid,
      name: e.name,
      player: false,
      agility: enemyDef(state, e.defId).agility,
    }))
  return [you, ...foes]
    .sort((a, b) => b.agility - a.agility || Number(b.player) - Number(a.player))
    .map(({ id, name, player }) => ({ id, name, player }))
}

/** One or two letters for a small turn-order portrait. */
export function monogram(name: string): string {
  const words = name
    .replace(/^the\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
