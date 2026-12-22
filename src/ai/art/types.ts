import { z } from 'zod'
import type { NormalizedImage } from '../providers/image'
import type { ArtFormat } from './style'

/**
 * Art AI contracts. The Art AI only ever makes pictures: every reply is
 * checked (real png, jpeg or webp bytes), and nothing it returns reaches the
 * engine. Art is decoration; the game runs the same without it.
 */

export type { ArtFormat } from './style'

/** A picture sent along with a request, so the model keeps the same face. */
export interface ReferenceImage {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
  base64: string
}

export interface ImageRequest {
  /** The full description: master style, palette, moment (and "Avoid: ..." if no negative prompt). */
  prompt: string
  /** Sent only to providers that declare `negativePrompt`. */
  negativePrompt?: string
  /** One of the bible's formats; the adapter asks for its nearest supported size. */
  format: ArtFormat
  /** The latest portrait, sent only to providers that declare `referenceImages`. */
  reference?: ReferenceImage
  signal?: AbortSignal
}

/** An image model behind one adapter. Swappable; the game never needs one. */
export interface ImageProvider {
  /** Shown in the UI, e.g. "OpenAI (gpt-image-1)". */
  readonly label: string
  /** True if the model takes a separate negative prompt. */
  readonly negativePrompt?: boolean
  /** True if the model accepts a reference picture with the prompt. */
  readonly referenceImages?: boolean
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
