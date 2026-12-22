import { expect, it } from 'vitest'
import { GENRES } from '../../content/genres'
import { PACING_LIVES, runPacingShard, SHARDS } from '../pacingShard'

it(`greedy trainer keeps to the pacing targets (lives ${(PACING_LIVES / SHARDS) * 3 + 1} to ${(PACING_LIVES / SHARDS) * 4} of ${PACING_LIVES})`, () => {
  const { broken, summary } = runPacingShard(3, GENRES)
  expect(broken, summary).toEqual([])
}, 600_000)
