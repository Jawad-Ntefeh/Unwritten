import { z } from 'zod'
import type { NormalizedImage } from '../providers/image'

/**
 * Art AI contracts. The Art AI only ever makes pictures: every reply is
 * checked (real png, jpeg or webp bytes), and nothing it returns reaches the
 * engine. Art is decoration; the game runs the same without it.
 */

export const ART_STYLES = ['Manhwa', 'Painterly', 'Ink'] as const
export type ArtStyle = (typeof ART_STYLES)[number]

export type ArtAspect = 'portrait' | 'landscape'

export interface ImageRequest {
  /** The full description, style included. */
  prompt: string
  aspect: ArtAspect
  signal?: AbortSignal
}

/** An image model behind one adapter. Swappable; the game never needs one. */
export interface ImageProvider {
  /** Shown in the UI, e.g. "OpenAI (gpt-image-1)". */
  readonly label: string
  /** Whatever the provider sends (base64, a link, raw bytes) comes back as one form. */
  generateImage(request: ImageRequest): Promise<NormalizedImage>
  /** Checks the key and model with a free request; throws an AiError if either is wrong. */
  checkModel(): Promise<void>
}

/** A data: URL of an image (png, jpeg or webp), the only form art is stored in. */
export const ImageUrlSchema = z
  .string()
  .max(4_000_000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'not an image data URL')
