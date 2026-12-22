import {
  ageInYears,
  applyAction,
  createRun,
  destinyOutcome,
  generateWorld,
  InvalidActionError,
  rarityIndex,
  Rng,
  talentDef,
  type Action,
  type EndingType,
  type GenreTemplate,
  type GameState,
  type Rarity,
  type WorldRules,
} from '../engine'
import { fallbackAction, nextAction, type FateStance, type Policy } from './bots'

/**
 * Lives played by bots, for balance. Everything here is pure and
 * deterministic: the same options always give the same numbers.
 */

/** Safety net: a life that takes more actions than this is stopped and reported. */
export const MAX_ACTIONS_PER_LIFE = 6000

/**
 * Simulations keep only the end of the life log: no rule reads it, and copying
 * a long log on every action is most of a simulation's cost.
 */
export function trimLog(state: GameState): GameState {
  return state.log.length > 200 ? { ...state, log: state.log.slice(-50) } : state
}

export interface LifeSample {
  seed: string
  worldName: string
  origin: string
  talent: string
  talentRarity: Rarity
  /** False only if the safety net stopped the life. */
  ended: boolean
  ageAtDeath: number
  cause: string
  diedInCombat: boolean
  ending: EndingType
  threads: number
  fulfilled: number
  bent: number
  severed: number
  faded: number
  pending: number
  /** How each woven thread ended, as 'thread-id:State' joined by spaces. */
  threadStates: string
  unwritten: boolean
  rarestFind: Rarity | null
  skills: number
  maxSkillLevel: number
  titles: number
  awakened: boolean
  maxKnowledge: number
  bestCraft: Rarity | null
  gear: number
  companions: number
  fights: number
  fightsWon: number
  fightsFled: number
  injuries: number
  maxTierDefeated: number
  actions: number
  refused: number
}

export interface LifeOptions {
  world: WorldRules
  seed: string
  policy: Policy
  stance: FateStance
  maxActions?: number
}

/** Plays one whole life with a bot and measures it. */
export function simulateLife(options: LifeOptions): LifeSample {
  const max = options.maxActions ?? MAX_ACTIONS_PER_LIFE
  let state = createRun({ runId: `sim-${options.seed}`, seed: options.seed, world: options.world })
  const bot = {
    policy: options.policy,
    stance: options.stance,
    rng: Rng.fromSeed(`${options.seed}/bot`),
    busySeasons: new Set<number>(),
  }
  let fights = 0
  let won = 0
  let fled = 0
  let refused = 0
  let actions = 0
  let lastAction: Action | null = null
  while (state.life.alive && actions < max) {
    const before = state
    let action = nextAction(state, bot)
    try {
      state = applyAction(state, action).state
    } catch (err) {
      if (!(err instanceof InvalidActionError)) throw err
      refused += 1
      action = fallbackAction(state)
      state = applyAction(state, action).state
    }
    actions += 1
    state = trimLog(state)
    if (!before.combat && state.combat) fights += 1
    if (before.combat && !state.combat && state.life.alive) {
      if (action.type === 'combat/flee') fled += 1
      else won += 1
    }
    lastAction = action
  }
  const outcome = destinyOutcome(state)
  const talent = talentDef(state.world, state.character.talentId)
  const skillLevels = state.character.skills.map((s) => s.level)
  return {
    seed: options.seed,
    worldName: state.world.name,
    origin: state.character.originId,
    talent: talent.name,
    talentRarity: talent.rarity,
    ended: !state.life.alive,
    ageAtDeath: Math.floor(ageInYears(state)),
    cause: state.life.causeOfDeath ?? 'still alive',
    diedInCombat: !state.life.alive && (lastAction?.type.startsWith('combat/') ?? false),
    ending: outcome.type,
    threads: state.destiny.threads.length,
    fulfilled: outcome.fulfilled,
    bent: outcome.bent,
    severed: outcome.severed,
    faded: outcome.faded,
    pending: outcome.pending,
    threadStates: state.destiny.threads.map((t) => `${t.defId}:${t.state}`).join(' '),
    unwritten: state.destiny.unwritten,
    rarestFind: state.rarestFind?.rarity ?? null,
    skills: state.character.skills.length,
    maxSkillLevel: skillLevels.length ? Math.max(...skillLevels) : 0,
    titles: state.character.titles.length,
    awakened: state.character.awakened,
    maxKnowledge: Math.max(0, ...Object.values(state.knowledge).map((k) => k.level)),
    bestCraft: state.deeds.bestCraft,
    gear: state.gear.length,
    companions: state.companions.length,
    fights,
    fightsWon: won,
    fightsFled: fled,
    injuries: state.character.injuries.length,
    maxTierDefeated: state.deeds.maxTierDefeated,
    actions,
    refused,
  }
}

export interface BatchOptions {
  template: GenreTemplate
  baseSeed: string
  lives: number
  policy: Policy
  stance: FateStance
}

/** The seed of the i-th life of a batch; each life also gets its own world. */
export function batchSeed(baseSeed: string, i: number): string {
  return `${baseSeed}-${i + 1}`
}

/** Plays the i-th life of a batch (one call per life, so callers can report progress). */
export function simulateBatchLife(options: BatchOptions, i: number): LifeSample {
  const seed = batchSeed(options.baseSeed, i)
  return simulateLife({
    world: generateWorld(options.template, seed),
    seed,
    policy: options.policy,
    stance: options.stance,
  })
}

export function simulateBatch(options: BatchOptions): LifeSample[] {
  return Array.from({ length: options.lives }, (_, i) => simulateBatchLife(options, i))
}

export const rarityRank = (r: Rarity | null) => (r === null ? -1 : rarityIndex(r))
