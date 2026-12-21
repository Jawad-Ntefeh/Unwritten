import { describe, expect, it } from 'vitest'
import { CHAPTER_PROFILES, chapterForAge, chapterStartAge, LIFE_CHAPTERS } from './chapters'

describe('life chapters', () => {
  it('maps ages onto an 80-year lifespan', () => {
    expect(chapterForAge(0, 80)).toBe('Childhood')
    expect(chapterForAge(11.9, 80)).toBe('Childhood')
    expect(chapterForAge(12, 80)).toBe('Youth')
    expect(chapterForAge(24, 80)).toBe('Prime')
    expect(chapterForAge(48, 80)).toBe('Decline')
    expect(chapterForAge(68, 80)).toBe('Twilight')
    expect(chapterForAge(150, 80)).toBe('Twilight')
  })

  it('scales with the world lifespan', () => {
    expect(chapterStartAge('Prime', 300)).toBe(90)
    expect(chapterForAge(89, 300)).toBe('Youth')
  })

  it('chapters start in increasing order', () => {
    const starts = LIFE_CHAPTERS.map((c) => CHAPTER_PROFILES[c].startFraction)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
    expect(starts[0]).toBe(0)
  })
})
