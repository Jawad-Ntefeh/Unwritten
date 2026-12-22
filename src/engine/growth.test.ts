import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../content/testWorld'
import { applyAction, createRun } from './engine'
import {
  ageCapUnits,
  currentUnits,
  diminish,
  effectivePotential,
  levelUpGain,
  naturalGrowthSeason,
  potentialPercent,
  rollPotential,
  statHint,
  unwrittenBreakthrough,
} from './growth'
import { AGE_CAP_PERCENT, POTENTIAL_ROLL, STAT_UNIT, UNWRITTEN_BREAKTHROUGH } from './growthConfig'
import { Rng } from './rng'
import { CORE_STATS, type GameState } from './state'

const newRun = (seed = 'growth') => createRun({ runId: 'r', seed, world: TEST_WORLD_UNFATED })
const body = { kind: 'core', stat: 'Body' } as const
const atChapter = (s: GameState, chapter: GameState['life']['chapter']) => {
  s.life.chapter = chapter
  return s
}

describe('potential', () => {
  it('is typically 18 to 30', () => {
    const rng = Rng.fromSeed('potentials')
    const rolls = Array.from({ length: 2000 }, () => rollPotential(rng))
    const lo = POTENTIAL_ROLL.dice + POTENTIAL_ROLL.plus
    expect(Math.min(...rolls)).toBe(lo)
    expect(Math.max(...rolls)).toBe(
      POTENTIAL_ROLL.dice * POTENTIAL_ROLL.sides + POTENTIAL_ROLL.plus,
    )
    const typical = rolls.filter((r) => r >= 18 && r <= 30).length
    expect(typical / rolls.length).toBeGreaterThan(0.9)
  })

  it('talent passives and breakthroughs raise it', () => {
    const s = atChapter(newRun(), 'Prime')
    s.character.talentId = 'bookish'
    const rolled = s.character.stats.Body.potential
    expect(effectivePotential(s, body)).toBe(rolled)
    s.character.talentId = 'dragon-heart' // Legendary: Body potential +3
    expect(effectivePotential(s, body)).toBe(rolled + 3)
    s.character.stats.Body.breakthrough = 2
    expect(effectivePotential(s, body)).toBe(rolled + 5)
  })

  it('becoming Unwritten loosens every limit', () => {
    const s = newRun()
    const before = CORE_STATS.map((c) => s.character.stats[c].breakthrough)
    unwrittenBreakthrough(s)
    CORE_STATS.forEach((c, i) =>
      expect(s.character.stats[c].breakthrough).toBe(before[i]! + UNWRITTEN_BREAKTHROUGH),
    )
  })
})

describe('age caps and diminishing returns', () => {
  it('caps follow the chapter as a share of potential', () => {
    const s = newRun()
    s.character.talentId = 'bookish'
    const pot = s.character.stats.Body.potential * STAT_UNIT
    for (const chapter of ['Childhood', 'Youth', 'Prime'] as const) {
      expect(ageCapUnits(s, body, chapter)).toBe(Math.floor((pot * AGE_CAP_PERCENT[chapter]) / 100))
    }
  })

  it('growth is fast far from the cap and crawls near it', () => {
    const cap = 20 * STAT_UNIT
    expect(diminish(1000, 0, cap)).toBe(1000)
    expect(diminish(1000, cap / 2, cap)).toBe(250)
    expect(diminish(1000, cap - STAT_UNIT, cap)).toBe(2)
    expect(diminish(1000, cap, cap)).toBe(0)
  })
})

describe('natural growth', () => {
  it('a life without training ends near an ordinary adult, not a champion', () => {
    let s = newRun()
    for (let i = 0; i < 3; i++) s = applyAction(s, { type: 'skip', seasons: 40 }).state
    expect(s.life.chapter).toBe('Prime')
    for (const stat of CORE_STATS) {
      const p = s.character.stats[stat]
      expect(p.trained).toBe(0)
      expect(p.base + p.trained).toBeGreaterThanOrEqual(5)
      expect(p.base + p.trained).toBeLessThanOrEqual(15)
      expect(potentialPercent(s, { kind: 'core', stat })).toBeLessThanOrEqual(46)
    }
  })

  it('never passes the age cap', () => {
    const s = newRun()
    s.character.stats.Body.base = Math.floor((s.character.stats.Body.potential * 35) / 100)
    const before = currentUnits(s.character.stats.Body)
    for (let i = 0; i < 20; i++) naturalGrowthSeason(s)
    expect(currentUnits(s.character.stats.Body)).toBeLessThanOrEqual(
      Math.max(before, ageCapUnits(s, body)),
    )
  })
})

describe('level-ups', () => {
  it('are rolled on the rarity table: mostly +0 or +1, rarely a breakthrough', () => {
    const counts = { points: [0, 0, 0, 0], breakthroughs: 0 }
    const rng = Rng.fromSeed('levels')
    for (let i = 0; i < 5000; i++) {
      const s = atChapter(newRun(), 'Prime')
      s.character.stats.Body.base = 5
      const g = levelUpGain(s, 'combat', 10, rng)
      expect(g.stat).toBe('Body')
      counts.points[g.points]! += 1
      if (g.breakthrough > 0) counts.breakthroughs += 1
    }
    expect((counts.points[0]! + counts.points[1]!) / 5000).toBeGreaterThan(0.8)
    expect(counts.breakthroughs / 5000).toBeLessThan(0.02)
    expect(counts.breakthroughs).toBeGreaterThan(0)
  })

  it('give little near the cap', () => {
    const rng = Rng.fromSeed('near')
    let total = 0
    for (let i = 0; i < 200; i++) {
      const s = atChapter(newRun(), 'Prime')
      s.character.stats.Body.base = s.character.stats.Body.potential - 1
      total += levelUpGain(s, 'combat', 10, rng).points
    }
    expect(total).toBeLessThan(10)
  })
})

describe('hints', () => {
  it('speak in words, never numbers', () => {
    const s = atChapter(newRun(), 'Prime')
    s.character.talentId = 'bookish'
    const p = s.character.stats.Body
    p.base = 1
    expect(statHint(s, 'Body')).toBe('You feel you have barely begun.')
    p.base = p.potential
    expect(statHint(s, 'Body')).toBe('Your body has reached its limit.')
    s.life.chapter = 'Childhood'
    p.base = Math.floor((p.potential * 35) / 100)
    p.xp = STAT_UNIT - 1
    expect(statHint(s, 'Body')).toContain('as far as your years allow')
    for (const stat of CORE_STATS) expect(statHint(s, stat)).not.toMatch(/\d/)
  })
})
