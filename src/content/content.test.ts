import { describe, expect, it } from 'vitest'
import {
  createRun,
  generateWorld,
  RARITIES,
  rarityIndex,
  WorldRulesSchema,
  type RouteCondition,
  type WorldRules,
} from '../engine'
import { GENRES } from './genres'
import { TEST_WORLD } from './testWorld'

const WORLDS: WorldRules[] = [
  TEST_WORLD,
  ...GENRES.flatMap((g) => ['alpha', 'beta', 'gamma'].map((seed) => generateWorld(g, seed))),
]

/** Locations reachable from the start using only routes that are always visible. */
function openlyReachable(world: WorldRules): Set<string> {
  const seen = new Set([world.startLocationId])
  const queue = [world.startLocationId]
  while (queue.length) {
    const at = queue.shift()!
    for (const r of world.routes) {
      if (r.condition) continue
      const next = r.from === at ? r.to : r.to === at ? r.from : null
      if (next && !seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

describe.each(WORLDS.map((w) => [w.id, w] as const))('content: %s', (_id, world) => {
  it('matches the world schema', () => {
    expect(() => WorldRulesSchema.parse(world)).not.toThrow()
  })

  it('has unique ids', () => {
    for (const list of [
      world.skills,
      world.talents,
      world.titles,
      world.worldStats,
      world.items,
      world.enemies,
      world.knowledge,
      world.recipes,
    ]) {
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

  it('geography references are valid', () => {
    const regions = new Set(world.regions.map((r) => r.id))
    const locations = new Set(world.locations.map((l) => l.id))
    const factions = new Set(world.factions.map((f) => f.id))
    const resources = new Set(world.resources.map((r) => r.id))
    expect(locations.has(world.startLocationId)).toBe(true)
    expect(world.factions.length).toBeGreaterThanOrEqual(3)
    expect(world.factions.length).toBeLessThanOrEqual(6)
    for (const r of world.regions) if (r.factionId) expect(factions.has(r.factionId)).toBe(true)
    for (const f of world.factions) expect(regions.has(f.homeRegionId)).toBe(true)
    for (const l of world.locations) {
      expect(regions.has(l.regionId)).toBe(true)
      for (const res of l.resources) expect(resources.has(res), `${l.id}: ${res}`).toBe(true)
      for (const slot of l.residents)
        if (slot.factionId) expect(factions.has(slot.factionId)).toBe(true)
    }
    const routeIds = world.routes.map((r) => r.id)
    expect(new Set(routeIds).size).toBe(routeIds.length)
    for (const r of world.routes) {
      expect(locations.has(r.from) && locations.has(r.to), r.id).toBe(true)
      expect(r.from).not.toBe(r.to)
    }
  })

  it('every location is reachable, and hidden places only by hidden routes', () => {
    const open = openlyReachable(world)
    const all = new Set(world.locations.map((l) => l.id))
    const viaHidden = new Set(
      world.routes.filter((r) => r.condition).flatMap((r) => [r.from, r.to]),
    )
    for (const id of all) expect(open.has(id) || viaHidden.has(id), `${id} unreachable`).toBe(true)
    expect(open.size).toBeGreaterThanOrEqual(3)
    expect(world.routes.some((r) => r.condition)).toBe(true)
  })

  it('hidden route conditions refer to things that exist', () => {
    const check = (c: RouteCondition) => {
      if (c.kind === 'reputation')
        expect(world.factions.some((f) => f.id === c.factionId)).toBe(true)
      if (c.kind === 'worldStat') expect(world.worldStats.some((w) => w.id === c.id)).toBe(true)
      if (c.kind === 'title') expect(world.titles.some((t) => t.id === c.titleId)).toBe(true)
      if (c.kind === 'visited')
        expect(world.locations.some((l) => l.id === c.locationId)).toBe(true)
    }
    for (const r of world.routes) if (r.condition) check(r.condition)
  })

  it('combat content references are valid', () => {
    const items = new Set(world.items.map((i) => i.id))
    const enemies = new Set(world.enemies.map((e) => e.id))
    for (const e of world.enemies) for (const d of e.drops) expect(items).toContain(d)
    for (const s of world.startingItems) expect(items).toContain(s.itemId)
    for (const o of world.origins)
      for (const s of o.startingItems) expect(items).toContain(s.itemId)
    const tags = new Set([
      'blunt',
      'guard',
      ...world.skills.flatMap((s) => (s.combat?.kind === 'attack' ? s.combat.tags : [])),
    ])
    for (const c of world.combos) {
      expect(tags).toContain(c.a)
      expect(tags).toContain(c.b)
    }
    for (const r of world.regions) {
      expect(r.enemies.length).toBeGreaterThan(0)
      for (const id of r.enemies) expect(enemies).toContain(id)
    }
  })

  it('every region with danger has enemies that can appear there', () => {
    for (const loc of world.locations.filter((l) => l.danger > 0)) {
      const region = world.regions.find((r) => r.id === loc.regionId)!
      const pool = region.enemies.filter(
        (id) => world.enemies.find((e) => e.id === id)!.tier <= loc.danger + 1,
      )
      expect(pool.length, `${loc.id} (danger ${loc.danger})`).toBeGreaterThan(0)
    }
  })

  it('every resource can be gathered as a material of the same rarity', () => {
    for (const r of world.resources) {
      const item = world.items.find((i) => i.id === r.id)
      expect(item, r.id).toBeDefined()
      expect(item!.kind).toBe('material')
      expect(item!.materialKind).toBe(r.kind)
      expect(item!.rarity).toBe(r.rarity)
      expect(
        world.knowledge.some((k) => k.kinds.includes(r.kind)),
        r.kind,
      ).toBe(true)
    }
  })

  it('items are well formed', () => {
    for (const i of world.items) {
      if (i.kind === 'gear') expect(i.gear, i.id).toBeDefined()
      else expect(i.gear, i.id).toBeUndefined()
      if (i.kind === 'consumable') expect(i.effect, i.id).toBeDefined()
    }
  })

  it('knowledge and recipes refer to things that exist', () => {
    const skills = new Set(world.skills.map((s) => s.id))
    for (const k of world.knowledge) for (const id of k.skills) expect(skills).toContain(id)
    const kinds = new Set(world.items.map((i) => i.materialKind).filter(Boolean))
    for (const r of world.recipes) {
      expect(world.knowledge.some((k) => k.id === r.discipline)).toBe(true)
      for (const slot of r.slots) for (const k of slot.kinds) expect(kinds).toContain(k)
      const outputs = r.outputs.map((id) => world.items.find((i) => i.id === id))
      for (const o of outputs) expect(o, r.id).toBeDefined()
      // A Common result always exists, so a low roll never turns into a rare item.
      expect(
        outputs.some((o) => o!.rarity === 'Common'),
        r.id,
      ).toBe(true)
    }
  })

  it('fate threads are well formed and refer to things that exist', () => {
    const ids = world.threads.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of world.threads) {
      expect(t.window[0], t.id).toBeLessThanOrEqual(t.window[1])
      const c = t.condition
      if (c.kind === 'knowledge' && c.fieldId !== '*')
        expect(world.knowledge.map((k) => k.id)).toContain(c.fieldId)
      if (c.kind === 'reputation' && c.factionId !== '*')
        expect(world.factions.map((f) => f.id)).toContain(c.factionId)
      if (t.choice) {
        const opts = t.choice.options.map((o) => o.id)
        expect(new Set(opts).size, t.id).toBe(opts.length)
      }
    }
    for (const o of world.omens) expect(o.stage).not.toBe('None')
  })

  it('every life gets at least 4 threads', () => {
    for (const seed of ['a', 'b', 'c']) {
      expect(createRun({ runId: 'r', seed, world }).destiny.threads.length).toBeGreaterThanOrEqual(
        4,
      )
    }
  })
})
