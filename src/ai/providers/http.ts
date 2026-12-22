import { AiError } from '../types'

/**
 * The network helpers every adapter uses. Each failure becomes an AiError
 * with a plain message for the player; the key is never part of it (the
 * registry also passes every message through redact()).
 */

export interface HttpOptions {
  fetch: typeof fetch
  /** Who is being called, for messages: "Cloudflare", "OpenAI"... */
  service: string
  signal?: AbortSignal
}

export interface HttpReply {
  res: Response
  /** The parsed JSON body, or null if there was none. */
  json: unknown
}

async function send(url: string, init: RequestInit, opts: HttpOptions): Promise<Response> {
  try {
    return await opts.fetch(url, { ...init, signal: opts.signal })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new AiError(
      'network',
      `Could not reach ${opts.service}. Check your connection` +
        ' (some providers only accept calls through a relay; see the Relay URL setting).',
    )
  }
}

/** The message a provider put in its error reply, if any. */
export function errorMessage(json: unknown): string | null {
  if (!json || typeof json !== 'object') return null
  const body = json as Record<string, unknown>
  const e = body.error
  if (e && typeof e === 'object' && 'message' in e)
    return String((e as { message: unknown }).message)
  if (typeof e === 'string') return e
  // Cloudflare: { success: false, errors: [{ code, message }] }
  if (Array.isArray(body.errors) && body.errors.length > 0) {
    const first = body.errors[0] as { message?: unknown } | undefined
    if (first && typeof first.message === 'string') return first.message
  }
  if (typeof body.message === 'string') return body.message
  // ElevenLabs: { detail: { status, message } } or { detail: "..." }
  const d = body.detail
  if (d && typeof d === 'object' && 'message' in d)
    return String((d as { message: unknown }).message)
  if (typeof d === 'string') return d
  return null
}

/** Turns an HTTP failure into an AiError kind. */
export function failure(status: number, message: string, service: string): AiError {
  const text = message.slice(0, 300)
  if (status === 401 || status === 403) {
    return new AiError('auth', `${service} rejected the key or token: ${text}`)
  }
  if (status === 404) return new AiError('unavailable', `${service}: not found (${text})`)
  if (status === 429) return new AiError('rate-limit', `${service}: too many requests (${text})`)
  if (status >= 500) return new AiError('unavailable', `${service} is busy or down: ${text}`)
  if (/safety|policy|moderation|blocked|nsfw/i.test(text)) {
    return new AiError('refused', `${service} refused the request: ${text}`)
  }
  return new AiError('other', `${service}: ${text}`)
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

/** Sends a request; resolves only on a 2xx reply, with its JSON body (if any). */
export async function request(
  url: string,
  init: RequestInit,
  opts: HttpOptions,
): Promise<HttpReply> {
  const res = await send(url, init, opts)
  if (res.ok) {
    const type = res.headers.get('content-type') ?? ''
    // A binary body (a picture, a recording) is left unread for the caller.
    if (
      type.startsWith('image/') ||
      type.startsWith('audio/') ||
      type.startsWith('application/octet-stream')
    ) {
      return { res, json: null }
    }
    return { res, json: await readJson(res) }
  }
  const json = await readJson(res)
  throw failure(res.status, errorMessage(json) ?? `HTTP ${res.status}`, opts.service)
}

export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  opts: HttpOptions,
): Promise<HttpReply> {
  return request(
    url,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    },
    opts,
  )
}

export async function getJson(
  url: string,
  headers: Record<string, string>,
  opts: HttpOptions,
): Promise<unknown> {
  return (await request(url, { method: 'GET', headers }, opts)).json
}
