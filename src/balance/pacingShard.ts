import type { GenreTemplate } from '../engine'
import { simulatePacing, summarizePacing } from './pacing'
import { checkPacing } from './targets'

/** Lives in the pacing test, split over SHARDS files so they run in parallel. */
export const PACING_LIVES = 500
export const SHARDS = 4

/**
 * Plays one shard of the greedy-trainer lives (genres taken in turn) and
 * returns the pacing targets it broke (none when all is well).
 */
export function runPacingShard(
  shard: number,
  genres: readonly GenreTemplate[],
): { broken: string[]; summary: string } {
  const per = PACING_LIVES / SHARDS
  const samples = Array.from({ length: per }, (_, k) => {
    const i = shard * per + k
    return simulatePacing({ template: genres[i % genres.length]!, seed: `pacing-${i + 1}` })
  })
  const summary = summarizePacing(samples)
  const results = checkPacing(summary)
  const broken = results.filter((r) => !r.ok).map((r) => `${r.label}: ${r.detail}`)
  return { broken, summary: JSON.stringify(summary) }
}
