import { expect, it } from 'vitest'
import { GENRES } from '../../content/genres'
import { PACING_LIVES, runPacingShard, SHARDS } from '../pacingShard'

it(`greedy trainer keeps to the pacing targets (lives ${(PACING_LIVES / SHARDS) * 1 + 1} to ${(PACING_LIVES / SHARDS) * 2} of ${PACING_LIVES})`, () => {
  const { broken, summary } = runPacingShard(1, GENRES)
  expect(broken, summary).toEqual([])
}, 600_000)
