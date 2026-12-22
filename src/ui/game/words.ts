import { journal, type GameState } from '../../engine'

/** How an NPC feels about you, in words (the number stays hidden). */
export function feeling(disposition: number): string {
  if (disposition <= -50) return 'hostile'
  if (disposition < -10) return 'wary'
  if (disposition < 20) return 'neutral'
  if (disposition < 50) return 'friendly'
  return 'trusting'
}

/** Fate threads that ask for an answer now. */
export function pendingChoices(state: GameState) {
  return journal(state).filter((t) => t.choice)
}
