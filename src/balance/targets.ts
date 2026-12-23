import type { PacingSummary } from './pacing'
import type { BatchSummary } from './summary'
import type { FateStance, Policy } from './bots'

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
  /** Only checked when the bots answer fate this way (all when absent). */
  stances?: readonly FateStance[]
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
    id: 'saga-chapters',
    label: 'A life is a manga: 20 to 90 actions (median)',
    policies: ['saga'],
    minLives: 5,
    check: (s) => ({
      ok: s.actions.median >= 20 && s.actions.median <= 90,
      detail: `median ${s.actions.median} actions (chapters, fights and fate's questions), range ${s.actions.min}–${s.actions.max}`,
    }),
  },
  {
    id: 'saga-deaths',
    label: 'Fewer than half of saga lives end in a fight',
    policies: ['saga'],
    minLives: 10,
    check: (s) => ({ ok: s.combatDeathRate < 50, detail: `${s.combatDeathRate}% died in combat` }),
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
    label: 'An active life that follows fate fulfils at least 1 in 5 threads',
    policies: ['adventurer', 'scholar'],
    stances: ['follow'],
    minLives: 10,
    check: (s) => ({
      ok: s.threadsFulfilledRate >= 20,
      detail: `${s.threadsFulfilledRate}% fulfilled, ${s.threadsBentRate}% bent, ${s.threadsSeveredRate}% severed, ${s.threadsFadedRate}% faded`,
    }),
  },
  {
    id: 'endings-vary',
    // The ending follows how fate is answered, so only a mixed life should show variety.
    label: 'No single ending takes more than 80% of active lives that answer fate at random',
    policies: ['adventurer', 'scholar'],
    stances: ['random'],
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
    id: 'fulfilled-reachable',
    label: 'An active life that follows fate is often Fulfilled (≥ 33%)',
    policies: ['adventurer', 'scholar'],
    stances: ['follow'],
    minLives: 10,
    check: (s) => {
      const p = share(s, s.endings.Fulfilled)
      return { ok: p >= 33, detail: `Fulfilled in ${p}%` }
    },
  },
  {
    id: 'broken-means-refused',
    label: 'A life that follows fate is rarely Broken (≤ 10%)',
    stances: ['follow'],
    minLives: 10,
    check: (s) => {
      const p = share(s, s.endings.Broken)
      return { ok: p <= 10, detail: `Broken in ${p}%` }
    },
  },
  {
    id: 'unwritten-by-defiance',
    label: 'Defying fate at every turn can make an active life Unwritten (≥ 20%)',
    policies: ['adventurer', 'scholar'],
    stances: ['defy'],
    minLives: 10,
    check: (s) => ({ ok: s.unwrittenRate >= 20, detail: `${s.unwrittenRate}% became Unwritten` }),
  },
  {
    id: 'unwritten-rare',
    label: 'A life that does not defy fate is almost never Unwritten (≤ 5%)',
    stances: ['follow', 'random'],
    minLives: 10,
    check: (s) => ({ ok: s.unwrittenRate <= 5, detail: `${s.unwrittenRate}% became Unwritten` }),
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
export function checkTargets(
  summary: BatchSummary,
  policy: Policy,
  stance: FateStance,
): TargetResult[] {
  return TARGETS.filter(
    (t) =>
      (!t.policies || t.policies.includes(policy)) &&
      (!t.stances || t.stances.includes(stance)) &&
      summary.lives >= t.minLives,
  ).map((t) => ({ id: t.id, label: t.label, ...t.check(summary) }))
}

// ---------------------------------------------------------------------------
// Stat pacing (greedy trainer): progression must take a lifetime.

/** Pacing targets: the 500-life test fails when any of these breaks. */
export const PACING_TARGETS: readonly {
  id: string
  label: string
  check(s: PacingSummary): { ok: boolean; detail: string }
}[] = [
  {
    id: 'childhood-cap',
    label: 'No stat above 35% of potential before the end of Childhood',
    check: (s) => ({ ok: s.childhoodMax.max <= 35, detail: `highest ${s.childhoodMax.max}%` }),
  },
  {
    id: 'youth-end',
    label: 'Training reaches about 60% of potential by the end of Youth (median 50–70%)',
    check: (s) => ({
      ok: s.youthEnd.median >= 50 && s.youthEnd.median <= 70,
      detail: `median ${s.youthEnd.median}%`,
    }),
  },
  {
    id: 'prime-peak',
    label: 'Most lives peak at 85–95% of potential in Prime (> 50% of lives)',
    check: (s) => ({ ok: s.peakInBandRate > 50, detail: `${s.peakInBandRate}% of lives` }),
  },
  {
    id: 'prime-full',
    label: 'Reaching 100% of potential is uncommon (< 10% of lives)',
    check: (s) => ({ ok: s.reachedFullRate < 10, detail: `${s.reachedFullRate}% of lives` }),
  },
  {
    id: 'exceed',
    label: 'Exceeding potential is rare (< 5% of lives)',
    check: (s) => ({ ok: s.exceededRate < 5, detail: `${s.exceededRate}% of lives` }),
  },
]

export function checkPacing(summary: PacingSummary): TargetResult[] {
  return PACING_TARGETS.map((t) => ({ id: t.id, label: t.label, ...t.check(summary) }))
}
