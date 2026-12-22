import type { BatchSummary } from './summary'
import type { Policy } from './bots'

/**
 * Design targets for a batch of lives. They come from the game's own rules
 * (a life lasts 30 to 100+ years, rarity is heavy) plus a few bands that
 * keep play fair. A target that fails is a warning to look closer, not a
 * test failure: change the bands here when the design changes.
 */

export interface TargetResult {
  id: string
  label: string
  ok: boolean
  /** What was measured, in words. */
  detail: string
}

interface Target {
  id: string
  label: string
  /** Only checked for these bots (all when absent). */
  policies?: readonly Policy[]
  /** Smallest batch where the check means anything. */
  minLives: number
  check(s: BatchSummary): { ok: boolean; detail: string }
}

const share = (s: BatchSummary, n: number | undefined) =>
  s.lives === 0 ? 0 : Math.round(((n ?? 0) * 1000) / s.lives) / 10

export const TARGETS: readonly Target[] = [
  {
    id: 'lives-end',
    label: 'Every life ends',
    minLives: 1,
    check: (s) => ({
      ok: s.unfinished === 0,
      detail: `${s.unfinished} of ${s.lives} lives hit the action limit`,
    }),
  },
  {
    id: 'life-length',
    label: 'Lives last 30 to 100+ years (median)',
    policies: ['drifter', 'scholar'],
    minLives: 5,
    check: (s) => ({
      ok: s.age.median >= 30 && s.age.max <= 130,
      detail: `median ${s.age.median}, range ${s.age.min}–${s.age.max}`,
    }),
  },
  {
    id: 'combat-deaths',
    label: 'Fewer than half of adventurers die in a fight',
    policies: ['adventurer'],
    minLives: 10,
    check: (s) => ({ ok: s.combatDeathRate < 50, detail: `${s.combatDeathRate}% died in combat` }),
  },
  {
    id: 'early-deaths',
    label: 'At least 3 in 4 adventurers live past 30',
    policies: ['adventurer'],
    minLives: 10,
    check: (s) => ({
      ok: s.pastThirtyRate >= 75,
      detail: `${s.pastThirtyRate}% reached 30 (median age ${s.age.median})`,
    }),
  },
  {
    id: 'destiny-reachable',
    label: 'An active life fulfils at least 1 in 5 threads',
    policies: ['adventurer', 'scholar'],
    minLives: 10,
    check: (s) => ({
      ok: s.threadsFulfilledRate >= 20,
      detail: `${s.threadsFulfilledRate}% fulfilled, ${s.threadsBentRate}% bent, ${s.threadsSeveredRate}% severed`,
    }),
  },
  {
    id: 'endings-vary',
    label: 'No single ending takes more than 80% of active lives',
    policies: ['adventurer', 'scholar'],
    minLives: 10,
    check: (s) => {
      const [top, n] = Object.entries(s.endings).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0] ?? [
        'none',
        0,
      ]
      const p = share(s, n)
      return { ok: p <= 80, detail: `${top} in ${p}%` }
    },
  },
  {
    id: 'mythic-rare',
    label: 'Mythic or better finds stay rare (≤ 5% of lives)',
    minLives: 20,
    check: (s) => {
      const p = share(s, (s.rarestFind.Mythic ?? 0) + (s.rarestFind.Unwritten ?? 0))
      return { ok: p <= 5, detail: `${p}% of lives found Mythic or Unwritten` }
    },
  },
  {
    id: 'bots-valid',
    label: 'The engine refuses few bot actions (< 10%)',
    minLives: 1,
    check: (s) => ({ ok: s.refusedRate < 10, detail: `${s.refusedRate}% refused` }),
  },
]

/** Checks a batch against the targets that apply to its bot and size. */
export function checkTargets(summary: BatchSummary, policy: Policy): TargetResult[] {
  return TARGETS.filter(
    (t) => (!t.policies || t.policies.includes(policy)) && summary.lives >= t.minLives,
  ).map((t) => ({ id: t.id, label: t.label, ...t.check(summary) }))
}
