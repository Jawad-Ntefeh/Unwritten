/** Test helpers: an in-memory Storage and a recording fake fetch. */

export function memoryStorage() {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

export interface Sent {
  url: string
  method: string
  headers: Record<string, string>
  /** JSON body, a FormData's fields, or null. */
  body: Record<string, unknown> | null
}

export type Reply =
  | { status?: number; json: unknown }
  | { status?: number; bytes: Uint8Array; type: string }
  | { networkError: string }

/** A fake fetch that answers each call with the next reply (the last one repeats). */
export function fakeFetch(...replies: Reply[]) {
  const sent: Sent[] = []
  let i = 0
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {}
    new Headers(input instanceof Request ? input.headers : init?.headers).forEach(
      (v, k) => (headers[k] = v),
    )
    let body: Record<string, unknown> | null = null
    if (init?.body instanceof FormData) {
      body = {}
      init.body.forEach((v, k) => (body![k] = v))
    } else if (typeof init?.body === 'string') {
      body = JSON.parse(init.body) as Record<string, unknown>
    }
    sent.push({
      url: input instanceof Request ? input.url : String(input),
      method: init?.method ?? 'GET',
      headers,
      body,
    })
    const reply = replies[Math.min(i++, replies.length - 1)]!
    if ('networkError' in reply) throw new TypeError(reply.networkError)
    if ('bytes' in reply) {
      return new Response(new Uint8Array(reply.bytes), {
        status: reply.status ?? 200,
        headers: { 'content-type': reply.type },
      })
    }
    return new Response(JSON.stringify(reply.json), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  return { fetchFn, sent }
}

/** A real 1×1 PNG. */
export const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

/** A minimal JPEG-looking byte string (header bytes + padding). */
export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array<number>(60).fill(7)])

export const pngBytes = () => Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0))
