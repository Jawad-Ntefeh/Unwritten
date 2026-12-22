/**
 * The optional relay: a tiny Cloudflare Worker the player runs on their own
 * account (relay/cloudflare-worker.js, docs/RELAY_SETUP.md). It exists for
 * providers that refuse calls from web pages. A request for
 *   https://api.example.com/v1/x?y=1
 * goes to
 *   <relay>/api.example.com/v1/x?y=1
 * and the relay forwards it unchanged to the provider.
 */

/** Checks a relay URL typed by the player. Returns an error message, or null if it is fine. */
export function relayUrlProblem(relayUrl: string): string | null {
  const text = relayUrl.trim()
  if (text === '') return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return 'The relay URL is not a valid address.'
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    return 'The relay URL must start with https://.'
  }
  if (url.search || url.hash) return 'The relay URL must not have ? or # parts.'
  return null
}

/** The address a request really goes to: the provider itself, or the relay in front of it. */
export function routeUrl(target: string, relayUrl: string): string {
  const relay = relayUrl.trim().replace(/\/+$/, '')
  if (!relay) return target
  const url = new URL(target)
  return `${relay}/${url.host}${url.pathname}${url.search}`
}

/** A fetch that sends every request through the relay when one is set. */
export function relayFetch(base: typeof fetch, relayUrl: string): typeof fetch {
  if (!relayUrl.trim()) return base
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    if (input instanceof Request) {
      return base(new Request(routeUrl(input.url, relayUrl), input), init)
    }
    return base(routeUrl(String(input), relayUrl), init)
  }) as typeof fetch
}
