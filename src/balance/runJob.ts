import { GENRES } from '../content/genres'
import { fightWorld, simulateFight, type FightSample } from './fights'
import type { BalanceJob, BalanceReply } from './messages'
import { simulatePacing, type PacingSample } from './pacing'
import { simulateBatchLife, type LifeSample } from './simulate'

/**
 * Runs a balance job one item at a time, reporting progress. Used by the
 * worker, and on the main thread where workers are not available.
 */
export async function runJob(
  job: BalanceJob,
  send: (reply: BalanceReply) => void,
  /** Yields between items (lets the page breathe off the worker). */
  pause: () => Promise<void> = async () => {},
): Promise<void> {
  try {
    const template = GENRES.find((g) => g.id === job.genreId)
    if (!template) throw new Error(`Unknown genre: ${job.genreId}`)
    if (job.type === 'lives') {
      const samples: LifeSample[] = []
      const options = { ...job, template }
      for (let i = 0; i < job.lives; i++) {
        samples.push(simulateBatchLife(options, i))
        send({ type: 'progress', id: job.id, done: i + 1, total: job.lives })
        await pause()
      }
      send({ type: 'lives-done', id: job.id, samples })
    } else if (job.type === 'pacing') {
      const samples: PacingSample[] = []
      for (let i = 0; i < job.lives; i++) {
        samples.push(simulatePacing({ template, seed: `${job.baseSeed}-${i + 1}` }))
        send({ type: 'progress', id: job.id, done: i + 1, total: job.lives })
        await pause()
      }
      send({ type: 'pacing-done', id: job.id, samples })
    } else {
      const world = fightWorld({ template, worldSeed: job.worldSeed })
      const samples: (FightSample | null)[] = []
      for (let i = 0; i < job.fights; i++) {
        samples.push(simulateFight(world, { ...job, template }, i))
        send({ type: 'progress', id: job.id, done: i + 1, total: job.fights })
        await pause()
      }
      send({ type: 'fights-done', id: job.id, samples })
    }
  } catch (err) {
    send({ type: 'error', id: job.id, message: (err as Error).message })
  }
}
