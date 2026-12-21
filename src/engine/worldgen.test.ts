import { describe, expect, it } from 'vitest'
import { LOW_FANTASY } from '../content/genres/lowFantasy'
import { createRun } from './engine'
import { hashValue } from './hash'
import { WorldRulesSchema } from './state'
import { generateWorld } from './worldgen'

describe('generateWorld', () => {
  it('is deterministic for a seed', () => {
    expect(hashValue(generateWorld(LOW_FANTASY, 'w1'))).toBe(
      hashValue(generateWorld(LOW_FANTASY, 'w1')),
    )
    expect(hashValue(generateWorld(LOW_FANTASY, 'w1'))).not.toBe(
      hashValue(generateWorld(LOW_FANTASY, 'w2')),
    )
  })

  it('does not modify the template', () => {
    const before = JSON.stringify(LOW_FANTASY)
    generateWorld(LOW_FANTASY, 'pure')
    expect(JSON.stringify(LOW_FANTASY)).toBe(before)
  })

  it('stays within the template ranges across many seeds', () => {
    for (let i = 0; i < 60; i++) {
      const w = generateWorld(LOW_FANTASY, `many-${i}`)
      expect(() => WorldRulesSchema.parse(w)).not.toThrow()
      expect(w.regions.length).toBeGreaterThanOrEqual(LOW_FANTASY.regionCount[0])
      expect(w.regions.length).toBeLessThanOrEqual(LOW_FANTASY.regionCount[1])
      expect(w.factions.length).toBeGreaterThanOrEqual(3)
      expect(w.factions.length).toBeLessThanOrEqual(6)
      const start = w.locations.find((l) => l.id === w.startLocationId)!
      expect(start.kind).toBe('village')
      expect(start.regionId).toBe('r0')
      for (const r of w.regions) {
        const locs = w.locations.filter((l) => l.regionId === r.id)
        expect(
          locs.some((l) => l.settlement),
          `${r.id} has a settlement`,
        ).toBe(true)
      }
      const names = w.locations.map((l) => l.name)
      expect(new Set(names).size).toBe(names.length)
      expect(w.routes.some((r) => r.condition)).toBe(true)
      for (const l of w.locations) {
        expect(l.danger).toBeGreaterThanOrEqual(0)
        expect(l.danger).toBeLessThanOrEqual(10)
      }
    }
  })

  it('a generated world can start a life', () => {
    const world = generateWorld(LOW_FANTASY, 'playable')
    const s = createRun({ runId: 'r', seed: 'playable', world })
    expect(s.location.current).toBe(world.startLocationId)
    expect(s.npcs.length).toBe(world.locations.reduce((n, l) => n + l.residents.length, 0))
    expect(Object.keys(s.reputation).sort()).toEqual(world.factions.map((f) => f.id).sort())
  })
})
