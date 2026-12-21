/**
 * Life chapters, mapped onto the world's expected lifespan.
 * Each chapter also carries the age multipliers later systems use:
 * growthRate scales skill and stat growth, bodyFactor scales physical stats.
 */

export const LIFE_CHAPTERS = ['Childhood', 'Youth', 'Prime', 'Decline', 'Twilight'] as const
export type LifeChapter = (typeof LIFE_CHAPTERS)[number]

export interface ChapterProfile {
  /** Start of the chapter as a fraction of the expected lifespan. */
  startFraction: number
  growthRate: number
  bodyFactor: number
}

export const CHAPTER_PROFILES: Record<LifeChapter, ChapterProfile> = {
  Childhood: { startFraction: 0, growthRate: 1.5, bodyFactor: 0.5 },
  Youth: { startFraction: 0.15, growthRate: 1.25, bodyFactor: 0.9 },
  Prime: { startFraction: 0.3, growthRate: 1, bodyFactor: 1 },
  Decline: { startFraction: 0.6, growthRate: 0.6, bodyFactor: 0.85 },
  Twilight: { startFraction: 0.85, growthRate: 0.3, bodyFactor: 0.65 },
}

/** Age (in years) at which a chapter begins for a given lifespan. */
export function chapterStartAge(chapter: LifeChapter, lifespanYears: number): number {
  return CHAPTER_PROFILES[chapter].startFraction * lifespanYears
}

export function chapterForAge(ageYears: number, lifespanYears: number): LifeChapter {
  let current: LifeChapter = 'Childhood'
  for (const chapter of LIFE_CHAPTERS) {
    if (ageYears >= chapterStartAge(chapter, lifespanYears)) current = chapter
  }
  return current
}

export function chapterIndex(chapter: LifeChapter): number {
  return LIFE_CHAPTERS.indexOf(chapter)
}
