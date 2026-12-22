/**
 * Unwritten relay: a minimal Cloudflare Worker for AI providers that refuse
 * calls from web pages (no CORS), such as the Cloudflare Workers AI REST API.
 *
 * The game asks for   https://<this worker>/<provider host>/<path>?<query>
 * and the worker forwards the request, unchanged, to
 *                     https://<provider host>/<path>?<query>
 *
 * - Only the hosts in ALLOWED_HOSTS can be reached.
 * - Only pages from ALLOWED_ORIGIN (the game on GitHub Pages) may use it:
 *   CORS headers are added for that origin only.
 * - It stores nothing and logs nothing. Your key passes through it on the
 *   way to the provider, exactly as it would from the browser.
 *
 * Setup: docs/RELAY_SETUP.md (all on the Cloudflare website, free plan).
 */

/** The game's address. Change it only if you host the game somewhere else. */
const ALLOWED_ORIGIN = 'https://jawad-ntefeh.github.io'

/** Providers this relay may call. Add a host here to use another provider. */
const ALLOWED_HOSTS = [
  'api.cloudflare.com',
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
]

/** Headers that describe the visitor or the hop, never forwarded. */
const DROPPED_HEADERS = ['host', 'origin', 'referer', 'cookie', 'x-forwarded-for', 'x-real-ip']

function corsHeaders(request) {
  return {
    'access-control-allow-origin': ALLOWED_ORIGIN,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers':
      request.headers.get('access-control-request-headers') ?? 'authorization, content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  }
}

function refuse(status, message) {
  return new Response(message, {
    status,
    headers: {
      'content-type': 'text/plain',
      'access-control-allow-origin': ALLOWED_ORIGIN,
      vary: 'Origin',
    },
  })
}

export default {
  async fetch(request) {
    if (request.headers.get('origin') !== ALLOWED_ORIGIN) {
      return refuse(403, 'This relay only serves the Unwritten game.')
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) })
    }
    if (request.method !== 'GET' && request.method !== 'POST') {
      return refuse(405, 'Only GET and POST are relayed.')
    }

    const url = new URL(request.url)
    const slash = url.pathname.indexOf('/', 1)
    const host = (slash === -1 ? url.pathname.slice(1) : url.pathname.slice(1, slash)).toLowerCase()
    if (!ALLOWED_HOSTS.includes(host)) {
      return refuse(403, 'That provider is not on this relay\u2019s allow-list.')
    }
    const target = `https://${host}${slash === -1 ? '/' : url.pathname.slice(slash)}${url.search}`

    const headers = new Headers(request.headers)
    for (const name of [...headers.keys()]) {
      if (DROPPED_HEADERS.includes(name) || name.startsWith('cf-')) headers.delete(name)
    }

    let upstream
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers,
        body: request.method === 'POST' ? request.body : undefined,
        redirect: 'follow',
      })
    } catch {
      return refuse(502, 'The relay could not reach the provider.')
    }

    const response = new Response(upstream.body, upstream)
    for (const [name, value] of Object.entries(corsHeaders(request))) {
      response.headers.set(name, value)
    }
    response.headers.delete('set-cookie')
    return response
  },
}
