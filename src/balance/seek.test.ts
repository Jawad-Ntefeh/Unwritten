import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../content/testWorld'
import { createRun, Rng } from '../engine'
import { seekAction, SEEK_STEPS_PER_SEASON, type BotContext } from './bots'
import { simulateLife } from './simulate'

const bot = (stance: BotContext['stance']): BotContext => ({
  policy: 'adventurer',
  stance,
  rng: Rng.fromSeed('seek'),
  busySeasons: new Set(),
})

function withOpenThread(kind: 'knowledge' | 'skillLevel') {
  const s = createRun({ runId: 'r', seed: 'seek', world: TEST_WORLD })
  const t = s.destiny.threads[0]!
  t.discovered = true
  t.opensAt = s.clock
  t.condition =
    kind === 'knowledge'
      ? { kind: 'knowledge', fieldId: '*', level: 9 }
      : { kind: 'skillLevel', level: 9 }
  return s
}

describe('bots that follow fate', () => {
  it('work toward a revealed thread, a few steps a season', () => {
    const s = withOpenThread('knowledge')
    const b = bot('follow')
    const steps = Array.from({ length: SEEK_STEPS_PER_SEASON + 2 }, () => seekAction(s, b))
    expect(steps[0]).toMatchObject({ type: 'study' })
    // 'any field' becomes a real field, so the engine does not refuse it.
    expect(steps[0]).not.toMatchObject({ fieldId: '*' })
    expect(steps.filter(Boolean)).toHaveLength(SEEK_STEPS_PER_SEASON)
  })

  it('never seek when they defy fate or answer at random', () => {
    const s = withOpenThread('skillLevel')
    expect(seekAction(s, bot('defy'))).toBeNull()
    expect(seekAction(s, bot('random'))).toBeNull()
  })

  it('fulfil more threads than bots that only defy', () => {
    const follow = simulateLife({
      world: TEST_WORLD,
      seed: 'f',
      policy: 'adventurer',
      stance: 'follow',
    })
    const defy = simulateLife({
      world: TEST_WORLD,
      seed: 'f',
      policy: 'adventurer',
      stance: 'defy',
    })
    expect(follow.fulfilled).toBeGreaterThan(defy.fulfilled)
    expect(follow.severed).toBe(0)
    expect(defy.fulfilled).toBe(0)
  })
})
