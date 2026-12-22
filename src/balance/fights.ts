import {
  applyAction,
  createRun,
  derivedStats,
  generateWorld,
  InvalidActionError,
  minutesPerYear,
  minutesPerSeason,
  Rng,
  TIME_LIMITS,
  seasonsPerYear,
  type GameState,
  type GenreTemplate,
  type WorldRules,
} from '../engine'
import { combatAction, fallbackAction, nextAction } from './bots'
import { percent, spread, type Spread } from './summary'

/**
 * One enemy against many people of the same age, for balance. Each fight
 * is a fresh life (its own seed, its own stats and talent), raised to the
 * chosen age either idly or by the adventurer bot, then thrown into the fight.
 */

export const UPBRINGINGS = ['idle', 'adventurer'] as const
export type Upbringing = (typeof UPBRINGINGS)[number]

export type FightOutcome = 'won' | 'fled' | 'died' | 'talked'

export interface FightSample {
  seed: string
  outcome: FightOutcome
  rounds: number
  /** HP left at the end, as a percentage of max HP (0 when dead). */
  hpLeft: number
}

export interface FightOptions {
  template: GenreTemplate
  /** The world is generated once from this seed; each fight is a new life in it. */
  worldSeed: string
  enemyId: string
  age: number
  fights: number
  upbringing: Upbringing
}

/** A copy of the world with no Fate Threads, so nothing interrupts growing up. */
function unfated(world: WorldRules): WorldRules {
  return { ...world, threads: [] }
}

function raise(state: GameState, years: number, upbringing: Upbringing, seed: string): GameState {
  const target = state.life.birthTime + years * minutesPerYear(state.world.calendar)
  if (upbringing === 'idle') {
    const maxSeasons = TIME_LIMITS.skipMaxYears * seasonsPerYear(state.world.calendar)
    while (state.life.alive && state.clock < target) {
      const seasons = Math.min(
        maxSeasons,
        Math.max(1, Math.floor((target - state.clock) / minutesPerSeason(state.world.calendar))),
      )
      state = applyAction(state, { type: 'skip', seasons }).state
    }
    return state
  }
  const bot = {
    policy: 'adventurer' as const,
    stance: 'follow' as const,
    rng: Rng.fromSeed(`${seed}/bot`),
    busySeasons: new Set<number>(),
  }
  let guard = 0
  while (state.life.alive && (state.clock < target || state.combat) && guard++ < 6000) {
    try {
      state = applyAction(state, nextAction(state, bot)).state
    } catch (err) {
      if (!(err instanceof InvalidActionError)) throw err
      state = applyAction(state, fallbackAction(state)).state
    }
  }
  return state
}

/** Fights one enemy; returns null if the person died before reaching the age. */
export function simulateFight(
  world: WorldRules,
  options: FightOptions,
  i: number,
): FightSample | null {
  const seed = `${options.worldSeed}-fight-${i + 1}`
  let state = createRun({ runId: `fight-${i}`, seed, world })
  state = raise(state, options.age, options.upbringing, seed)
  if (!state.life.alive) return null
  // Rested and whole before the fight.
  if (state.character.pools.hp < derivedStats(state).maxHp) {
    state = applyAction(state, { type: 'daily', hours: 72 }).state
  }
  state = applyAction(state, { type: 'debug/fight', enemyId: options.enemyId }).state
  let rounds = 0
  let last = ''
  while (state.life.alive && state.combat && rounds < 200) {
    const action = combatAction(state)
    try {
      state = applyAction(state, action).state
      last = action.type
    } catch (err) {
      if (!(err instanceof InvalidActionError)) throw err
      state = applyAction(state, { type: 'combat/defend' }).state
      last = 'combat/defend'
    }
    rounds += 1
  }
  const max = derivedStats(state).maxHp
  const outcome: FightOutcome = !state.life.alive
    ? 'died'
    : last === 'combat/flee'
      ? 'fled'
      : last === 'combat/talk'
        ? 'talked'
        : 'won'
  return {
    seed,
    outcome,
    rounds,
    hpLeft: state.life.alive ? Math.round((state.character.pools.hp * 100) / max) : 0,
  }
}

export interface FightSummary {
  fights: number
  diedBefore: number
  wonRate: number
  fledRate: number
  diedRate: number
  rounds: Spread
  hpLeft: Spread
}

export function fightWorld(options: Pick<FightOptions, 'template' | 'worldSeed'>): WorldRules {
  return unfated(generateWorld(options.template, options.worldSeed))
}

export function summarizeFights(samples: readonly (FightSample | null)[]): FightSummary {
  const done = samples.filter((s): s is FightSample => s !== null)
  const count = (o: FightOutcome) => done.filter((s) => s.outcome === o).length
  return {
    fights: done.length,
    diedBefore: samples.length - done.length,
    wonRate: percent(count('won') + count('talked'), done.length),
    fledRate: percent(count('fled'), done.length),
    diedRate: percent(count('died'), done.length),
    rounds: spread(done.map((s) => s.rounds)),
    hpLeft: spread(done.filter((s) => s.outcome !== 'died').map((s) => s.hpLeft)),
  }
}
