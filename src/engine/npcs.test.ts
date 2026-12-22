import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../content/testWorld'
import type { Action } from './actions'
import { applyAction, createRun, InvalidActionError } from './engine'
import { MEMORY_LIMIT, npcAgeYears, npcsHere, RECRUIT_MIN_DISPOSITION, talkChance } from './npcs'
import type { GameState } from './state'

/** A new life with an ordinary adult's Presence (a newborn's own is tiny). */
const newRun = (seed = 'npc') => {
  const s = createRun({ runId: 'r', seed, world: TEST_WORLD })
  s.character.stats.Presence.base = 10
  return s
}
function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}
const toYouth = (s: GameState) =>
  act(s, { type: 'skip', seasons: 40 }, { type: 'skip', seasons: 20 })

describe('NPC population', () => {
  it('fills every resident slot at birth with adults', () => {
    const s = newRun()
    const slots = TEST_WORLD.locations.reduce((n, l) => n + l.residents.length, 0)
    expect(s.npcs).toHaveLength(slots)
    for (const npc of s.npcs) {
      expect(npcAgeYears(s, npc)).toBeGreaterThanOrEqual(16)
      expect(npc.alive).toBe(true)
      expect(npc.metAt).toBeNull()
    }
    expect(
      npcsHere(s)
        .map((n) => n.role)
        .sort(),
    ).toEqual(['elder', 'farmer', 'healer', 'hunter', 'smith'])
  })

  it('respects role minimum ages, at birth and for replacements', () => {
    let s = newRun()
    const elders = () => s.npcs.filter((n) => n.alive && n.role === 'elder')
    expect(npcAgeYears(s, elders()[0]!)).toBeGreaterThanOrEqual(50)
    for (let i = 0; i < 6; i++) s = act(s, { type: 'skip', seasons: 40 })
    for (const e of elders()) expect(npcAgeYears(s, e)).toBeGreaterThanOrEqual(50)
  })

  it('NPCs age and die over decades, and replacements keep every slot filled', () => {
    let s = newRun()
    for (let i = 0; i < 8; i++) s = act(s, { type: 'skip', seasons: 40 })
    const dead = s.npcs.filter((n) => !n.alive)
    expect(dead.length).toBeGreaterThan(0)
    for (const n of dead) expect(n.deathTime).not.toBeNull()
    for (const loc of TEST_WORLD.locations) {
      const living = s.npcs
        .filter((n) => n.alive && n.homeLocationId === loc.id)
        .map((n) => n.role)
        .sort()
      expect(living).toEqual(loc.residents.map((r) => r.role).sort())
    }
  })

  it('deaths of strangers elsewhere are not logged', () => {
    let s = act(newRun(), { type: 'skip', seasons: 40 }, { type: 'skip', seasons: 40 })
    s = act(s, ...Array.from({ length: 6 }, () => ({ type: 'skip', seasons: 40 }) as const))
    const elsewhereStrangers = s.npcs.filter(
      (n) => !n.alive && n.metAt === null && n.homeLocationId !== 'ashmere',
    )
    for (const n of elsewhereStrangers) {
      expect(s.log.some((e) => e.text.startsWith(`${n.name}, the`))).toBe(false)
    }
  })
})

describe('talking', () => {
  it('first talk meets the NPC; it changes disposition and memory', () => {
    const s = newRun()
    const npc = npcsHere(s)[0]!
    const r = applyAction(s, { type: 'talk', npcId: npc.id })
    const after = r.state.npcs.find((n) => n.id === npc.id)!
    expect(after.metAt).toBe(s.clock + 30)
    expect(after.memories[0]!.kind).toBe('met')
    expect(after.memories).toHaveLength(2)
    expect(after.disposition).not.toBe(npc.disposition)
    expect(r.entries[0]!.text).toContain(`You meet ${npc.name}`)
    expect(r.state.clock - s.clock).toBe(30)
  })

  it('good talks raise faction reputation', () => {
    let s = newRun('rep')
    const elder = npcsHere(s).find((n) => n.role === 'elder')!
    const before = s.reputation.council!
    for (let i = 0; i < 10; i++) s = act(s, { type: 'talk', npcId: elder.id })
    expect(s.reputation.council!).toBeGreaterThan(before)
  })

  it('memory is capped and the NPC remembers you after a long absence', () => {
    let s = newRun()
    const npc = npcsHere(s)[0]!
    for (let i = 0; i < MEMORY_LIMIT + 5; i++) s = act(s, { type: 'talk', npcId: npc.id })
    expect(s.npcs.find((n) => n.id === npc.id)!.memories).toHaveLength(MEMORY_LIMIT)
    s = act(s, { type: 'skip', seasons: 4 })
    expect(s.npcs.find((n) => n.id === npc.id)!.alive).toBe(true)
    const r = applyAction(s, { type: 'talk', npcId: npc.id })
    expect(r.entries[0]!.text).toContain(`${npc.name} remembers you from`)
  })

  it('cannot talk to someone who is elsewhere', () => {
    const s = newRun()
    const far = s.npcs.find((n) => n.homeLocationId === 'kingsford')!
    expect(() => applyAction(s, { type: 'talk', npcId: far.id })).toThrow(InvalidActionError)
  })

  it('Presence improves the odds', () => {
    const s = newRun()
    const npc = npcsHere(s)[0]!
    s.character.stats.Presence.base = 3
    const low = talkChance(s, npc)
    s.character.stats.Presence.base = 15
    expect(talkChance(s, npc)).toBeGreaterThan(low)
  })
})

describe('companions', () => {
  it('requires trust and adulthood, follows you, and goes home when dismissed', () => {
    let s = newRun()
    const npc = npcsHere(s).find((n) => n.role === 'hunter')!
    expect(() => applyAction(s, { type: 'recruit', npcId: npc.id })).toThrow(/too young/)
    s = toYouth(s)
    const target = s.npcs.find((n) => n.id === npc.id)!
    expect(target.alive).toBe(true)
    target.disposition = RECRUIT_MIN_DISPOSITION - 1
    expect(() => applyAction(s, { type: 'recruit', npcId: npc.id })).toThrow(/trust/)
    target.disposition = RECRUIT_MIN_DISPOSITION
    s = act(s, { type: 'recruit', npcId: npc.id }, { type: 'travel', to: 'kingsford' })
    expect(s.companions).toEqual([npc.id])
    expect(s.npcs.find((n) => n.id === npc.id)!.locationId).toBe('kingsford')
    expect(npcsHere(s)[0]!.id).toBe(npc.id)
    s = act(s, { type: 'dismiss', npcId: npc.id })
    expect(s.companions).toEqual([])
    expect(s.npcs.find((n) => n.id === npc.id)!.locationId).toBe('ashmere')
  })
})
