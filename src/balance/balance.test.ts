import { describe, expect, it } from 'vitest'
import { GENRES } from '../content/genres'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import { BASE_ODDS, createRun, ODDS_SCALE, RARITIES, talentDef } from '../engine'
import { fightWorld, simulateFight, summarizeFights } from './fights'
import { simulateBatch, simulateLife } from './simulate'
import { histogram, percent, samplesToCsv, spread, summarize } from './summary'
import { checkTargets } from './targets'

const template = GENRES[0]!

describe('simulated lives', () => {
  it('are deterministic', () => {
    const opts = {
      world: TEST_WORLD,
      seed: 'same',
      policy: 'adventurer',
      stance: 'follow',
    } as const
    expect(simulateLife(opts)).toEqual(simulateLife(opts))
  })

  it('end for every bot, within the life length the game promises', () => {
    for (const policy of ['drifter', 'adventurer', 'scholar'] as const) {
      const s = simulateLife({ world: TEST_WORLD, seed: `end-${policy}`, policy, stance: 'random' })
      expect(s.ended, policy).toBe(true)
      expect(s.ageAtDeath).toBeLessThanOrEqual(130)
      if (!s.diedInCombat) expect(s.ageAtDeath).toBeGreaterThanOrEqual(30)
      expect(s.refused / s.actions).toBeLessThan(0.1)
    }
  })

  it('an adventurer lives a fuller life than a drifter', () => {
    const drifter = simulateLife({
      world: TEST_WORLD_UNFATED,
      seed: 'full',
      policy: 'drifter',
      stance: 'follow',
    })
    const adventurer = simulateLife({
      world: TEST_WORLD_UNFATED,
      seed: 'full',
      policy: 'adventurer',
      stance: 'follow',
    })
    expect(adventurer.skills).toBeGreaterThan(drifter.skills)
    expect(adventurer.actions).toBeGreaterThan(drifter.actions)
  })

  it('stops a life at the action limit and says so', () => {
    const s = simulateLife({
      world: TEST_WORLD,
      seed: 'cap',
      policy: 'adventurer',
      stance: 'follow',
      maxActions: 5,
    })
    expect(s).toMatchObject({ ended: false, actions: 5, cause: 'still alive' })
  })

  it('a batch gives each life its own world and seed', () => {
    const batch = simulateBatch({
      template,
      baseSeed: 'b',
      lives: 3,
      policy: 'drifter',
      stance: 'follow',
    })
    expect(batch.map((s) => s.seed)).toEqual(['b-1', 'b-2', 'b-3'])
    expect(new Set(batch.map((s) => s.worldName)).size).toBeGreaterThan(1)
  })
})

describe('summaries', () => {
  it('compute spreads and shares', () => {
    expect(spread([5, 1, 3, 2, 4])).toEqual({ min: 1, p10: 1, median: 3, p90: 5, max: 5, mean: 3 })
    expect(spread([])).toMatchObject({ median: 0 })
    expect(histogram(['a', 'b', 'a'])).toEqual({ a: 2, b: 1 })
    expect(percent(1, 3)).toBe(33.3)
    expect(percent(1, 0)).toBe(0)
  })

  it('sum up a batch and export it', () => {
    const batch = simulateBatch({
      template,
      baseSeed: 'sum',
      lives: 4,
      policy: 'drifter',
      stance: 'follow',
    })
    const s = summarize(batch)
    expect(s.lives).toBe(4)
    expect(Object.values(s.endings).reduce((a, b) => a + (b ?? 0), 0)).toBe(4)
    const csv = samplesToCsv(batch).split('\n')
    expect(csv).toHaveLength(5)
    expect(csv[0]).toContain('ageAtDeath')
  })

  it('are checked against the targets that apply', () => {
    const batch = simulateBatch({
      template,
      baseSeed: 't',
      lives: 5,
      policy: 'drifter',
      stance: 'follow',
    })
    const results = checkTargets(summarize(batch), 'drifter', 'follow')
    const ids = results.map((r) => r.id)
    expect(ids).toContain('lives-end')
    expect(ids).toContain('life-length')
    expect(ids).not.toContain('combat-deaths')
    expect(results.find((r) => r.id === 'lives-end')!.ok).toBe(true)
  })
})

describe('fight simulator', () => {
  const world = fightWorld({ template, worldSeed: 'fights' })
  const run = (enemyId: string, age: number, n = 12) =>
    summarizeFights(
      Array.from({ length: n }, (_, i) =>
        simulateFight(
          world,
          { template, worldSeed: 'fights', enemyId, age, fights: n, upbringing: 'idle' },
          i,
        ),
      ),
    )

  it('is deterministic and covers every fight', () => {
    const enemy = world.enemies[0]!.id
    expect(run(enemy, 20, 4)).toEqual(run(enemy, 20, 4))
    expect(run(enemy, 20, 4).fights).toBe(4)
  })

  it('the weakest enemy is easy for a grown person and the strongest is deadly', () => {
    const byTier = [...world.enemies].sort((a, b) => a.tier - b.tier)
    expect(run(byTier[0]!.id, 25).wonRate).toBeGreaterThanOrEqual(90)
    expect(run(byTier.at(-1)!.id, 25).diedRate).toBeGreaterThanOrEqual(50)
  })
})

describe('rarity guard rails', () => {
  it('innate talents at birth follow the odds table', () => {
    const n = 3000
    const counts = histogram(
      Array.from({ length: n }, (_, i) => {
        const s = createRun({ runId: 'r', seed: `talent-${i}`, world: TEST_WORLD_UNFATED })
        return talentDef(s.world, s.character.talentId).rarity
      }),
    )
    // Luck nudges the odds a little either way; allow for that and for chance.
    const common = ((counts.Common ?? 0) * ODDS_SCALE) / n
    expect(Math.abs(common - BASE_ODDS.Common)).toBeLessThan(ODDS_SCALE * 0.05)
    const legendaryPlus = RARITIES.slice(4).reduce((s, r) => s + (counts[r] ?? 0), 0)
    expect(legendaryPlus / n).toBeLessThan(0.03)
    expect(counts.Unwritten ?? 0).toBe(0)
  })
})

describe('causes of death', () => {
  it('group by killer, not by place', () => {
    const base = simulateBatch({
      template,
      baseSeed: 'c',
      lives: 1,
      policy: 'drifter',
      stance: 'follow',
    })[0]!
    const s = summarize([
      { ...base, cause: 'killed by Wolf near Ashmere' },
      { ...base, cause: 'killed by Wolf near the road' },
      { ...base, cause: 'of old age, in your sleep', ageAtDeath: 80 },
    ])
    expect(s.causes).toEqual({ 'killed by Wolf': 2, 'of old age': 1 })
  })
})
