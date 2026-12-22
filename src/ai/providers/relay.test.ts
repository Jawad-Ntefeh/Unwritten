import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../../../relay/cloudflare-worker.js'
import { relayFetch, relayUrlProblem, routeUrl } from './relay'
import { fakeFetch } from './test/helpers'

describe('relay URL routing', () => {
  it('sends requests to the provider when no relay is set', () => {
    expect(routeUrl('https://api.openai.com/v1/models', '')).toBe(
      'https://api.openai.com/v1/models',
    )
  })

  it('puts the provider host and path behind the relay', () => {
    const target = 'https://api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/x/y?search=z'
    expect(routeUrl(target, 'https://relay.me.workers.dev/')).toBe(
      'https://relay.me.workers.dev/api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/x/y?search=z',
    )
    expect(routeUrl(target, ' https://relay.me.workers.dev/sub ')).toBe(
      'https://relay.me.workers.dev/sub/api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/x/y?search=z',
    )
  })

  it('wraps fetch only when a relay is set', async () => {
    const { fetchFn, sent } = fakeFetch({ json: {} })
    expect(relayFetch(fetchFn, '  ')).toBe(fetchFn)
    await relayFetch(fetchFn, 'https://r.example')('https://api.openai.com/v1/x', {
      method: 'POST',
      headers: { authorization: 'Bearer k' },
      body: '{}',
    })
    expect(sent[0]).toMatchObject({
      url: 'https://r.example/api.openai.com/v1/x',
      method: 'POST',
      headers: { authorization: 'Bearer k' },
    })
    await relayFetch(fetchFn, 'https://r.example')(new Request('https://api.anthropic.com/v1/m'))
    expect(sent[1]!.url).toBe('https://r.example/api.anthropic.com/v1/m')
  })

  it('checks the relay URL', () => {
    expect(relayUrlProblem('')).toBeNull()
    expect(relayUrlProblem('https://relay.me.workers.dev')).toBeNull()
    expect(relayUrlProblem('http://localhost:8787')).toBeNull()
    expect(relayUrlProblem('http://relay.me.workers.dev')).toMatch(/https/)
    expect(relayUrlProblem('relay')).toMatch(/not a valid/)
    expect(relayUrlProblem('https://r.example/?key=1')).toMatch(/\?/)
  })
})

describe('the relay Worker', () => {
  const ORIGIN = 'https://jawad-ntefeh.github.io'
  afterEach(() => vi.unstubAllGlobals())

  function call(path: string, init: RequestInit & { origin?: string | null } = {}) {
    const headers = new Headers(init.headers)
    if (init.origin !== null) headers.set('origin', init.origin ?? ORIGIN)
    return worker.fetch(new Request(`https://relay.me.workers.dev${path}`, { ...init, headers }))
  }

  it('answers the CORS preflight for the game only', async () => {
    const ok = await call('/api.cloudflare.com/client/v4/x', {
      method: 'OPTIONS',
      headers: {
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    })
    expect(ok.status).toBe(204)
    expect(ok.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(ok.headers.get('access-control-allow-headers')).toBe('authorization,content-type')
    const other = await call('/api.cloudflare.com/x', {
      method: 'OPTIONS',
      origin: 'https://evil.example',
    })
    expect(other.status).toBe(403)
    expect(other.headers.get('access-control-allow-origin')).not.toBe('https://evil.example')
  })

  it('forwards to an allow-listed host and adds CORS headers', async () => {
    const upstream = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      async () =>
        new Response('{"result":{}}', {
          headers: { 'content-type': 'application/json', 'set-cookie': 'a=b' },
        }),
    )
    vi.stubGlobal('fetch', upstream)
    const res = await call('/api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/m?x=1', {
      method: 'POST',
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json', cookie: 'c=d' },
      body: '{"prompt":"hi"}',
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(res.headers.get('set-cookie')).toBeNull()
    const [url, init] = upstream.mock.calls[0]!
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/m?x=1')
    const sentHeaders = new Headers(init.headers)
    expect(sentHeaders.get('authorization')).toBe('Bearer tok')
    expect(sentHeaders.get('origin')).toBeNull()
    expect(sentHeaders.get('cookie')).toBeNull()
    expect(init.method).toBe('POST')
  })

  it('refuses other hosts, other origins and other methods', async () => {
    const upstream = vi.fn()
    vi.stubGlobal('fetch', upstream)
    expect((await call('/evil.example/steal')).status).toBe(403)
    expect(
      (await call('/api.openai.com/v1/models', { origin: 'https://evil.example' })).status,
    ).toBe(403)
    expect((await call('/api.openai.com/v1/models', { origin: null })).status).toBe(403)
    expect((await call('/api.openai.com/v1/x', { method: 'DELETE' })).status).toBe(405)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('stores and logs nothing', async () => {
    const source = await import('node:fs').then((fs) =>
      fs.readFileSync(new URL('../../../relay/cloudflare-worker.js', import.meta.url), 'utf8'),
    )
    expect(source).not.toMatch(/console\.|caches|\.put\(|KV|env\./)
  })
})
