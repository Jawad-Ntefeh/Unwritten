import { describe, expect, it } from 'vitest'
import {
  BASE_ODDS,
  ODDS_SCALE,
  PITY_RULES,
  RARITIES,
  rarityTable,
  rollRarity,
  formatOdds,
  type Rarity,
} from './rarity'
import { Rng } from './rng'

const sum = (t: Record<Rarity, number>) => RARITIES.reduce((s, r) => s + t[r], 0)

describe('rarity table', () => {
  it('base odds match the design table', () => {
    expect(rarityTable({ category: 'loot' })).toEqual(BASE_ODDS)
    expect(formatOdds(BASE_ODDS.Rare)).toBe('10.5%')
    expect(formatOdds(BASE_ODDS.Mythic)).toBe('0.1%')
    expect(BASE_ODDS.Unwritten).toBe(0)
    expect(sum(BASE_ODDS)).toBe(ODDS_SCALE)
  })

  it('always sums to 100% under every adjustment', () => {
    for (const luck of [0, 5, 10, 18, 40]) {
      for (const pity of [0, 25, 60, 500]) {
        for (const unwrittenWeight of [0, 50]) {
          const t = rarityTable({ category: 'skill', luck, pity, unwrittenWeight })
          expect(sum(t)).toBe(ODDS_SCALE)
          for (const r of RARITIES) expect(t[r]).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('luck nudges odds slightly, within limits', () => {
    const lucky = rarityTable({ category: 'loot', luck: 20 })
    const unlucky = rarityTable({ category: 'loot', luck: 0 })
    expect(lucky.Rare).toBe(12_075) // 10.5% * 1.15
    expect(unlucky.Rare).toBe(8_925) // 10.5% * 0.85
    const extreme = rarityTable({ category: 'loot', luck: 1000 })
    expect(extreme.Mythic).toBe(130) // capped at +30%
  })

  it('soft pity starts late, ramps, and caps below a guarantee', () => {
    const rule = PITY_RULES.skill!
    expect(rarityTable({ category: 'skill', pity: rule.softStart })).toEqual(BASE_ODDS)
    const ramp = rarityTable({ category: 'skill', pity: rule.softStart + 4 })
    const epicPlus = (t: Record<Rarity, number>) => t.Epic + t.Legendary + t.Mythic
    expect(epicPlus(ramp) - epicPlus(BASE_ODDS)).toBe(4 * rule.stepWeight)
    const capped = rarityTable({ category: 'skill', pity: 100_000 })
    expect(epicPlus(capped)).toBe(4_500 + rule.maxBonus)
    expect(epicPlus(capped)).toBeLessThan(ODDS_SCALE / 5)
  })

  it('talents have no pity', () => {
    expect(rarityTable({ category: 'talent', pity: 1000 })).toEqual(BASE_ODDS)
  })

  it('Unwritten is impossible unless a weight is granted', () => {
    expect(rarityTable({ category: 'loot', luck: 99, pity: 999 }).Unwritten).toBe(0)
    expect(rarityTable({ category: 'loot', unwrittenWeight: 20 }).Unwritten).toBe(20)
  })

  it('floor and ceiling fold odds into the boundary tier', () => {
    const t = rarityTable({ category: 'craft', floor: 'Uncommon', ceiling: 'Rare' })
    expect(t.Common).toBe(0)
    expect(t.Uncommon).toBe(85_000)
    expect(t.Rare).toBe(15_000)
    expect(t.Epic + t.Legendary + t.Mythic + t.Unwritten).toBe(0)
    expect(() => rarityTable({ category: 'craft', floor: 'Epic', ceiling: 'Rare' })).toThrow()
  })
})

describe('rollRarity', () => {
  it('observed frequencies match the odds (200,000 rolls)', () => {
    const rng = Rng.fromSeed('rarity-sim')
    const counts: Record<string, number> = {}
    const n = 200_000
    for (let i = 0; i < n; i++) {
      const r = rollRarity(rng, { category: 'loot' }).rarity
      counts[r] = (counts[r] ?? 0) + 1
    }
    for (const r of RARITIES) {
      const expected = (BASE_ODDS[r] / ODDS_SCALE) * n
      const tolerance = Math.max(60, 5 * Math.sqrt(expected))
      expect(Math.abs((counts[r] ?? 0) - expected)).toBeLessThan(tolerance)
    }
    expect(counts.Unwritten).toBeUndefined()
  })

  it('pity counter grows below Epic and resets on Epic or better', () => {
    const rng = Rng.fromSeed('pity')
    let pity = 0
    let sawReset = false
    for (let i = 0; i < 2000; i++) {
      const res = rollRarity(rng, { category: 'skill', pity })
      if (['Epic', 'Legendary', 'Mythic'].includes(res.rarity)) {
        expect(res.pity).toBe(0)
        sawReset = true
      } else {
        expect(res.pity).toBe(pity + 1)
      }
      pity = res.pity
    }
    expect(sawReset).toBe(true)
  })

  it('uses exactly one draw', () => {
    const a = Rng.fromSeed('one-draw')
    const b = Rng.fromSeed('one-draw')
    rollRarity(a, { category: 'loot' })
    b.nextUint32()
    expect(a.getState()).toEqual(b.getState())
  })
})
