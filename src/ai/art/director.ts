import { z } from 'zod'
import { LIFE_CHAPTERS, LifeChapterSchema, ageInYears, type GameState } from '../../engine'
import { AiError } from '../types'
import type { StoryTone } from '../types'
import type { WorldBible } from '../schemas'
import { portraitMoment, severanceMoment, worldMoment } from './prompts'
import { assemblePrompt, type AssembledPrompt } from './style'
import type { NormalizedImage } from '../providers/image'
import { ImageUrlSchema, type ArtFormat, type ImageProvider, type ReferenceImage } from './types'

/**
 * Decides when to paint: only at key moments, at most a handful per life.
 * - the world, once, when the life begins;
 * - a portrait for each life chapter the player is alive in (a long skip
 *   past a chapter does not paint it afterwards);
 * - a final portrait when the life ends, for the Book of Lives;
 * - one scene panel for Severance, the moment the player becomes Unwritten
 *   (already announced in the log, so nothing hidden is shown).
 * Pictures live beside the save (IndexedDB 'art'), never in GameState.
 */

export const ART_KINDS = ['world', 'portrait', 'final', 'severance'] as const

export const ArtRecordSchema = z.object({
  id: z.string(),
  runId: z.string(),
  /** 'world', 'portrait-<Chapter>', 'final' or 'severance'. */
  key: z.string(),
  kind: z.enum(ART_KINDS),
  chapter: LifeChapterSchema,
  ageYears: z.number().int().min(0),
  url: ImageUrlSchema,
  prompt: z.string(),
  createdAt: z.number(),
})
export type ArtRecord = z.infer<typeof ArtRecordSchema>

export interface ArtStore {
  get(id: string): Promise<unknown>
  list(runId: string): Promise<unknown[]>
  put(record: ArtRecord): Promise<void>
  deleteOtherRuns(runId: string): Promise<void>
}

export const artId = (runId: string, key: string) => `${runId}:art:${key}`

export interface ArtMoment {
  key: string
  kind: ArtRecord['kind']
  format: ArtFormat
}

/** The moments that should have a picture now, in the order to paint them. */
export function dueMoments(state: GameState): ArtMoment[] {
  const due: ArtMoment[] = [{ key: 'world', kind: 'world', format: 'wide' }]
  if (state.destiny.unwritten) due.push({ key: 'severance', kind: 'severance', format: 'tall' })
  if (state.life.alive) {
    due.push({ key: `portrait-${state.life.chapter}`, kind: 'portrait', format: 'square' })
  } else {
    due.push({ key: 'final', kind: 'final', format: 'square' })
  }
  return due
}

/** The moment part of the prompt (docs/ART_BIBLE.md, Moment templates). */
export function momentText(state: GameState, moment: ArtMoment, bible: WorldBible | null): string {
  if (moment.kind === 'world') return worldMoment(state, bible)
  if (moment.kind === 'severance') return severanceMoment(state, bible)
  return portraitMoment(state, bible, moment.kind === 'final')
}

/** The whole prompt, in the bible's order: style, palette, moment, negative. */
export function promptFor(
  state: GameState,
  moment: ArtMoment,
  bible: WorldBible | null,
  options: { tone?: StoryTone; negativePrompt?: boolean } = {},
): AssembledPrompt {
  return assemblePrompt(
    state.world.genre,
    options.tone ?? 'Standard',
    momentText(state, moment, bible),
    options.negativePrompt ?? false,
  )
}

/** A stored data: URL as a reference picture. */
export function referenceFrom(url: string | null | undefined): ReferenceImage | undefined {
  const m = url ? /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(url) : null
  return m ? { mimeType: m[1] as ReferenceImage['mimeType'], base64: m[2]! } : undefined
}

/** Every valid picture of a run, oldest first. */
export async function listArt(store: ArtStore, runId: string): Promise<ArtRecord[]> {
  const all = await store.list(runId)
  return all
    .flatMap((r) => {
      const parsed = ArtRecordSchema.safeParse(r)
      return parsed.success && parsed.data.runId === runId ? [parsed.data] : []
    })
    .sort((a, b) => a.createdAt - b.createdAt)
}

/** The picture that stands for the person: the final one, else the latest portrait. */
export function currentPortrait(art: readonly ArtRecord[]): ArtRecord | null {
  const final = art.find((a) => a.kind === 'final')
  if (final) return final
  const order = (r: ArtRecord) => LIFE_CHAPTERS.indexOf(r.chapter)
  const portraits = art.filter((a) => a.kind === 'portrait').sort((a, b) => order(b) - order(a))
  return portraits[0] ?? null
}

export interface ArtDeps {
  store: ArtStore
  provider: ImageProvider
  bible: WorldBible | null
  /** The story tone; Grim darkens the palette. */
  tone?: StoryTone
  /** Turns a picture into the small data: URL that is kept, cropped to its format (toDataUrl in tests). */
  shrink: (image: NormalizedImage, format: ArtFormat) => Promise<string>
  now?: () => number
  signal?: AbortSignal
  /** Called before each picture is requested. */
  onPaint?: (moment: ArtMoment) => void
}

/** Paints every due picture that does not exist yet. Returns the new records. */
export async function syncArt(state: GameState, deps: ArtDeps): Promise<ArtRecord[]> {
  const made: ArtRecord[] = []
  for (const moment of dueMoments(state)) {
    const id = artId(state.runId, moment.key)
    if (ArtRecordSchema.safeParse(await deps.store.get(id)).success) continue
    deps.onPaint?.(moment)
    const { prompt, negativePrompt } = promptFor(state, moment, deps.bible, {
      tone: deps.tone,
      negativePrompt: deps.provider.negativePrompt,
    })
    // Pictures of the player carry the latest portrait, where the model takes one.
    const reference =
      moment.kind !== 'world' && deps.provider.referenceImages
        ? referenceFrom(
            currentPortrait([...(await listArt(deps.store, state.runId)), ...made])?.url,
          )
        : undefined
    const image = await deps.provider.generateImage({
      prompt,
      negativePrompt,
      format: moment.format,
      reference,
      signal: deps.signal,
    })
    const url = ImageUrlSchema.safeParse(await deps.shrink(image, moment.format))
    if (!url.success) throw new AiError('bad-output', 'The picture could not be kept.')
    const record: ArtRecord = {
      id,
      runId: state.runId,
      key: moment.key,
      kind: moment.kind,
      chapter: state.life.chapter,
      ageYears: Math.max(0, Math.floor(ageInYears(state))),
      url: url.data,
      prompt,
      createdAt: (deps.now ?? Date.now)(),
    }
    await deps.store.put(record)
    made.push(record)
  }
  return made
}
