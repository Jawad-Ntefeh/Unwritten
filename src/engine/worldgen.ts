import type { Rng } from './rng'
import { RngStreams } from './rng'
import type {
  EnemyDef,
  ItemDef,
  OriginDef,
  KnowledgeDef,
  RecipeDef,
  SkillDef,
  SkipEventDef,
  TagCombo,
  ThreadDef,
  TalentDef,
  TitleDef,
  WorldRules,
  WorldStatDef,
} from './state'
import type { Calendar } from './time'
import type {
  Faction,
  Location,
  Region,
  ResourceDef,
  Route,
  RouteCondition,
  TravelEventDef,
} from './worldTypes'

/**
 * World generation: genre template + seed -> WorldRules. Deterministic: the
 * same template and seed always give the same world. (AI dressing of names
 * and descriptions comes in Phase 7; the engine output stays the same.)
 */

export interface LocationArchetype {
  kind: string
  weight: number
  settlement: boolean
  /** Name pool; each name is used at most once per world. */
  names: string[]
  descriptions: string[]
  danger: [number, number]
  /** Resource ids; each location gets 1 to 3 of them (if any). */
  resources: string[]
  /** Roles that may live here, each with a percent chance. */
  residents: { role: string; chance: number; minAge?: number }[]
  /** Residents belong to the region's faction. */
  factionAligned: boolean
}

/** A route condition template; factionId '*' means "a random faction of this world". */
export type RouteConditionTemplate = RouteCondition

export interface GenreTemplate {
  id: string
  genre: string
  worldNames: string[]
  calendars: Calendar[]
  startYear: [number, number]
  lifespanYears: [number, number]
  worldStats: WorldStatDef[]
  talents: TalentDef[]
  origins: OriginDef[]
  skills: SkillDef[]
  titles: TitleDef[]
  skipEvents: SkipEventDef[]
  travelEvents: TravelEventDef[]
  resources: ResourceDef[]
  items: ItemDef[]
  /** Enemies are given to regions by tier, so danger decides what roams where. */
  enemies: EnemyDef[]
  combos: TagCombo[]
  knowledge: KnowledgeDef[]
  threads: ThreadDef[]
  omens: WorldRules['omens']
  recipes: RecipeDef[]
  /** Location kinds where study goes twice as fast. */
  studyBonusKinds: string[]
  startingItems: { itemId: string; qty: number }[]
  regionNames: string[]
  regionDescriptions: string[]
  regionCount: [number, number]
  locationsPerRegion: [number, number]
  locationKinds: LocationArchetype[]
  /** Kind of the player's birthplace. */
  startKind: string
  factionNames: string[]
  factionDescriptions: string[]
  factionCount: [number, number]
  /** Places reachable only by a hidden route. */
  hiddenPlaces: LocationArchetype[]
  hiddenConditions: RouteConditionTemplate[]
  hiddenRouteCount: [number, number]
  npcNames: { given: string[]; family: string[] }
  allowCompanions: boolean
}

const between = (rng: Rng, [lo, hi]: [number, number]) => rng.int(lo, hi)
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Hands out unique names from shuffled pools, with a numbered fallback. */
class NamePool {
  private readonly pools = new Map<string, string[]>()
  private readonly used = new Set<string>()
  private readonly rng: Rng
  constructor(rng: Rng) {
    this.rng = rng
  }
  take(key: string, names: readonly string[]): string {
    let pool = this.pools.get(key)
    if (!pool) {
      pool = this.rng.shuffle(names)
      this.pools.set(key, pool)
    }
    while (pool.length > 0) {
      const name = pool.pop()!
      if (!this.used.has(name)) {
        this.used.add(name)
        return name
      }
    }
    const base = names[0] ?? key
    for (let n = 2; ; n++) {
      const name = `${base} ${n}`
      if (!this.used.has(name)) {
        this.used.add(name)
        return name
      }
    }
  }
}

export function generateWorld(template: GenreTemplate, seed: string): WorldRules {
  const rng = new RngStreams(seed).get('world')
  const names = new NamePool(rng)

  const calendar = structuredClone(rng.pick(template.calendars))
  const regionCount = between(rng, template.regionCount)
  const factionCount = clamp(between(rng, template.factionCount), 3, 6)

  // Regions
  const regions: Region[] = []
  for (let i = 0; i < regionCount; i++) {
    regions.push({
      id: `r${i}`,
      name: names.take('region', template.regionNames),
      description: rng.pick(template.regionDescriptions),
      factionId: null,
      enemies: [],
    })
  }

  // Factions: each controls a home region (regions cycle if there are more factions).
  const factions: Faction[] = []
  for (let i = 0; i < factionCount; i++) {
    const home = regions[i % regionCount]!
    factions.push({
      id: `f${i}`,
      name: names.take('faction', template.factionNames),
      description: rng.pick(template.factionDescriptions),
      homeRegionId: home.id,
      startingReputation: home.id === 'r0' ? 10 : 0,
    })
  }
  regions.forEach((r, i) => (r.factionId = factions[i % factionCount]!.id))

  // Locations
  const locations: Location[] = []
  const byRegion: Location[][] = regions.map(() => [])
  const settlementKinds = template.locationKinds.filter((k) => k.settlement)
  const startArchetype = template.locationKinds.find((k) => k.kind === template.startKind)
  if (!startArchetype) throw new RangeError(`Template has no "${template.startKind}" kind`)

  function makeLocation(a: LocationArchetype, region: Region, regionIndex: number): Location {
    const level = regionIndex === 0 ? 0 : Math.min(4, regionIndex + rng.int(0, 1))
    const resourceCount = a.resources.length ? rng.int(1, Math.min(3, a.resources.length)) : 0
    const residents: Location['residents'] = []
    for (const r of a.residents) {
      if (rng.int(1, 100) > r.chance) continue
      const aligned = a.factionAligned || rng.int(1, 100) <= 30
      const slot: Location['residents'][number] = {
        role: r.role,
        factionId: aligned ? region.factionId : null,
      }
      if (r.minAge !== undefined) slot.minAge = r.minAge
      residents.push(slot)
    }
    if (a.settlement && residents.length === 0 && a.residents[0]) {
      const first = a.residents[0]
      residents.push({
        role: first.role,
        factionId: region.factionId,
        ...(first.minAge !== undefined ? { minAge: first.minAge } : {}),
      })
    }
    const loc: Location = {
      id: `l${locations.length}`,
      regionId: region.id,
      name: names.take(a.kind, a.names),
      kind: a.kind,
      description: rng.pick(a.descriptions),
      danger: clamp(between(rng, a.danger) + level, 0, 10),
      resources: rng.shuffle(a.resources).slice(0, resourceCount),
      residents,
      settlement: a.settlement,
    }
    locations.push(loc)
    return loc
  }

  regions.forEach((region, i) => {
    const count = between(rng, template.locationsPerRegion)
    for (let j = 0; j < count; j++) {
      const a =
        j === 0
          ? i === 0
            ? startArchetype
            : rng.weighted(settlementKinds.map((k) => ({ value: k, weight: k.weight })))
          : rng.weighted(template.locationKinds.map((k) => ({ value: k, weight: k.weight })))
      byRegion[i]!.push(makeLocation(a, region, i))
    }
  })

  // Enemies roam regions whose danger suits their tier (never scaled to the player).
  regions.forEach((region, i) => {
    const dangers = byRegion[i]!.map((l) => l.danger)
    const lo = Math.min(...dangers)
    const hi = Math.max(...dangers)
    let pool = template.enemies.filter((e) => e.tier <= hi + 1 && e.tier >= lo - 2)
    if (pool.length === 0) {
      const lowest = Math.min(...template.enemies.map((e) => e.tier))
      pool = template.enemies.filter((e) => e.tier === lowest)
    }
    region.enemies = pool.map((e) => e.id)
  })

  // Routes: a random tree inside each region, plus an occasional extra path.
  const routes: Route[] = []
  const linked = new Set<string>()
  function link(a: Location, b: Location, hours: number, condition?: RouteCondition): void {
    const key = [a.id, b.id].sort().join('|')
    if (a.id === b.id || linked.has(key)) return
    linked.add(key)
    const route: Route = {
      id: `route-${routes.length}`,
      from: a.id,
      to: b.id,
      hours,
      danger: Math.max(a.danger, b.danger),
    }
    if (condition) route.condition = condition
    routes.push(route)
  }
  for (const locs of byRegion) {
    for (let j = 1; j < locs.length; j++) link(locs[j]!, locs[rng.int(0, j - 1)]!, rng.int(3, 12))
    if (locs.length >= 3 && rng.chance(0.4)) {
      link(rng.pick(locs), rng.pick(locs), rng.int(4, 14))
    }
  }
  // Regions joined in a random tree.
  for (let i = 1; i < regionCount; i++) {
    const earlier = byRegion[rng.int(0, i - 1)]!
    link(rng.pick(earlier), rng.pick(byRegion[i]!), rng.int(16, 40))
  }

  // Hidden routes: the first leads to a hidden place; the rest are shortcuts.
  function hiddenCondition(): RouteCondition {
    const c = structuredClone(rng.pick(template.hiddenConditions))
    if (c.kind === 'reputation' && c.factionId === '*') c.factionId = rng.pick(factions).id
    return c
  }
  const hiddenCount = between(rng, template.hiddenRouteCount)
  for (let k = 0; k < hiddenCount; k++) {
    if (k === 0 && template.hiddenPlaces.length > 0) {
      const regionIndex = rng.int(0, regionCount - 1)
      const region = regions[regionIndex]!
      const a = rng.pick(template.hiddenPlaces)
      const place = makeLocation(a, region, regionIndex)
      link(rng.pick(byRegion[regionIndex]!), place, rng.int(4, 10), hiddenCondition())
    } else if (regionCount > 1) {
      const i = rng.int(0, regionCount - 1)
      let j = rng.int(0, regionCount - 2)
      if (j >= i) j += 1
      link(rng.pick(byRegion[i]!), rng.pick(byRegion[j]!), rng.int(6, 14), hiddenCondition())
    }
  }

  return {
    id: `${template.id}:${seed}`,
    name: rng.pick(template.worldNames),
    genre: template.genre,
    calendar,
    startYear: between(rng, template.startYear),
    lifespanYears: between(rng, template.lifespanYears),
    worldStats: structuredClone(template.worldStats),
    talents: structuredClone(template.talents),
    origins: structuredClone(template.origins),
    skills: structuredClone(template.skills),
    titles: structuredClone(template.titles),
    skipEvents: structuredClone(template.skipEvents),
    travelEvents: structuredClone(template.travelEvents),
    resources: structuredClone(template.resources),
    items: structuredClone(template.items),
    enemies: structuredClone(template.enemies),
    combos: structuredClone(template.combos),
    knowledge: structuredClone(template.knowledge),
    threads: structuredClone(template.threads),
    omens: structuredClone(template.omens),
    recipes: structuredClone(template.recipes),
    studyBonusKinds: [...template.studyBonusKinds],
    startingItems: structuredClone(template.startingItems),
    regions,
    locations,
    routes,
    factions,
    startLocationId: byRegion[0]![0]!.id,
    allowCompanions: template.allowCompanions,
    npcNames: structuredClone(template.npcNames),
  }
}
