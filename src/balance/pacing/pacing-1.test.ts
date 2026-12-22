import { expect, it } from 'vitest'
import { GENRES } from '../../content/genres'
import { PACING_LIVES, runPacingShard, SHARDS } from '../pacingShard'

it(`greedy trainer keeps to the pacing targets (lives ${(PACING_LIVES / SHARDS) * 0 + 1} to ${(PACING_LIVES / SHARDS) * 1} of ${PACING_LIVES})`, () => {
  const { broken, summary } = runPacingShard(0, GENRES)
  expect(broken, summary).toEqual([])
}, 600_000)
