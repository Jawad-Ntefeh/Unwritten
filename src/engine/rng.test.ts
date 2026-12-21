import { describe, expect, it } from 'vitest'
import { Rng, RngStreams, streamInitialState } from './rng'

const draws = (rng: Rng, n: number) => Array.from({ length: n }, () => rng.nextUint32())

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    expect(draws(Rng.fromSeed('seed-1'), 20)).toEqual(draws(Rng.fromSeed('seed-1'), 20))
    expect(draws(Rng.fromSeed('seed-1'), 20)).not.toEqual(draws(Rng.fromSeed('seed-2'), 20))
  })

  it('keeps producing the same sequence (algorithm lock)', () => {
    // If this fails, the PRNG changed and every existing save would play out differently.
    const rng = new Rng([1, 2, 3, 4])
    expect(draws(rng, 5)).toEqual(LOCKED_SEQUENCE)
  })

  it('resumes exactly from a saved state', () => {
    const a = Rng.fromSeed('resume')
    draws(a, 37)
    const saved = JSON.parse(JSON.stringify(a.getState()))
    const b = new Rng(saved)
    expect(draws(b, 50)).toEqual(draws(a, 50))
  })

  it('next() stays in [0, 1)', () => {
    const rng = Rng.fromSeed('unit')
    for (let i = 0; i < 10000; i++) {
      const x = rng.next()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('int() covers its inclusive range roughly uniformly', () => {
    const rng = Rng.fromSeed('dice')
    const counts = new Array(6).fill(0)
    const n = 60000
    for (let i = 0; i < n; i++) counts[rng.int(1, 6) - 1]++
    for (const c of counts) expect(Math.abs(c - n / 6)).toBeLessThan((n / 6) * 0.05)
    expect(rng.int(5, 5)).toBe(5)
    expect(() => rng.int(3, 2)).toThrow(RangeError)
    expect(() => rng.int(0.5, 2)).toThrow(RangeError)
  })

  it('chance() respects 0 and 1 and approximates p', () => {
    const rng = Rng.fromSeed('chance')
    let hits = 0
    for (let i = 0; i < 20000; i++) {
      expect(rng.chance(0)).toBe(false)
      expect(rng.chance(1)).toBe(true)
      if (rng.chance(0.1)) hits++
    }
    expect(hits / 20000).toBeGreaterThan(0.09)
    expect(hits / 20000).toBeLessThan(0.11)
  })

  it('weighted() follows weights and never picks zero weight', () => {
    const rng = Rng.fromSeed('weights')
    const counts: Record<string, number> = { a: 0, b: 0, never: 0 }
    const entries = [
      { value: 'a', weight: 3 },
      { value: 'never', weight: 0 },
      { value: 'b', weight: 1 },
    ]
    for (let i = 0; i < 40000; i++) counts[rng.weighted(entries)]!++
    expect(counts.never).toBe(0)
    expect(counts.a! / 40000).toBeGreaterThan(0.73)
    expect(counts.a! / 40000).toBeLessThan(0.77)
    expect(() => rng.weighted([{ value: 1, weight: 0 }])).toThrow(RangeError)
    expect(() => rng.weighted([{ value: 1, weight: -1 }])).toThrow(RangeError)
  })

  it('shuffle() returns a permutation without touching the input', () => {
    const rng = Rng.fromSeed('shuffle')
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const out = rng.shuffle(input)
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect([...out].sort((a, b) => a - b)).toEqual(input)
  })

  it('pick() throws on an empty list', () => {
    expect(() => Rng.fromSeed('x').pick([])).toThrow(RangeError)
  })
})

describe('RngStreams', () => {
  it('streams are independent: drawing from one never shifts another', () => {
    const a = new RngStreams('run')
    const b = new RngStreams('run')
    draws(a.get('combat'), 100) // extra combat rolls in run A only
    expect(draws(a.get('loot'), 10)).toEqual(draws(b.get('loot'), 10))
  })

  it('different streams of the same seed differ', () => {
    expect(streamInitialState('run', 'loot')).not.toEqual(streamInitialState('run', 'combat'))
  })

  it('snapshot() captures only touched streams and resumes them', () => {
    const s = new RngStreams('run')
    draws(s.get('skip'), 5)
    const snap = s.snapshot()
    expect(Object.keys(snap)).toEqual(['skip'])
    const resumed = new RngStreams('run', snap)
    const original = new RngStreams('run')
    draws(original.get('skip'), 5)
    expect(draws(resumed.get('skip'), 10)).toEqual(draws(original.get('skip'), 10))
  })
})

// Matches the reference sfc32 implementation for state [1, 2, 3, 4].
const LOCKED_SEQUENCE = [7, 34, 56623200, 188882296, 3431242869]
