import { die } from './body'
import type { StepContext } from './character'
import type { GameState } from './state'
import { minutesPerYear } from './time'

/**
 * Old age. From AGING_START (a fraction of the world's lifespan) each season
 * carries a chance of dying in your sleep, rising with every year past it.
 * Everyone dies eventually: by about 30 years past the start it is certain.
 */

/** Old-age deaths become possible at this fraction of the expected lifespan (9/10). */
export const AGING_START_NUM = 9
export const AGING_START_DEN = 10

/** Whole years of age at which old-age deaths begin in this world. */
export function agingStartYears(state: GameState): number {
  return Math.floor((state.world.lifespanYears * AGING_START_NUM) / AGING_START_DEN)
}

/** Chance (per thousand) of dying of old age this season. */
export function oldAgeDeathPerMille(state: GameState): number {
  const age = Math.floor(
    (state.clock - state.life.birthTime) / minutesPerYear(state.world.calendar),
  )
  const over = age - agingStartYears(state)
  if (over < 0) return 0
  return Math.min(1000, 4 + 6 * over + over * over)
}

/** Rolled once per season boundary, after NPCs and fate. Never during a fight. */
export function agingSeasonTick(ctx: StepContext): void {
  const { state } = ctx
  if (!state.life.alive || state.combat) return
  const perMille = oldAgeDeathPerMille(state)
  if (perMille === 0) return
  if (ctx.streams.get('aging').int(1, 1000) <= perMille) {
    die(ctx, 'of old age, in your sleep')
  }
}
