import { describe, expect, it } from 'vitest'
import { SOUND_IDS } from './events'
import { playSound } from './synth'
import { fakeContext, type FakeContext, type FakeNode } from './testing'

type Src = FakeNode & { started: number | null; stopped: number | null }

function play(id: (typeof SOUND_IDS)[number], soft = false) {
  const ctx = fakeContext()
  const out = ctx.createGain()
  const length = playSound(id, { ctx, out: out as unknown as AudioNode, t: 1, soft })
  return { ctx: ctx as FakeContext, length }
}

describe('synthesized System sounds', () => {
  it.each(SOUND_IDS)('%s builds, starts and stops in time', (id) => {
    const { ctx, length } = play(id)
    expect(length).toBeGreaterThan(0)
    const sources = [...ctx.all('oscillator'), ...ctx.all('buffer')] as Src[]
    expect(sources.length).toBeGreaterThan(0)
    for (const s of sources) {
      expect(s.started).not.toBeNull()
      expect(s.started!).toBeGreaterThanOrEqual(1)
      // Every note ends shortly after the sound's own length: nothing rings on forever.
      expect(s.stopped).not.toBeNull()
      expect(s.stopped!).toBeLessThanOrEqual(1 + length + 0.2)
    }
  })

  it('uses no audio files (only oscillators and generated noise)', () => {
    for (const id of SOUND_IDS) {
      const { ctx } = play(id)
      for (const b of ctx.all('buffer') as (FakeNode & { buffer: { length: number } })[]) {
        expect(b.buffer.length).toBe(ctx.sampleRate)
      }
    }
  })

  it('bit-crushes glitches, and plays them plainly and softer with reduced motion', () => {
    expect(play('fate:Fracture').ctx.all('shaper')).toHaveLength(1)
    expect(play('fate:Fracture', true).ctx.all('shaper')).toHaveLength(0)
    expect(play('rarity:Unwritten', true).ctx.all('shaper')).toHaveLength(0)
    const peak = (soft: boolean) => {
      const { ctx } = play('damage', soft)
      const gains = ctx.all('gain') as (FakeNode & { gain: { events: { value: number }[] } })[]
      return Math.max(...gains.flatMap((g) => g.gain.events.map((e) => e.value)))
    }
    expect(peak(true)).toBeLessThan(peak(false))
  })

  it('times the Legendary bell to the gold rays, after the pad starts', () => {
    const { ctx } = play('rarity:Legendary')
    const starts = (ctx.all('oscillator') as Src[]).map((o) => o.started!)
    expect(Math.min(...starts)).toBe(1)
    expect(starts.some((t) => t >= 1.45 && t <= 1.6)).toBe(true)
  })

  it('lets death fade over about three seconds', () => {
    expect(play('death').length).toBeGreaterThanOrEqual(3)
  })
})
