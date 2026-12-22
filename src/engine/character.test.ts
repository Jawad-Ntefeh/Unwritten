import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import {
  derivedStats,
  effectiveStat,
  effectiveWorldStat,
  findSkill,
  skillXpToNext,
} from './character'
import { ageCapUnits, currentUnits } from './growth'
import { POTENTIAL_ROLL, STAT_UNIT } from './growthConfig'
import { applyAction, createRun, InvalidActionError } from './engine'
import { BASE_ODDS, ODDS_SCALE, RARITIES, rarityAtLeast } from './rarity'
import { CORE_STATS, type GameState } from './state'

const newRun = (seed = 'char') => createRun({ runId: 'r', seed, world: TEST_WORLD_UNFATED })
function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}
/** Skips 30 years: the test world's Prime starts at 24. */
const toPrime = (s: GameState) =>
  act(s, ...Array.from({ length: 3 }, () => ({ type: 'skip', seasons: 40 }) as const))
const practiseWeeks = (skillId: string, weeks: number): Action[] =>
  Array.from({ length: weeks }, () => ({ type: 'practice', skillId, hours: 168 }) as const)
const talentRarity = (s: GameState) =>
  TEST_WORLD.talents.find((t) => t.id === s.character.talentId)!.rarity

describe('birth', () => {
  it('rolls a hidden potential per stat and a newborn share of it, deterministically', () => {
    const s = newRun()
    const max = POTENTIAL_ROLL.dice * POTENTIAL_ROLL.sides + POTENTIAL_ROLL.plus + 6
    for (const stat of CORE_STATS) {
      const p = s.character.stats[stat]
      expect(p.potential).toBeGreaterThanOrEqual(POTENTIAL_ROLL.dice + POTENTIAL_ROLL.plus)
      expect(p.potential).toBeLessThanOrEqual(max)
      expect(p.base).toBeGreaterThanOrEqual(1)
      expect(p.base).toBeLessThanOrEqual(Math.floor((p.potential * 35) / 100))
      expect(p.trained).toBe(0)
      expect(p.breakthrough).toBe(0)
    }
    expect(s.character.worldStats.aether!.base).toBeGreaterThanOrEqual(0)
    expect(s.character.worldStats.aether!.base).toBeLessThanOrEqual(5)
    expect(s.character.fatigue).toEqual({})
    expect(TEST_WORLD.talents.some((t) => t.id === s.character.talentId)).toBe(true)
    expect(s.rarestFind?.label).toMatch(/^Talent: /)
    expect(newRun().character).toEqual(s.character)
  })

  it('talent rarities follow the odds table across many births', () => {
    const n = 3000
    const counts: Record<string, number> = {}
    for (let i = 0; i < n; i++) {
      const r = talentRarity(newRun(`births-${i}`))
      counts[r] = (counts[r] ?? 0) + 1
    }
    // Luck at birth nudges odds slightly, so allow a little slack.
    expect(counts.Common! / n).toBeGreaterThan(0.55)
    expect(counts.Common! / n).toBeLessThan(0.65)
    expect(counts.Uncommon! / n).toBeGreaterThan(0.21)
    expect(counts.Uncommon! / n).toBeLessThan(0.29)
    expect((counts.Legendary ?? 0) + (counts.Mythic ?? 0)).toBeLessThan(n * 0.025)
    expect(counts.Unwritten).toBeUndefined()
    expect(RARITIES.reduce((s, r) => s + BASE_ODDS[r], 0)).toBe(ODDS_SCALE)
  })
})

describe('effective and derived stats', () => {
  it('physical stats decline with age; mind does not', () => {
    const child = newRun()
    child.character.talentId = 'steady-breath' // Spirit +1 only
    child.character.stats.Body.base = 10
    child.character.stats.Mind.base = 10
    expect(effectiveStat(child, 'Body')).toBe(10)
    const adult = { ...child, life: { ...child.life, chapter: 'Prime' as const } }
    expect(effectiveStat(adult, 'Body')).toBe(10)
    const old = { ...child, life: { ...child.life, chapter: 'Twilight' as const } }
    expect(effectiveStat(old, 'Body')).toBe(8) // 80%
    expect(effectiveStat(old, 'Mind')).toBe(10)
  })

  it('talent and title bonuses add to stats', () => {
    const s = newRun()
    s.life.chapter = 'Prime'
    s.character.talentId = 'dragon-heart' // Body +4, Spirit +2
    s.character.stats.Body.base = 10
    s.character.titles.push({ defId: 'iron-discipline', acquiredAt: 0 }) // Body +1
    expect(effectiveStat(s, 'Body')).toBe(15)
  })

  it('derived pools follow the stats', () => {
    const s = newRun()
    s.life.chapter = 'Prime'
    s.character.talentId = 'bookish'
    for (const stat of CORE_STATS) s.character.stats[stat].base = 10
    expect(derivedStats(s)).toEqual({ maxHp: 90, maxStamina: 80, maxFocus: 80 })
  })

  it('world stats include talent bonuses', () => {
    const s = newRun()
    s.character.talentId = 'heaven-meridians' // aether +3
    s.character.worldStats.aether!.base = 2
    expect(effectiveWorldStat(s, 'aether')).toBe(5)
  })
})

describe('training', () => {
  const units = (s: GameState, stat: 'Body' | 'Mind') => currentUnits(s.character.stats[stat])

  it('costs time and Focus; when Focus runs dry the hours are rest', () => {
    const s = toPrime(newRun())
    s.character.talentId = 'bookish'
    const after = act(s, { type: 'train', target: 'Mind', hours: 168 })
    expect(after.clock - s.clock).toBe(168 * 60)
    expect(units(after, 'Mind')).toBeGreaterThan(units(s, 'Mind'))
    const text = after.log.at(-1)!.text
    const worked = Number(/for (\d+) hours/.exec(text)![1])
    expect(worked).toBeGreaterThan(10)
    expect(worked).toBeLessThan(168)
    expect(text).toContain('recovering')
  })

  it('a week of training is a small step, not a leap', () => {
    const s = toPrime(newRun())
    const after = act(s, { type: 'train', target: 'Body', hours: 168 })
    const gained = units(after, 'Body') - units(s, 'Body')
    expect(gained).toBeGreaterThan(0)
    expect(gained).toBeLessThan(2 * STAT_UNIT)
  })

  it('repeating the same training gives less until the character rests', () => {
    const s = toPrime(newRun())
    const one = act(s, { type: 'train', target: 'Body', hours: 24 })
    const two = act(one, { type: 'train', target: 'Body', hours: 24 })
    const first = units(one, 'Body') - units(s, 'Body')
    const second = units(two, 'Body') - units(one, 'Body')
    expect(one.character.fatigue.Body).toBeGreaterThan(0)
    expect(second).toBeLessThan(first)
    const rested = act(one, { type: 'daily', hours: 168 })
    expect(rested.character.fatigue.Body).toBeUndefined()
    // Mind is not tired by Body work.
    expect(one.character.fatigue.Mind).toBeUndefined()
  })

  it('a child cannot train past the Childhood share of potential', () => {
    let s = newRun()
    for (let i = 0; i < 120; i++) s = act(s, { type: 'train', target: 'Body', hours: 168 })
    expect(s.life.chapter).toBe('Childhood')
    const p = s.character.stats.Body
    expect(currentUnits(p)).toBeLessThanOrEqual(ageCapUnits(s, { kind: 'core', stat: 'Body' }))
    expect((p.base + p.trained) * 100).toBeLessThanOrEqual(p.potential * 35)
    // The player is told why it stalls, without numbers.
    const last = s.log.findLast((e) => e.kind === 'train')!.text
    expect(last).toMatch(/years hold you back|worn out/)
    expect(last.replace(/\d+ hours/, '')).not.toMatch(/\d/)
  })

  it('gains crawl near the cap', () => {
    const far = toPrime(newRun())
    const near = structuredClone(far)
    const p = near.character.stats.Body
    p.base = p.potential - 2
    const gain = (s: GameState) =>
      units(act(s, { type: 'train', target: 'Body', hours: 24 }), 'Body') - units(s, 'Body')
    expect(gain(near) * 10).toBeLessThan(gain(far))
  })

  it('talent growth multipliers apply', () => {
    const plain = toPrime(newRun())
    plain.character.talentId = 'bookish'
    const gifted = structuredClone(plain)
    gifted.character.talentId = 'ironblood' // Body growth x1.3
    const p = act(plain, { type: 'train', target: 'Body', hours: 24 })
    const g = act(gifted, { type: 'train', target: 'Body', hours: 24 })
    expect(units(g, 'Body') - units(gifted, 'Body')).toBeGreaterThan(
      units(p, 'Body') - units(plain, 'Body'),
    )
  })

  it('trains world stats by id', () => {
    const s = toPrime(newRun())
    const after = act(s, { type: 'train', target: 'aether', hours: 50 })
    expect(currentUnits(after.character.worldStats.aether!)).toBeGreaterThan(
      currentUnits(s.character.worldStats.aether!),
    )
  })

  it('rejects unknown targets without spending time', () => {
    const s = newRun()
    expect(() => applyAction(s, { type: 'train', target: 'Charisma', hours: 8 })).toThrow(
      InvalidActionError,
    )
  })

  it('an interrupted session only spends the hours up to the interruption', () => {
    let s = toPrime(newRun())
    s = act(s, { type: 'debug/scheduleFated', inDays: 1, title: 'Interruption' })
    const r = applyAction(s, { type: 'train', target: 'Mind', hours: 168 })
    expect(r.interruptedBy).toBeDefined()
    expect(r.state.clock - s.clock).toBeLessThanOrEqual(24 * 60)
  })
})

describe('skills', () => {
  it('practising a learnable skill learns it, then levels it', () => {
    const s = toPrime(newRun())
    s.character.talentId = 'bookish'
    expect(skillXpToNext(1)).toBe(100)
    const first = act(s, { type: 'practice', skillId: 'haggling', hours: 5 })
    // Five fresh hours: 50 xp, paid from Focus (haggling is social).
    expect(findSkill(first, 'haggling')).toMatchObject({ level: 1, xp: 50 })
    expect(first.character.pools.focus).toBeLessThan(s.character.pools.focus)
    expect(first.clock - s.clock).toBe(5 * 60)
    const later = act(first, { type: 'practice', skillId: 'haggling', hours: 30 })
    expect(findSkill(later, 'haggling')!.level).toBe(2)
  })

  it('practice without Focus or Stamina left is rest', () => {
    const s = toPrime(newRun())
    s.character.pools.focus = 0
    const r = applyAction(s, { type: 'practice', skillId: 'haggling', hours: 1 })
    expect(findSkill(r.state, 'haggling')).toBeUndefined()
    expect(r.entries.at(-1)!.text).toContain('too worn out')
  })

  it('cannot practise skills that must be awakened or evolved', () => {
    const s = newRun()
    expect(() => applyAction(s, { type: 'practice', skillId: 'ember-palm', hours: 8 })).toThrow(
      InvalidActionError,
    )
    expect(() => applyAction(s, { type: 'practice', skillId: 'flowing-blade', hours: 8 })).toThrow(
      InvalidActionError,
    )
    expect(() => applyAction(s, { type: 'practice', skillId: 'nope', hours: 8 })).toThrow(
      InvalidActionError,
    )
  })

  it('evolves at the milestone when the hidden requirement is met', () => {
    const s = toPrime(newRun())
    s.character.stats.Agility.base = 15
    const after = act(s, ...practiseWeeks('swordplay', 3))
    expect(findSkill(after, 'swordplay')).toBeUndefined()
    const evolved = findSkill(after, 'flowing-blade')!
    expect(evolved.level).toBeGreaterThanOrEqual(5)
    expect(
      after.log.some((e) => e.text.includes('[EVOLUTION] Swordplay evolves into Flowing Blade')),
    ).toBe(true)
    expect(rarityAtLeast(after.rarestFind!.rarity, 'Rare')).toBe(true)
  })

  it('does not evolve when the requirement is not met', () => {
    const s = toPrime(newRun())
    s.character.stats.Agility.base = 3
    s.character.talentId = 'bookish'
    const after = act(s, ...practiseWeeks('swordplay', 6))
    expect(findSkill(after, 'swordplay')!.level).toBeGreaterThanOrEqual(5)
    expect(findSkill(after, 'flowing-blade')).toBeUndefined()
  })
})

describe('awakening', () => {
  it('happens once, when Youth begins', () => {
    const s = act(newRun(), { type: 'skip', seasons: 40 }, { type: 'skip', seasons: 40 })
    expect(s.character.awakened).toBe(true)
    expect(s.log.filter((e) => e.kind === 'awakening')).toHaveLength(1)
    const chapterAt = s.log.findIndex((e) => e.text.includes('begins: Youth'))
    const awakenAt = s.log.findIndex((e) => e.kind === 'awakening')
    expect(awakenAt).toBe(chapterAt + 1)
    expect(s.pity.skill).toBeDefined()
    expect(s.character.skills).toHaveLength(1)
  })

  it('debug awakening rolls again with soft pity carried over', () => {
    let s = newRun()
    for (let i = 0; i < 6; i++) s = act(s, { type: 'debug/awaken' })
    expect(s.log.filter((e) => e.kind === 'awakening')).toHaveLength(6)
    expect(s.character.skills.length).toBeGreaterThan(0)
    expect(s.pity.skill).toBeGreaterThanOrEqual(0)
  })

  it('awakened skills are always from the awakening pool', () => {
    for (let i = 0; i < 40; i++) {
      const s = act(newRun(`awake-${i}`), { type: 'debug/awaken' })
      const def = TEST_WORLD.skills.find((d) => d.id === s.character.skills[0]?.defId)
      expect(def?.awakenable).toBe(true)
    }
  })
})

describe('titles', () => {
  it('Coming of Age is earned when Youth begins and gives its passive', () => {
    const s = act(newRun(), { type: 'skip', seasons: 40 }, { type: 'skip', seasons: 40 })
    expect(s.character.titles.map((t) => t.defId)).toContain('coming-of-age')
    expect(s.log.some((e) => e.text.startsWith('[TITLE] Earned: Coming of Age'))).toBe(true)
  })

  it('Apprentice is earned at skill level 5, once', () => {
    let s = toPrime(newRun())
    s.character.stats.Agility.base = 3
    s = act(s, ...practiseWeeks('swordplay', 6), { type: 'scene', minutes: 5 })
    expect(s.character.titles.filter((t) => t.defId === 'apprentice')).toHaveLength(1)
  })
})
