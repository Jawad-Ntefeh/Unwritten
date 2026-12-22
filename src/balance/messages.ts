import type { FateStance, Policy } from './bots'
import type { FightSample, Upbringing } from './fights'
import type { PacingSample } from './pacing'
import type { LifeSample } from './simulate'

/** Messages between the balance window and its worker. Plain data only. */

export interface LivesJob {
  type: 'lives'
  id: number
  genreId: string
  baseSeed: string
  lives: number
  policy: Policy
  stance: FateStance
}

export interface FightsJob {
  type: 'fights'
  id: number
  genreId: string
  worldSeed: string
  enemyId: string
  age: number
  fights: number
  upbringing: Upbringing
}

export interface PacingJob {
  type: 'pacing'
  id: number
  genreId: string
  baseSeed: string
  lives: number
}

export type BalanceJob = LivesJob | FightsJob | PacingJob

export type BalanceReply =
  | { type: 'progress'; id: number; done: number; total: number }
  | { type: 'lives-done'; id: number; samples: LifeSample[] }
  | { type: 'fights-done'; id: number; samples: (FightSample | null)[] }
  | { type: 'pacing-done'; id: number; samples: PacingSample[] }
  | { type: 'error'; id: number; message: string }
