import { createContext, useContext } from 'react'
import { FATE_STAGES, threadDef, type GameState } from '../../../engine'

/**
 * Fate glitches (docs/ART_BIBLE.md, Fate glitches). The fate pressure stage
 * is hidden: it is never named or counted on screen. It only shows as the
 * System itself misbehaving, more as fate pushes harder:
 *   1 Omens      - single letters flicker in System headers; static before a notice.
 *   2 Correction - fate messages pulse red-gold; [DESTINY] flickers behind headers.
 *   3 Fracture   - tear lines, letters swap to symbols and back, off-fate choices shimmer.
 *   4 Unwritten  - after the one Severance event, every System window keeps a white second edge.
 * Story text is never touched. Reduced motion swaps every glitch for a still
 * monochrome marker.
 */

export type FateLevel = 0 | 1 | 2 | 3 | 4

export function fateLevel(state: GameState | null): FateLevel {
  if (!state) return 0
  if (state.destiny.unwritten) return 4
  return Math.min(3, Math.max(0, FATE_STAGES.indexOf(state.destiny.stage))) as FateLevel
}

/** Symbols a letter can turn into for a moment. */
export const GLITCH_SYMBOLS = '#%&§¤∆Ø▓░/\\'

/** The text with the letters at `at` swapped for symbols (spaces and brackets stay). */
export function glitchText(text: string, at: readonly number[], salt = 0): string {
  const chars = [...text]
  at.forEach((i, n) => {
    const ch = chars[i]
    if (ch && /[A-Za-z0-9]/.test(ch)) {
      chars[i] = GLITCH_SYMBOLS[(i + n + salt) % GLITCH_SYMBOLS.length]!
    }
  })
  return chars.join('')
}

/** Letter positions only (for picking what to glitch). */
export function letterPositions(text: string): number[] {
  return [...text].flatMap((ch, i) => (/[A-Za-z0-9]/.test(ch) ? [i] : []))
}

/**
 * Corrupts about a third of the letters of an Unwritten item's stat line,
 * the same way every time for the same text (it clears on hover or tap).
 */
export function corrupt(text: string): string {
  const at = letterPositions(text).filter((i) => (i * 7 + text.length) % 3 === 0)
  return glitchText(text, at, text.length)
}

/**
 * The fate-choice options that turn away from fate, for the faint shimmer
 * at Fracture. Only ever asked for at that level, when fate is already
 * tearing at the screen.
 */
export function offFateOptions(state: GameState, threadId: string): Set<string> {
  const def = threadDef(state, threadId)
  return new Set(def.choice?.options.filter((o) => o.outcome === 'refuse').map((o) => o.id) ?? [])
}

export const SEVERANCE_FROM = '[DESTINY]'
export const SEVERANCE_TO = '[UNWRITTEN]'

/** The Severance header's frames: [DESTINY] erased letter by letter, then [UNWRITTEN] typed. */
export function rewriteFrames(from = SEVERANCE_FROM, to = SEVERANCE_TO): string[] {
  const frames: string[] = []
  for (let n = from.length - 1; n >= 1; n--) frames.push(from.slice(0, n))
  for (let n = 1; n <= to.length; n++) frames.push(to.slice(0, n))
  return frames
}

/** The Severance event plays once per run; this remembers it (no gameplay effect). */
export const SEVERANCE_SEEN_KEY = 'unwritten.fx.severance'

export interface FateFx {
  level: FateLevel
  reduced: boolean
}

export const FateContext = createContext<FateFx>({ level: 0, reduced: false })

export const useFate = () => useContext(FateContext)
