import { describe, expect, it } from 'vitest'
import { DEFAULT_DISPLAY, DISPLAY_KEY, loadDisplay } from './display'

const storage = (value: string | null) => ({
  getItem: (k: string) => (k === DISPLAY_KEY ? value : null),
  setItem: () => {},
})

describe('display settings', () => {
  it('load saved text size and reduced motion', () => {
    expect(loadDisplay(storage(JSON.stringify({ textScale: 1.3, reducedMotion: true })))).toEqual({
      textScale: 1.3,
      reducedMotion: true,
    })
  })

  it('fall back to defaults for missing, broken or unknown values', () => {
    expect(loadDisplay(null)).toEqual(DEFAULT_DISPLAY)
    expect(loadDisplay(storage('{oops'))).toEqual(DEFAULT_DISPLAY)
    expect(loadDisplay(storage(JSON.stringify({ textScale: 7 })))).toEqual(DEFAULT_DISPLAY)
  })

  it('are stored under an unwritten-prefixed key', () => {
    expect(DISPLAY_KEY.startsWith('unwritten')).toBe(true)
  })
})
