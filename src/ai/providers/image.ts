import { AiError } from '../types'

/**
 * Every picture is brought to one form before it is kept, whatever the
 * provider sent: base64 in JSON, a link to download, or the raw bytes.
 */

export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number]

/** How the provider delivered the picture. */
export type ImageSource = 'base64' | 'url' | 'binary'

export interface NormalizedImage {
  blob: Blob
  mimeType: ImageMimeType
  /** Size in bytes. */
  bytes: number
  source: ImageSource
  /** Registry id of the provider that made it, and the model. */
  provider: string
  model: string
}

export interface ImageMeta {
  provider: string
  model: string
}

/** Smallest picture worth keeping; anything shorter is an error page or noise. */
const MIN_BYTES = 40
const MAX_BYTES = 20_000_000

/** The real type, from the first bytes (a mislabelled reply is caught). */
export function sniffImageType(bytes: Uint8Array): ImageMimeType | null {
  const b = bytes
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  const riff = String.fromCharCode(...b.subarray(0, 4))
  const webp = String.fromCharCode(...b.subarray(8, 12))
  if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp'
  return null
}

function notAPicture(): AiError {
  return new AiError('bad-output', 'The art service sent something that is not a picture.')
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) throw notAPicture()
  const text = atob(clean)
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out
}

export function bytesToBase64(bytes: Uint8Array): string {
  let text = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    text += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(text)
}

/** Raw bytes, checked to be a png, jpeg or webp. */
export function fromBytes(
  bytes: Uint8Array,
  source: ImageSource,
  meta: ImageMeta,
): NormalizedImage {
  if (bytes.length < MIN_BYTES || bytes.length > MAX_BYTES) throw notAPicture()
  const mimeType = sniffImageType(bytes)
  if (!mimeType) throw notAPicture()
  const copy = new Uint8Array(bytes)
  return {
    blob: new Blob([copy], { type: mimeType }),
    mimeType,
    bytes: bytes.length,
    source,
    ...meta,
  }
}

/** Base64 text, with or without a data: prefix. */
export function fromBase64(base64: unknown, meta: ImageMeta): NormalizedImage {
  if (typeof base64 !== 'string') throw notAPicture()
  const data = base64.startsWith('data:') ? base64.slice(base64.indexOf(',') + 1) : base64
  return fromBytes(base64ToBytes(data), 'base64', meta)
}

/** A binary reply (an image/* response body). */
export async function fromBinary(body: Blob | ArrayBuffer, meta: ImageMeta) {
  const buffer = body instanceof Blob ? await body.arrayBuffer() : body
  return fromBytes(new Uint8Array(buffer), 'binary', meta)
}

/**
 * A link to the picture: a data: URL is read in place; an https link is
 * downloaded (without the player's key: links from providers are pre-signed).
 */
export async function fromUrl(
  url: string,
  fetchFn: typeof fetch,
  meta: ImageMeta,
  signal?: AbortSignal,
): Promise<NormalizedImage> {
  if (url.startsWith('data:')) return { ...fromBase64(url, meta), source: 'url' }
  if (!url.startsWith('https://')) throw notAPicture()
  let res: Response
  try {
    res = await fetchFn(url, { signal })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new AiError('network', 'The picture could not be downloaded.')
  }
  if (!res.ok)
    throw new AiError('other', `The picture could not be downloaded (HTTP ${res.status}).`)
  return { ...(await fromBinary(await res.arrayBuffer(), meta)), source: 'url' }
}

/** The form art is stored in: a data: URL (shrunk afterwards by the UI). */
export async function toDataUrl(image: NormalizedImage): Promise<string> {
  const bytes = new Uint8Array(await image.blob.arrayBuffer())
  return `data:${image.mimeType};base64,${bytesToBase64(bytes)}`
}
