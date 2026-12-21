import { describe, expect, it } from 'vitest'
import { cyrb128, cyrb53, hashValue, stableStringify } from './hash'

describe('hash', () => {
  it('cyrb128 is deterministic and returns uint32s', () => {
    const a = cyrb128('unwritten')
    expect(a).toEqual(cyrb128('unwritten'))
    expect(a).not.toEqual(cyrb128('unwritteN'))
    for (const n of a) expect(n >>> 0).toBe(n)
  })

  it('cyrb53 returns 14 hex chars', () => {
    expect(cyrb53('abc')).toMatch(/^[0-9a-f]{14}$/)
    expect(cyrb53('abc')).not.toBe(cyrb53('abd'))
  })

  it('stableStringify ignores key order', () => {
    expect(stableStringify({ b: 1, a: { d: [1, 2], c: 2 } })).toBe(
      stableStringify({ a: { c: 2, d: [1, 2] }, b: 1 }),
    )
    expect(hashValue({ x: 1, y: 2 })).toBe(hashValue({ y: 2, x: 1 }))
  })
})
