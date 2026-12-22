import { describe, expect, it } from 'vitest'
import { createRun } from '../engine'
import { makeOffers, OFFER_COUNT } from './worldOffers'

describe('world offers', () => {
  it('offers three distinct, reproducible worlds', () => {
    const offers = makeOffers('base')
    expect(offers).toHaveLength(OFFER_COUNT)
    expect(new Set(offers.map((o) => o.seed)).size).toBe(OFFER_COUNT)
    expect(makeOffers('base').map((o) => o.world)).toEqual(offers.map((o) => o.world))
  })

  it('promise the origin the life will actually get', () => {
    for (const offer of makeOffers('promise')) {
      const s = createRun({ runId: 'r', seed: offer.seed, world: offer.world })
      expect(s.character.originId).toBe(offer.origin.id)
    }
  })
})
