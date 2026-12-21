import { describe, expect, it } from 'vitest'
import { RARITIES, rarityIndex, WorldRulesSchema, type WorldRules } from '../engine'
import { TEST_WORLD } from './testWorld'

const WORLDS: WorldRules[] = [TEST_WORLD]

describe.each(WORLDS.map((w) => [w.id, w] as const))('content: %s', (_id, world) => {
  it('matches the world schema', () => {
    expect(() => WorldRulesSchema.parse(world)).not.toThrow()
  })

  it('has unique ids', () => {
    for (const list of [world.skills, world.talents, world.titles, world.worldStats]) {
      const ids = list.map((x) => x.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('has a talent at every rarity from Common to Mythic', () => {
    for (const r of RARITIES.filter((r) => r !== 'Unwritten')) {
      expect(
        world.talents.some((t) => t.rarity === r),
        `no ${r} talent`,
      ).toBe(true)
    }
  })

  it('skill evolutions point to real, higher-rarity, evolution-only skills', () => {
    for (const s of world.skills) {
      for (const e of s.evolutions) {
        const target = world.skills.find((t) => t.id === e.into)
        expect(target, `${s.id} -> ${e.into}`).toBeDefined()
        expect(rarityIndex(target!.rarity)).toBeGreaterThan(rarityIndex(s.rarity))
        expect(target!.learnable || target!.awakenable).toBe(false)
        expect(e.atLevel).toBeLessThanOrEqual(s.maxLevel)
      }
    }
  })

  it('has learnable skills and an awakening pool', () => {
    expect(world.skills.some((s) => s.learnable)).toBe(true)
    expect(world.skills.some((s) => s.awakenable && s.rarity === 'Common')).toBe(true)
  })

  it('modifiers only name world stats that exist', () => {
    const ids = new Set(world.worldStats.map((w) => w.id))
    for (const def of [...world.talents, ...world.titles]) {
      for (const id of Object.keys(def.modifiers.worldStats ?? {})) {
        expect(ids.has(id), `${def.id} names world stat ${id}`).toBe(true)
      }
    }
  })
})
