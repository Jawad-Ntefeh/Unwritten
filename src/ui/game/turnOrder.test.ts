import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../../content/testWorld'
import { createRun, type GameState } from '../../engine'
import { monogram, turnOrder } from './turnOrder'

describe('turn order', () => {
  it('is empty outside a fight', () => {
    expect(turnOrder(createRun({ runId: 'r', seed: 't', world: TEST_WORLD_UNFATED }))).toEqual([])
  })

  it('puts everyone standing in Agility order, ties to the player', () => {
    const base = createRun({ runId: 'r', seed: 't', world: TEST_WORLD_UNFATED })
    const enemy = base.world.enemies[0]!
    const fight: GameState = {
      ...base,
      combat: {
        enemies: [
          { uid: 'a', defId: enemy.id, name: 'Fast One', hp: 5, maxHp: 5 },
          { uid: 'b', defId: enemy.id, name: 'Down One', hp: 0, maxHp: 5 },
        ],
        round: 1,
        lastTags: [],
        defending: false,
        observed: false,
        lastStandUsed: false,
        origin: 'debug',
        locationId: base.location.current,
      },
    } as GameState
    const order = turnOrder(fight)
    expect(order.map((t) => t.id).sort()).toEqual(['a', 'you'])
    expect(order.some((t) => t.id === 'b')).toBe(false)
  })

  it('makes short monograms for the small portraits', () => {
    expect(monogram('Bog Wight')).toBe('BW')
    expect(monogram('the Hollow Crown Knight')).toBe('HC')
    expect(monogram('You')).toBe('Y')
  })
})
