import { AiError } from '../types'
import { ImageDataSchema, sniffMimeType, type ImageData } from './types'

export type FetchLike = typeof fetch

/** Sends a JSON request and maps every failure onto an AiError kind. */
export async function postJson(
  fetchFn: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  return requestJson(fetchFn, url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal,
  })
}

/** A free GET (model lookup), used to check a key without paying for a picture. */
export function getJson(
  fetchFn: FetchLike,
  url: string,
  headers: Record<string, string>,
): Promise<unknown> {
  return requestJson(fetchFn, url, { method: 'GET', headers })
}

async function requestJson(fetchFn: FetchLike, url: string, init: RequestInit): Promise<unknown> {
  let res: Response
  try {
    res = await fetchFn(url, init)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new AiError('network', 'Could not reach the art service. Check your connection.')
  }
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    // Some errors have no JSON body.
  }
  if (res.ok) return json
  const message = errorMessage(json) ?? `HTTP ${res.status}`
  if (res.status === 401 || res.status === 403) {
    throw new AiError('auth', `The art key was rejected: ${message}`)
  }
  if (res.status === 404) throw new AiError('other', `Unknown model: ${message}`)
  if (res.status === 429) throw new AiError('rate-limit', `Too many requests: ${message}`)
  if (res.status >= 500) throw new AiError('unavailable', `The art service is busy: ${message}`)
  if (/safety|policy|moderation|blocked/i.test(message)) {
    throw new AiError('refused', `The picture was refused: ${message}`)
  }
  throw new AiError('other', message)
}

function errorMessage(json: unknown): string | null {
  if (json && typeof json === 'object' && 'error' in json) {
    const e = (json as { error: unknown }).error
    if (e && typeof e === 'object' && 'message' in e)
      return String((e as { message: unknown }).message)
    if (typeof e === 'string') return e
  }
  return null
}

/** Checks a picture: real base64 of a png, jpeg or webp, whatever type was claimed. */
export function checkImage(base64: unknown): ImageData {
  const text = typeof base64 === 'string' ? base64.replace(/\s+/g, '') : ''
  const mimeType = sniffMimeType(text)
  const parsed = ImageDataSchema.safeParse({ mimeType, base64: text })
  if (!parsed.success)
    throw new AiError('bad-output', 'The art service sent something that is not a picture.')
  return parsed.data
}
