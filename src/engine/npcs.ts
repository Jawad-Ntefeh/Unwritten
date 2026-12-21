import { effectiveStat, RuleError, skillDef, type StepContext } from './character'
import type { Rng } from './rng'
import type { GameState } from './state'
import { formatDate, minutesPerYear } from './time'
import type { Npc, NpcMemory } from './worldTypes'

/**
 * NPC rules. NPCs persist for the whole run, remember the player, age and die.
 * When a resident dies, a replacement with the same role arrives.
 */

/** Chance (out of 100,000) of dying each season, by age as a fraction of lifespan. */
export const NPC_DEATH_PER_SEASON: readonly [maxFraction: number, weight: number][] = [
  [0.5, 50],
  [0.75, 200],
  [0.9, 800],
  [1, 2_500],
  [1.2, 8_000],
  [Number.POSITIVE_INFINITY, 20_000],
]
export const MEMORY_LIMIT = 12
export const MAX_COMPANIONS = 2
export const RECRUIT_MIN_DISPOSITION = 60
export const TALK_MINUTES = 30
export const RECRUIT_MINUTES = 10

export function npcById(state: GameState, id: string): Npc {
  const npc = state.npcs.find((n) => n.id === id)
  if (!npc) throw new RuleError(`Unknown person: ${id}`)
  return npc
}

export function npcAgeYears(state: GameState, npc: Npc): number {
  const end = npc.alive ? state.clock : (npc.deathTime ?? state.clock)
  return Math.floor((end - npc.birthTime) / minutesPerYear(state.world.calendar))
}

/** Living NPCs at the player's location, companions first. */
export function npcsHere(state: GameState): Npc[] {
  const here = state.npcs.filter((n) => n.alive && n.locationId === state.location.current)
  return [
    ...here.filter((n) => state.companions.includes(n.id)),
    ...here.filter((n) => !state.companions.includes(n.id)),
  ]
}

function locationName(state: GameState, id: string): string {
  return state.world.locations.find((l) => l.id === id)?.name ?? id
}

interface NewNpc {
  role: string
  factionId: string | null
  homeLocationId: string
  ageYears: number
}

/** Creates an NPC and adds it to the state. */
export function createNpc(state: GameState, rng: Rng, spec: NewNpc): Npc {
  const { given, family } = state.world.npcNames
  const taken = new Set(state.npcs.filter((n) => n.alive).map((n) => n.name))
  let name = ''
  for (let tries = 0; tries < 6; tries++) {
    name = `${rng.pick(given)} ${rng.pick(family)}`
    if (!taken.has(name)) break
  }
  const perYear = minutesPerYear(state.world.calendar)
  const birthTime = Math.max(0, state.clock - spec.ageYears * perYear - rng.int(0, perYear - 1))
  const npc: Npc = {
    id: `npc-${state.nextNpcId++}`,
    name,
    role: spec.role,
    factionId: spec.factionId,
    homeLocationId: spec.homeLocationId,
    locationId: spec.homeLocationId,
    birthTime,
    lifespanYears: Math.round((state.world.lifespanYears * rng.int(85, 115)) / 100),
    alive: true,
    deathTime: null,
    disposition: rng.int(-10, 15),
    metAt: null,
    memories: [],
  }
  state.npcs.push(npc)
  return npc
}

/** Fills every location's resident slots at the start of a run. */
export function populateWorld(state: GameState, rng: Rng): void {
  for (const loc of state.world.locations) {
    for (const slot of loc.residents) {
      const minAge = Math.max(16, slot.minAge ?? 16)
      const maxAge = Math.max(minAge + 1, Math.floor(state.world.lifespanYears * 0.75))
      createNpc(state, rng, {
        role: slot.role,
        factionId: slot.factionId,
        homeLocationId: loc.id,
        ageYears: rng.int(minAge, maxAge),
      })
    }
  }
}

function deathWeight(state: GameState, npc: Npc): number {
  const fraction = npcAgeYears(state, npc) / npc.lifespanYears
  for (const [max, weight] of NPC_DEATH_PER_SEASON) if (fraction < max) return weight
  return 0
}

/** Runs once per season boundary: NPCs may die of age; replacements arrive. */
export function npcSeasonTick(ctx: StepContext): void {
  const { state } = ctx
  const rng = ctx.streams.get('npc')
  for (const npc of state.npcs.filter((n) => n.alive)) {
    if (rng.int(0, 99_999) >= deathWeight(state, npc)) continue
    npc.alive = false
    npc.deathTime = state.clock
    const where = locationName(state, npc.homeLocationId)
    if (state.companions.includes(npc.id)) {
      state.companions = state.companions.filter((id) => id !== npc.id)
      ctx.log('npc', `Your companion ${npc.name} has died.`)
    } else if (npc.metAt !== null || npc.locationId === state.location.current) {
      ctx.log('npc', `${npc.name}, the ${npc.role} of ${where}, has died.`)
    }
    const home = state.world.locations.find((l) => l.id === npc.homeLocationId)
    const slot = home?.residents.find((r) => r.role === npc.role)
    if (slot) {
      const minAge = Math.max(18, slot.minAge ?? 18)
      const heir = createNpc(state, rng, {
        role: npc.role,
        factionId: npc.factionId,
        homeLocationId: npc.homeLocationId,
        ageYears: rng.int(minAge, minAge + 17),
      })
      if (heir.locationId === state.location.current) {
        ctx.log('npc', `${heir.name} arrives to take up the work of ${npc.role}.`)
      }
    }
  }
}

function remember(npc: Npc, memory: NpcMemory): void {
  npc.memories.push(memory)
  if (npc.memories.length > MEMORY_LIMIT) npc.memories.splice(0, npc.memories.length - MEMORY_LIMIT)
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/** Throws unless the NPC is alive and at the player's location. */
export function requireNpcHere(state: GameState, npcId: string): Npc {
  const npc = npcById(state, npcId)
  if (!npc.alive) throw new RuleError(`${npc.name} is dead.`)
  if (npc.locationId !== state.location.current) throw new RuleError(`${npc.name} is not here.`)
  return npc
}

/** Percent chance a conversation goes well. */
export function talkChance(state: GameState, npc: Npc): number {
  const social = state.character.skills
    .filter((s) => skillDef(state.world, s.defId).category === 'social')
    .reduce((sum, s) => sum + s.level, 0)
  return clamp(
    50 +
      (effectiveStat(state, 'Presence') - 10) * 3 +
      Math.min(20, social) * 2 +
      Math.trunc(npc.disposition / 10),
    10,
    95,
  )
}

/** A conversation: changes disposition and faction reputation; the NPC remembers. */
export function talk(ctx: StepContext, npcId: string): void {
  const { state } = ctx
  const npc = requireNpcHere(state, npcId)
  const rng = ctx.streams.get('npc')
  const cal = state.world.calendar
  const last = npc.memories.at(-1)
  if (npc.metAt === null) {
    npc.metAt = state.clock
    remember(npc, {
      at: state.clock,
      kind: 'met',
      text: `Met you in ${locationName(state, npc.locationId)}.`,
    })
    ctx.log('npc', `You meet ${npc.name}, the ${npc.role}.`)
  } else if (last && state.clock - last.at >= minutesPerYear(cal)) {
    ctx.log('npc', `${npc.name} remembers you from ${formatDate(npc.metAt, cal)}.`)
  }

  if (rng.int(1, 100) <= talkChance(state, npc)) {
    npc.disposition = clamp(npc.disposition + rng.int(2, 6), -100, 100)
    remember(npc, { at: state.clock, kind: 'talked', text: 'A good conversation.' })
    if (npc.factionId) {
      const rep = state.reputation[npc.factionId] ?? 0
      state.reputation[npc.factionId] = clamp(rep + 1, -100, 100)
    }
    const d = npc.disposition
    ctx.log(
      'npc',
      d >= 60
        ? `${npc.name} greets you like an old friend.`
        : d >= 20
          ? `${npc.name} chats with you for a while.`
          : d >= -20
            ? `${npc.name} answers politely.`
            : `${npc.name} tolerates you, barely.`,
    )
  } else {
    npc.disposition = clamp(npc.disposition - rng.int(0, 2), -100, 100)
    remember(npc, { at: state.clock, kind: 'rebuffed', text: 'A conversation that went nowhere.' })
    ctx.log('npc', `${npc.name} seems distracted and cuts the conversation short.`)
  }
}

export function requireCanRecruit(state: GameState, npcId: string): Npc {
  const npc = requireNpcHere(state, npcId)
  if (!state.world.allowCompanions) throw new RuleError('No one here takes companions.')
  if (state.companions.includes(npc.id))
    throw new RuleError(`${npc.name} already travels with you.`)
  if (state.life.chapter === 'Childhood') throw new RuleError('You are too young to lead anyone.')
  if (state.companions.length >= MAX_COMPANIONS)
    throw new RuleError('You cannot lead more companions.')
  if (npc.disposition < RECRUIT_MIN_DISPOSITION) {
    throw new RuleError(`${npc.name} does not trust you enough yet.`)
  }
  return npc
}

export function recruit(ctx: StepContext, npcId: string): void {
  const npc = requireCanRecruit(ctx.state, npcId)
  ctx.state.companions.push(npc.id)
  remember(npc, { at: ctx.state.clock, kind: 'recruited', text: 'Agreed to travel with you.' })
  ctx.log('npc', `${npc.name} agrees to travel with you.`)
}

export function requireCompanion(state: GameState, npcId: string): Npc {
  const npc = npcById(state, npcId)
  if (!state.companions.includes(npc.id)) throw new RuleError(`${npc.name} is not your companion.`)
  return npc
}

export function dismiss(ctx: StepContext, npcId: string): void {
  const npc = requireCompanion(ctx.state, npcId)
  ctx.state.companions = ctx.state.companions.filter((id) => id !== npc.id)
  npc.locationId = npc.homeLocationId
  remember(npc, {
    at: ctx.state.clock,
    kind: 'parted',
    text: 'Went home after travelling with you.',
  })
  ctx.log(
    'npc',
    `${npc.name} parts ways with you and heads home to ${locationName(ctx.state, npc.homeLocationId)}.`,
  )
}
