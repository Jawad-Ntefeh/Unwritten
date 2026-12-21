import { chapterIndex } from './chapters'
import {
  effectiveStat,
  effectiveWorldStat,
  RuleError,
  skillDef,
  type StepContext,
} from './character'
import type { GameState, WorldRules } from './state'
import type { Location, Route, RouteCondition } from './worldTypes'

/** Percent chance per point of route danger that something happens on the road. */
export const TRAVEL_EVENT_PERCENT_PER_DANGER = 4

export function locationById(world: WorldRules, id: string): Location {
  const loc = world.locations.find((l) => l.id === id)
  if (!loc) throw new RuleError(`Unknown location: ${id}`)
  return loc
}

export function routeConditionMet(state: GameState, c: RouteCondition): boolean {
  switch (c.kind) {
    case 'stat':
      return effectiveStat(state, c.stat) >= c.min
    case 'worldStat':
      return effectiveWorldStat(state, c.id) >= c.min
    case 'skillCategory':
      return state.character.skills.some(
        (s) => s.level >= c.level && skillDef(state.world, s.defId).category === c.category,
      )
    case 'title':
      return state.character.titles.some((t) => t.defId === c.titleId)
    case 'reputation':
      return (state.reputation[c.factionId] ?? 0) >= c.min
    case 'chapter':
      return chapterIndex(state.life.chapter) >= chapterIndex(c.chapter)
    case 'visited':
      return state.location.visited.includes(c.locationId)
  }
}

/** Hidden routes are invisible until their condition is met. */
export function routeVisible(state: GameState, route: Route): boolean {
  return !route.condition || routeConditionMet(state, route.condition)
}

export interface Exit {
  route: Route
  to: Location
}

/** Visible routes leading out of a location. */
export function exitsFrom(state: GameState, locationId: string): Exit[] {
  return state.world.routes
    .filter((r) => (r.from === locationId || r.to === locationId) && routeVisible(state, r))
    .map((r) => ({
      route: r,
      to: locationById(state.world, r.from === locationId ? r.to : r.from),
    }))
}

function addUnique(list: string[], id: string): boolean {
  if (list.includes(id)) return false
  list.push(id)
  return true
}

/** Marks a location visited and its visible neighbours known. */
export function visit(state: GameState, locationId: string): void {
  addUnique(state.location.visited, locationId)
  addUnique(state.location.known, locationId)
  for (const exit of exitsFrom(state, locationId)) addUnique(state.location.known, exit.to.id)
}

/** Checks a journey is allowed and returns the route to take. */
export function requireTravel(state: GameState, toId: string): Exit {
  const exit = exitsFrom(state, state.location.current).find((e) => e.to.id === toId)
  if (!exit) throw new RuleError('There is no known way there from here.')
  if (state.life.chapter === 'Childhood') {
    const homeRegion = locationById(state.world, state.world.startLocationId).regionId
    if (exit.to.regionId !== homeRegion) {
      const region = state.world.regions.find((r) => r.id === homeRegion)
      throw new RuleError(`You are too young to leave ${region?.name ?? 'home'}.`)
    }
  }
  return exit
}

/** Arrival after the journey's hours have passed. May roll a road event first. */
export function arrive(ctx: StepContext, exit: Exit): void {
  const { state } = ctx
  const rng = ctx.streams.get('events')
  if (rng.int(1, 100) <= exit.route.danger * TRAVEL_EVENT_PERCENT_PER_DANGER) {
    const options = state.world.travelEvents
      .filter((e) => e.weight > 0 && e.minDanger <= exit.route.danger)
      .map((e) => ({ value: e, weight: e.weight }))
    if (options.length > 0) ctx.log('travel', rng.weighted(options).text)
  }
  state.location.current = exit.to.id
  for (const id of state.companions) {
    const npc = state.npcs.find((n) => n.id === id)
    if (npc) npc.locationId = exit.to.id
  }
  const first = !state.location.visited.includes(exit.to.id)
  visit(state, exit.to.id)
  ctx.log(
    'travel',
    `You arrive at ${exit.to.name} after ${exit.route.hours} hours on the road.${first ? ` ${exit.to.description}` : ''}`,
  )
}

/** Announces hidden routes (from visited places) whose condition has just been met. */
export function revealRoutes(ctx: StepContext): void {
  const { state } = ctx
  for (const route of state.world.routes) {
    if (!route.condition || state.revealedRoutes.includes(route.id)) continue
    const fromVisited = [route.from, route.to].find((id) => state.location.visited.includes(id))
    if (!fromVisited || !routeConditionMet(state, route.condition)) continue
    state.revealedRoutes.push(route.id)
    const other = locationById(state.world, fromVisited === route.from ? route.to : route.from)
    const origin = locationById(state.world, fromVisited)
    addUnique(state.location.known, other.id)
    ctx.log(
      'discovery',
      `[DISCOVERY] You notice a way from ${origin.name} to ${other.name} that you had never seen before.`,
    )
  }
}
