import {
  applyAction,
  CORE_STATS,
  createRun,
  currentUnits,
  effectivePotential,
  generateWorld,
  InvalidActionError,
  LIFE_CHAPTERS,
  Rng,
  STAT_UNIT,
  type CoreStat,
  type GameState,
  type GenreTemplate,
  type LifeChapter,
} from '../engine'
import { bestStat, fallbackAction, nextAction, type BotContext, type Policy } from './bots'
import { MAX_ACTIONS_PER_LIFE, trimLog } from './simulate'
import { percent, spread, type Spread } from './summary'

/**
 * Stat pacing: plays lives with a training bot and records, for each life
 * chapter, how far the stats got as a share of their hidden potential.
 */

export interface PacingSample {
  seed: string
  talentRarity: string
  /** The stat the bot trained (its best stat when it first trained). */
  focus: CoreStat
  /** Highest share of potential any stat reached during Childhood, in percent. */
  childhoodMax: number
  /** The focus stat's share of potential at the end of Youth (or at death), in percent. */
  youthEnd: number
  /** The focus stat's highest share of potential in Prime, in percent. */
  primePeak: number
  /** Highest share of potential in the whole life, any stat. */
  lifeMax: number
  /** Some stat went past the potential rolled at birth (only rare effects allow it). */
  exceeded: boolean
  /** The chapter the life ended in. */
  diedIn: LifeChapter
}

/** Share of potential, in percent, measured against the potential in effect now. */
function share(state: GameState, stat: CoreStat): number {
  const p = state.character.stats[stat]
  const pot = effectivePotential(state, { kind: 'core', stat })
  return Math.floor((currentUnits(p) * 1000) / (pot * STAT_UNIT)) / 10
}

export function simulatePacing(options: {
  template: GenreTemplate
  seed: string
  policy?: Policy
}): PacingSample {
  const world = { ...generateWorld(options.template, options.seed), threads: [] }
  let state = createRun({ runId: 'pacing', seed: options.seed, world })
  const bot: BotContext = {
    policy: options.policy ?? 'greedy',
    stance: 'follow',
    rng: Rng.fromSeed(`${options.seed}/bot`),
    busySeasons: new Set(),
  }
  const max: Record<LifeChapter, number> = {
    Childhood: 0,
    Youth: 0,
    Prime: 0,
    Decline: 0,
    Twilight: 0,
  }
  let youthEnd = 0
  let primePeak = 0
  let exceeded = false
  let actions = 0
  const watch = () => {
    const chapter = state.life.chapter
    for (const stat of CORE_STATS) {
      const s = share(state, stat)
      if (s > max[chapter]) max[chapter] = s
      const p = state.character.stats[stat]
      if (p.base + p.trained > p.potential) exceeded = true
    }
    const focus = bot.focus ?? bestStat(state)
    if (chapter === 'Youth') youthEnd = share(state, focus)
    if (chapter === 'Prime') primePeak = Math.max(primePeak, share(state, focus))
  }
  while (state.life.alive && actions++ < MAX_ACTIONS_PER_LIFE) {
    try {
      state = applyAction(state, nextAction(state, bot)).state
    } catch (err) {
      if (!(err instanceof InvalidActionError)) throw err
      state = applyAction(state, fallbackAction(state)).state
    }
    state = trimLog(state)
    watch()
  }
  const talent = state.world.talents.find((t) => t.id === state.character.talentId)!
  return {
    seed: options.seed,
    talentRarity: talent.rarity,
    focus: bot.focus ?? bestStat(state),
    childhoodMax: max.Childhood,
    youthEnd,
    primePeak,
    lifeMax: Math.max(...LIFE_CHAPTERS.map((c) => max[c])),
    exceeded,
    diedIn: state.life.chapter,
  }
}

export interface PacingSummary {
  lives: number
  childhoodMax: Spread
  youthEnd: Spread
  primePeak: Spread
  /** Lives whose Prime peak was 85 to 95% of potential. */
  peakInBandRate: number
  /** Lives whose focus stat reached its full potential in Prime. */
  reachedFullRate: number
  exceededRate: number
}

export function summarizePacing(samples: readonly PacingSample[]): PacingSummary {
  const n = samples.length
  const prime = samples.filter((s) => s.primePeak > 0)
  return {
    lives: n,
    childhoodMax: spread(samples.map((s) => s.childhoodMax)),
    youthEnd: spread(samples.map((s) => s.youthEnd)),
    primePeak: spread(prime.map((s) => s.primePeak)),
    peakInBandRate: percent(
      prime.filter((s) => s.primePeak >= 85 && s.primePeak <= 95).length,
      prime.length,
    ),
    reachedFullRate: percent(prime.filter((s) => s.primePeak >= 100).length, prime.length),
    exceededRate: percent(samples.filter((s) => s.exceeded).length, n),
  }
}
