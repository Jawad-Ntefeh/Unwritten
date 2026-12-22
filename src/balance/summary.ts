import { RARITIES, type EndingType, type Rarity, type ThreadState } from '../engine'
import type { LifeSample } from './simulate'

/** Numbers that sum up a batch of simulated lives. */

export interface Spread {
  min: number
  p10: number
  median: number
  p90: number
  max: number
  mean: number
}

/** Nearest-rank percentiles; `mean` is rounded to one decimal. */
export function spread(values: readonly number[]): Spread {
  if (values.length === 0) return { min: 0, p10: 0, median: 0, p90: 0, max: 0, mean: 0 }
  const sorted = [...values].sort((a, b) => a - b)
  const at = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor((p * sorted.length) / 100))]!
  const sum = sorted.reduce((s, v) => s + v, 0)
  return {
    min: sorted[0]!,
    p10: at(10),
    median: at(50),
    p90: at(90),
    max: sorted[sorted.length - 1]!,
    mean: Math.round((sum * 10) / sorted.length) / 10,
  }
}

/** How often each value appears, as counts. */
export function histogram<K extends string>(values: readonly K[]): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {}
  for (const v of values) out[v] = (out[v] ?? 0) + 1
  return out
}

export function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part * 1000) / whole) / 10
}

export interface BatchSummary {
  lives: number
  unfinished: number
  age: Spread
  /** Share of lives that reached age 30. */
  pastThirtyRate: number
  combatDeathRate: number
  causes: Partial<Record<string, number>>
  endings: Partial<Record<EndingType, number>>
  threadsFulfilledRate: number
  threadsBentRate: number
  threadsSeveredRate: number
  threadsFadedRate: number
  /** Per thread: how often it was woven, and how it ended. */
  byThread: Record<string, Partial<Record<ThreadState, number>> & { woven: number }>
  unwrittenRate: number
  rarestFind: Partial<Record<Rarity | 'none', number>>
  talentRarity: Partial<Record<Rarity, number>>
  skills: Spread
  maxSkillLevel: Spread
  titles: Spread
  awakenedRate: number
  fights: Spread
  fightWinRate: number
  fleeRate: number
  actions: Spread
  refusedRate: number
}

function threadBreakdown(samples: readonly LifeSample[]): BatchSummary['byThread'] {
  const out: BatchSummary['byThread'] = {}
  for (const sample of samples) {
    for (const pair of sample.threadStates.split(' ').filter(Boolean)) {
      const [id, st] = pair.split(':') as [string, ThreadState]
      const row = (out[id] ??= { woven: 0 })
      row.woven += 1
      row[st] = (row[st] ?? 0) + 1
    }
  }
  return out
}

export function summarize(samples: readonly LifeSample[]): BatchSummary {
  const n = samples.length
  const threads = samples.reduce((s, x) => s + x.threads, 0)
  const sum = (f: (x: LifeSample) => number) => samples.reduce((s, x) => s + f(x), 0)
  const fights = sum((x) => x.fights)
  const actions = sum((x) => x.actions)
  // Causes group better without the place and details ("killed by Wolf near X" -> "killed by Wolf").
  const cause = (c: string) =>
    c
      .split(',')[0]!
      .replace(/ near .*$/, '')
      .trim()
  return {
    lives: n,
    unfinished: samples.filter((x) => !x.ended).length,
    age: spread(samples.map((x) => x.ageAtDeath)),
    pastThirtyRate: percent(samples.filter((x) => x.ageAtDeath >= 30).length, n),
    combatDeathRate: percent(samples.filter((x) => x.diedInCombat).length, n),
    causes: histogram(samples.map((x) => cause(x.cause))),
    endings: histogram(samples.map((x) => x.ending)),
    threadsFulfilledRate: percent(
      sum((x) => x.fulfilled),
      threads,
    ),
    threadsBentRate: percent(
      sum((x) => x.bent),
      threads,
    ),
    threadsSeveredRate: percent(
      sum((x) => x.severed),
      threads,
    ),
    threadsFadedRate: percent(
      sum((x) => x.faded),
      threads,
    ),
    byThread: threadBreakdown(samples),
    unwrittenRate: percent(samples.filter((x) => x.unwritten).length, n),
    rarestFind: histogram(samples.map((x) => x.rarestFind ?? 'none')),
    talentRarity: histogram(samples.map((x) => x.talentRarity)),
    skills: spread(samples.map((x) => x.skills)),
    maxSkillLevel: spread(samples.map((x) => x.maxSkillLevel)),
    titles: spread(samples.map((x) => x.titles)),
    awakenedRate: percent(samples.filter((x) => x.awakened).length, n),
    fights: spread(samples.map((x) => x.fights)),
    fightWinRate: percent(
      sum((x) => x.fightsWon),
      fights,
    ),
    fleeRate: percent(
      sum((x) => x.fightsFled),
      fights,
    ),
    actions: spread(samples.map((x) => x.actions)),
    refusedRate: percent(
      sum((x) => x.refused),
      actions,
    ),
  }
}

export const RARITY_ORDER: readonly (Rarity | 'none')[] = ['none', ...RARITIES]

/** One row per life, for spreadsheets. */
export function samplesToCsv(samples: readonly LifeSample[]): string {
  if (samples.length === 0) return ''
  const keys = Object.keys(samples[0]!) as (keyof LifeSample)[]
  const cell = (v: unknown) => {
    const text = v === null ? '' : String(v)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [keys.join(','), ...samples.map((s) => keys.map((k) => cell(s[k])).join(','))].join('\n')
}
