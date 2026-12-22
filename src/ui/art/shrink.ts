import type { ArtAspect } from '../../ai/art'

/** Longest side of a kept picture. Small enough for the Book of Lives, sharp enough to view. */
export const KEEP_SIZE: Readonly<Record<ArtAspect, number>> = { portrait: 640, landscape: 960 }

/**
 * Re-encodes a picture as a smaller JPEG in the browser. Pictures are
 * decoration, so if anything goes wrong the original is kept.
 */
export async function shrinkImage(url: string, aspect: ArtAspect): Promise<string> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return url
  try {
    const blob = await (await fetch(url)).blob()
    const bitmap = await createImageBitmap(blob)
    const scale = Math.min(1, KEEP_SIZE[aspect] / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return url
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const small = canvas.toDataURL('image/jpeg', 0.85)
    return small.length < url.length ? small : url
  } catch {
    return url
  }
}
