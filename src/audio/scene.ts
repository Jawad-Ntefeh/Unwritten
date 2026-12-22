import type { GameState } from '../engine'
import type { AudioEvent, SoundId } from './events'
import type { Mood } from './music'

/** Enemies of this tier and above are bosses: their fights play the boss track. */
export const BOSS_TIER = 7

/** The music mood of a life on screen: sorrow after death, combat or boss in a fight. */
export function moodOf(state: GameState): Mood {
  if (!state.life.alive) return 'sorrow'
  const combat = state.combat
  if (!combat) return 'explore'
  const boss = combat.enemies.some(
    (e) => e.hp > 0 && (state.world.enemies.find((d) => d.id === e.defId)?.tier ?? 0) >= BOSS_TIER,
  )
  return boss ? 'boss' : 'combat'
}

/** The event that plays a sound (for the #debug sound board). */
export function eventFor(id: SoundId): AudioEvent {
  if (id.startsWith('rarity:')) {
    return {
      type: 'rarity',
      rarity: id.slice(7) as Extract<AudioEvent, { type: 'rarity' }>['rarity'],
    }
  }
  if (id.startsWith('fate:')) {
    return { type: 'fate', stage: id.slice(5) as Extract<AudioEvent, { type: 'fate' }>['stage'] }
  }
  return { type: id } as AudioEvent
}
