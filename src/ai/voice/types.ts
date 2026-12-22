import { z } from 'zod'

/**
 * The Voice AI slot (docs/ART_BIBLE.md, Audio, Narration): text to speech
 * for story passages. Like the other slots it is optional, its key stays in
 * the player's browser, and every recording is cached so it is paid for once.
 */

export interface SpeechRequest {
  /** Story text only (a NarrationItem's text). */
  text: string
  signal?: AbortSignal
}

/** A recording, normalised to one shape whatever the provider returns. */
export interface SpeechAudio {
  blob: Blob
  mimeType: string
  provider: string
  model: string
  voice: string
}

export interface SpeechProvider {
  label: string
  /** Which provider, model and voice: part of the cache key, so a new voice records anew. */
  identity: string
  /** A free check of the key and voice where the provider has one; else a tiny request. */
  check(): Promise<void>
  speak(request: SpeechRequest): Promise<SpeechAudio>
}

export const VoiceRecordSchema = z.object({
  id: z.string().min(1),
  runId: z.string().min(1),
  blob: z.instanceof(Blob),
  mimeType: z.string(),
  createdAt: z.number(),
})
export type VoiceRecord = z.infer<typeof VoiceRecordSchema>

/** Where recordings are kept (IndexedDB in the game, a Map in tests). */
export interface VoiceCache {
  get(id: string): Promise<VoiceRecord | undefined>
  put(record: VoiceRecord): Promise<void>
}

/** FNV-1a, 32 bits, as hex. */
function fnv(text: string, seed: number): string {
  let h = seed >>> 0
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** The cache id of one passage read by one voice. */
export function voiceCacheId(identity: string, text: string): string {
  return `${identity}|${text.length}:${fnv(text, 0x811c9dc5)}${fnv(text, 0x01234567)}`
}
