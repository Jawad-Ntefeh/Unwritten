import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../content/testWorld'
import { createRun, type GameState } from '../engine'
import { SOUND_IDS, soundFor } from './events'
import { BOSS_TIER, eventFor, moodOf } from './scene'

const base = createRun({ runId: 'r', seed: 'scene', world: TEST_WORLD_UNFATED })

function fightWith(tier: number): GameState {
  const def = base.world.enemies.find((d) => d.tier === tier) ?? {
    ...base.world.enemies[0]!,
    id: `t${tier}`,
    tier,
  }
  const world = base.world.enemies.includes(def)
    ? base.world
    : { ...base.world, enemies: [...base.world.enemies, def] }
  return {
    ...base,
    world,
    combat: {
      enemies: [{ uid: 'a', defId: def.id, name: 'Foe', hp: 5, maxHp: 5 }],
      round: 1,
      lastTags: [],
      defending: false,
      observed: false,
      lastStandUsed: false,
      origin: 'debug',
      locationId: base.location.current,
    },
  } as GameState
}

describe('music mood', () => {
  it('explores in peace, fights in combat, and meets bosses with the boss track', () => {
    expect(moodOf(base)).toBe('explore')
    expect(moodOf(fightWith(1))).toBe('combat')
    expect(moodOf(fightWith(BOSS_TIER))).toBe('boss')
  })

  it('plays sorrow once the life has ended', () => {
    expect(moodOf({ ...base, life: { ...base.life, alive: false } })).toBe('sorrow')
  })
})

describe('sound board', () => {
  it('can play every sound by its id', () => {
    for (const id of SOUND_IDS) expect(soundFor(eventFor(id))).toBe(id)
  })
})
