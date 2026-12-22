import { genreLook, GRIM_LOOK } from '../../content/genreLooks'
import type { StoryTone } from '../types'

/**
 * The fixed parts of every image prompt (docs/ART_BIBLE.md, Image prompts).
 * A prompt is assembled in this order: master style, genre palette line,
 * moment template, negative prompt (or "Avoid: ..." when the provider has no
 * negative prompt).
 */

export const MASTER_STYLE =
  'Modern Korean webtoon (manhwa) illustration. Clean, confident ink line art with varied line weight. ' +
  'Cel shading with two or three tone steps. Dramatic rim lighting and strong light sources. ' +
  'Cinematic composition with a clear focal point. High contrast, crisp details, expressive faces and dynamic poses. ' +
  'Glowing energy or technology effects where relevant. ' +
  'Single illustration, no text, no speech bubbles, no panel borders, no UI elements.'

export const NEGATIVE_PROMPT =
  'photorealistic, 3D render, painterly oil texture, blurry, low detail, extra fingers, deformed hands, ' +
  'text, letters, logo, watermark, signature, frame, border, speech bubble, collage, multiple panels'

/** The genre's palette, light and tone, plus the Grim line when the story tone is Grim. */
export function paletteLine(genre: string, tone: StoryTone = 'Standard'): string {
  const look = genreLook(genre)
  const line = `Palette and light: ${look.palette}; ${look.light}. Tone: ${look.tone}.`
  return tone === 'Grim' ? `${line} Grim: ${GRIM_LOOK}.` : line
}

export interface AssembledPrompt {
  prompt: string
  /** Set when the provider takes a separate negative prompt. */
  negativePrompt?: string
}

/** Puts the parts together in the bible's order. */
export function assemblePrompt(
  genre: string,
  tone: StoryTone,
  moment: string,
  negativeSupported: boolean,
): AssembledPrompt {
  const parts = [MASTER_STYLE, paletteLine(genre, tone), moment]
  if (negativeSupported) return { prompt: parts.join('\n'), negativePrompt: NEGATIVE_PROMPT }
  return { prompt: [...parts, `Avoid: ${NEGATIVE_PROMPT}.`].join('\n') }
}

/**
 * Picture formats (docs/ART_BIBLE.md, Formats). Adapters ask for the
 * nearest size their model supports; the kept picture is then cropped to
 * the exact ratio, never stretched.
 */
export const ART_FORMATS = {
  /** World reveal, 16:9. */
  wide: { width: 1344, height: 768 },
  /** Scene panel (boss, major event, Severance), 2:3. */
  tall: { width: 832, height: 1216 },
  /** Portrait of the player or a major NPC, 1:1. */
  square: { width: 1024, height: 1024 },
  /** Item or skill, 1:1, on a plain dark background. */
  icon: { width: 768, height: 768 },
} as const
export type ArtFormat = keyof typeof ART_FORMATS

/** The supported size closest in shape (then in area) to the format. */
export function nearestSize<T extends { width: number; height: number }>(
  format: ArtFormat,
  supported: readonly T[],
): T {
  const want = ART_FORMATS[format]
  // Compare ratios by cross-multiplying, so the maths stays in integers.
  const shapeOff = (s: T) =>
    Math.abs(s.width * want.height - s.height * want.width) / (s.height * want.height)
  const areaOff = (s: T) => Math.abs(s.width * s.height - want.width * want.height)
  return [...supported].sort((a, b) => shapeOff(a) - shapeOff(b) || areaOff(a) - areaOff(b))[0]!
}

/** The centred crop that gives the format's exact ratio (never a stretch). */
export function cropToFormat(
  width: number,
  height: number,
  format: ArtFormat,
): { x: number; y: number; width: number; height: number } {
  const want = ART_FORMATS[format]
  if (width * want.height > height * want.width) {
    const w = Math.round((height * want.width) / want.height)
    return { x: Math.floor((width - w) / 2), y: 0, width: w, height }
  }
  const h = Math.round((width * want.height) / want.width)
  return { x: 0, y: Math.floor((height - h) / 2), width, height: h }
}
