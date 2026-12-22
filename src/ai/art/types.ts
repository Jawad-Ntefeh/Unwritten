import { z } from 'zod'

/**
 * Art AI contracts. The Art AI only ever makes pictures: every reply is
 * JSON checked against a Zod schema, and nothing it returns reaches the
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

export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const

/** A picture as it comes back from a provider: base64 bytes and their type. */
export const ImageDataSchema = z.object({
  mimeType: z.enum(IMAGE_MIME_TYPES),
  base64: z
    .string()
    .min(64)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'not base64'),
})
export type ImageData = z.infer<typeof ImageDataSchema>

/** An image model behind one adapter. Swappable; the game never needs one. */
export interface ImageProvider {
  /** Shown in the UI, e.g. "OpenAI (gpt-image-1)". */
  readonly label: string
  generateImage(request: ImageRequest): Promise<ImageData>
  /** Checks the key and model with a free request; throws an AiError if either is wrong. */
  checkModel(): Promise<void>
}

/** A data: URL of an image (png, jpeg or webp), the only form art is stored in. */
export const ImageUrlSchema = z
  .string()
  .max(4_000_000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'not an image data URL')

export function toDataUrl(image: ImageData): string {
  return `data:${image.mimeType};base64,${image.base64}`
}

/** Sniffs the real type from the first bytes, so a mislabeled reply is caught. */
export function sniffMimeType(base64: string): ImageData['mimeType'] | null {
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png'
  if (base64.startsWith('/9j/')) return 'image/jpeg'
  if (base64.startsWith('UklGR')) return 'image/webp'
  return null
}
