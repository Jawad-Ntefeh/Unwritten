import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import {
  derivedStats,
  effectiveStat,
  effectiveWorldStat,
  findSkill,
  skillXpToNext,
  statPointCost,
  TRAINED_CAP,
} from './character'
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
const talentRarity = (s: GameState) =>
  TEST_WORLD.talents.find((t) => t.id === s.character.talentId)!.rarity

describe('birth', () => {
  it('rolls base stats 3-15, world stats in range and a talent, deterministically', () => {
    const s = newRun()
    for (const stat of CORE_STATS) {
      const p = s.character.stats[stat]
      expect(p.base).toBeGreaterThanOrEqual(3)
      expect(p.base).toBeLessThanOrEqual(15)
      expect(p.trained).toBe(0)
    }
    expect(s.character.worldStats.aether!.base).toBeGreaterThanOrEqual(0)
    expect(s.character.worldStats.aether!.base).toBeLessThanOrEqual(5)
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
  it('physical stats grow with the body; mind does not', () => {
    const child = newRun()
    child.character.talentId = 'steady-breath' // Spirit +1 only
    child.character.stats.Body.base = 10
    child.character.stats.Mind.base = 10
    expect(effectiveStat(child, 'Body')).toBe(5) // Childhood bodyFactor 0.5
    expect(effectiveStat(child, 'Mind')).toBe(10)
    const adult = { ...child, life: { ...child.life, chapter: 'Prime' as const } }
    expect(effectiveStat(adult, 'Body')).toBe(10)
    const old = { ...child, life: { ...child.life, chapter: 'Twilight' as const } }
    expect(effectiveStat(old, 'Body')).toBe(7) // 0.65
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
  it('turns hours into trained points with a rising cost', () => {
    expect(statPointCost(0)).toBe(100)
    expect(statPointCost(4)).toBe(500)
    const s = toPrime(newRun())
    s.character.talentId = 'bookish' // no Mind growth bonus
    const after = act(s, { type: 'train', target: 'Mind', hours: 168 })
    // 168h * 5 xp = 840 xp: costs 100+200+300 = 600 -> 3 points, 240 left
    expect(after.character.stats.Mind.trained).toBe(3)
    expect(after.character.stats.Mind.xp).toBe(240)
    expect(after.clock - s.clock).toBe(168 * 60)
    expect(after.log.at(-1)!.text).toContain('Mind +3')
  })

  it('children learn faster than adults', () => {
    const child = newRun()
    child.character.talentId = 'bookish'
    const adult = toPrime(newRun())
    adult.character.talentId = 'bookish'
    const c = act(child, { type: 'train', target: 'Mind', hours: 100 }).character.stats.Mind
    const a = act(adult, { type: 'train', target: 'Mind', hours: 100 }).character.stats.Mind
    expect(c.trained * 1000 + c.xp).toBeGreaterThan(a.trained * 1000 + a.xp)
  })

  it('talent growth multipliers apply', () => {
    const plain = toPrime(newRun())
    plain.character.talentId = 'bookish'
    const gifted = structuredClone(plain)
    gifted.character.talentId = 'ironblood' // Body growth x1.3
    const p = act(plain, { type: 'train', target: 'Body', hours: 100 }).character.stats.Body
    const g = act(gifted, { type: 'train', target: 'Body', hours: 100 }).character.stats.Body
    expect(p.trained).toBe(2) // 500 xp: 100 + 200, next costs 300
    expect(g.trained).toBe(3) // 650 xp: 100 + 200 + 300
  })

  it('stops at the training cap', () => {
    const s = newRun()
    s.character.stats.Body.trained = TRAINED_CAP
    const after = act(s, { type: 'train', target: 'Body', hours: 168 })
    expect(after.character.stats.Body.trained).toBe(TRAINED_CAP)
    expect(after.character.stats.Body.xp).toBe(0)
  })

  it('trains world stats by id', () => {
    const s = toPrime(newRun())
    const after = act(s, { type: 'train', target: 'aether', hours: 50 })
    expect(after.character.worldStats.aether!.trained).toBeGreaterThan(0)
  })

  it('rejects unknown targets without spending time', () => {
    const s = newRun()
    expect(() => applyAction(s, { type: 'train', target: 'Charisma', hours: 8 })).toThrow(
      InvalidActionError,
    )
  })

  it('an interrupted session only counts the hours spent', () => {
    let s = toPrime(newRun())
    s.character.talentId = 'bookish'
    s = act(s, { type: 'debug/scheduleFated', inDays: 1, title: 'Interruption' })
    const r = applyAction(s, { type: 'train', target: 'Mind', hours: 168 })
    expect(r.interruptedBy).toBeDefined()
    expect(r.state.character.stats.Mind.trained).toBe(1) // 24h -> 120 xp -> 1 point
  })
})

describe('skills', () => {
  it('practising a learnable skill learns it, then levels it', () => {
    const s = toPrime(newRun())
    s.character.talentId = 'bookish'
    expect(skillXpToNext(1)).toBe(100)
    const after = act(s, { type: 'practice', skillId: 'haggling', hours: 30 })
    const skill = findSkill(after, 'haggling')!
    // 300 xp: 100 to L2, then 200 toward the 400 needed for L3
    expect(skill.level).toBe(2)
    expect(skill.xp).toBe(200)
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
    const after = act(
      s,
      { type: 'practice', skillId: 'swordplay', hours: 168 },
      { type: 'practice', skillId: 'swordplay', hours: 168 },
    )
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
    const after = act(
      s,
      { type: 'practice', skillId: 'swordplay', hours: 168 },
      { type: 'practice', skillId: 'swordplay', hours: 168 },
    )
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
    s = act(
      s,
      { type: 'practice', skillId: 'swordplay', hours: 168 },
      { type: 'practice', skillId: 'swordplay', hours: 168 },
      { type: 'scene', minutes: 5 },
    )
    expect(s.character.titles.filter((t) => t.defId === 'apprentice')).toHaveLength(1)
  })
})
