import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../../../content/testWorld'
import { createRun, FATE_STAGES } from '../../../engine'
import { corrupt, fateLevel, glitchText, letterPositions, rewriteFrames } from './fate'

describe('fate glitches', () => {
  const state = createRun({ runId: 'r', seed: 'fate', world: TEST_WORLD })
  const at = (stage: (typeof FATE_STAGES)[number], unwritten = false) => ({
    ...state,
    destiny: { ...state.destiny, stage, unwritten },
  })

  it('follow the hidden stage without naming it: 0 none, 1 omens ... 4 unwritten', () => {
    expect(fateLevel(null)).toBe(0)
    expect(fateLevel(at('None'))).toBe(0)
    expect(fateLevel(at('Omens'))).toBe(1)
    expect(fateLevel(at('Correction'))).toBe(2)
    expect(fateLevel(at('Fracture'))).toBe(3)
    expect(fateLevel(at('Fracture', true))).toBe(4)
  })

  it('swap only letters for symbols, keeping brackets and spaces', () => {
    const text = '[STATUS]'
    const out = glitchText(text, letterPositions(text))
    expect(out[0]).toBe('[')
    expect(out.at(-1)).toBe(']')
    expect(out).not.toMatch(/[A-Z]/)
    expect(out).toHaveLength(text.length)
  })

  it('corrupt part of an Unwritten line, the same way every time', () => {
    const line = 'Restores 40 HP and steadies the mind.'
    expect(corrupt(line)).toBe(corrupt(line))
    expect(corrupt(line)).not.toBe(line)
    expect(corrupt(line)).toHaveLength(line.length)
  })

  it('rewrite [DESTINY] to [UNWRITTEN] by erasing and typing', () => {
    const frames = rewriteFrames()
    expect(frames[0]).toBe('[DESTINY')
    expect(frames).toContain('[')
    expect(frames.at(-1)).toBe('[UNWRITTEN]')
  })
})
