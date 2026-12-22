import { cropToFormat, type ArtFormat } from '../../ai/art'
import { toDataUrl, type NormalizedImage } from '../../ai/providers/image'

/** Longest side of a kept picture. Small enough for the Book of Lives, sharp enough to view. */
export const KEEP_SIZE: Readonly<Record<ArtFormat, number>> = {
  wide: 960,
  tall: 720,
  square: 640,
  icon: 384,
}

/**
 * Crops a picture to its format's exact ratio (centred; never stretched,
 * docs/ART_BIBLE.md, Formats) and re-encodes it as a smaller JPEG data: URL
 * in the browser. Pictures are decoration, so if anything goes wrong the
 * original is kept.
 */
export async function shrinkImage(image: NormalizedImage, format: ArtFormat): Promise<string> {
  const original = await toDataUrl(image)
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return original
  try {
    const bitmap = await createImageBitmap(image.blob)
    const crop = cropToFormat(bitmap.width, bitmap.height, format)
    const scale = Math.min(1, KEEP_SIZE[format] / Math.max(crop.width, crop.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(crop.width * scale)
    canvas.height = Math.round(crop.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return original
    ctx.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    bitmap.close()
    return canvas.toDataURL('image/jpeg', 0.85)
  } catch {
    return original
  }
}
