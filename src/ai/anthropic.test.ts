import { describe, expect, it } from 'vitest'
import { createAnthropicProvider } from './anthropic'
import { PassageReplySchema } from './schemas'
import { AiError } from './types'

interface Sent {
  url: string
  headers: Record<string, string>
  body: Record<string, unknown>
}

/** A fake network: records the request and answers with a canned Messages API reply. */
function fakeFetch(reply: { status?: number; body: unknown }) {
  const sent: Sent[] = []
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {}
    const raw = input instanceof Request ? input.headers : init?.headers
    new Headers(raw).forEach((v, k) => (headers[k] = v))
    sent.push({
      url: String(input),
      headers,
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    })
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json', 'request-id': 'req_test' },
    })
  }) as typeof fetch
  return { fetchFn, sent }
}

const message = (text: string, stop = 'end_turn') => ({
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model: 'claude-opus-5-6',
  content: [{ type: 'text', text }],
  stop_reason: stop,
  stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 10 },
})

const request = {
  system: 'You write.',
  prompt: 'Tell it.',
  schema: PassageReplySchema,
  maxTokens: 8000,
  effort: 'low' as const,
}

describe('Claude adapter', () => {
  it('sends a structured-output request from the browser with the player key', async () => {
    const { fetchFn, sent } = fakeFetch({ body: message('{"passage":"Rain falls on you."}') })
    const provider = createAnthropicProvider({
      apiKey: 'sk-test',
      model: 'claude-opus-5-6',
      fetch: fetchFn,
    })
    const reply = await provider.generateText(request)
    expect(reply).toEqual({ passage: 'Rain falls on you.' })

    expect(sent).toHaveLength(1)
    const { url, headers, body } = sent[0]!
    expect(url).toContain('api.anthropic.com/v1/messages')
    // This SDK sends the key as a bearer token; nothing else from the environment.
    expect(headers.authorization ?? headers['x-api-key']).toMatch(/^(Bearer )?sk-test$/)
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true')
    expect(headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01')
    expect(body.model).toBe('claude-opus-5-6')
    expect(body.max_tokens).toBe(8000)
    expect(body.system).toBe('You write.')
    expect(body.fallbacks).toBe('default')
    const config = body.output_config as {
      effort: string
      format: { type: string; schema: object }
    }
    expect(config.effort).toBe('low')
    expect(config.format.type).toBe('json_schema')
    expect(JSON.stringify(config.format.schema)).toContain('passage')
    expect(body).not.toHaveProperty('temperature')
    expect(body).not.toHaveProperty('thinking')
  })

  it('leaves out server-side fallbacks for models without them', async () => {
    const { fetchFn, sent } = fakeFetch({ body: message('{"passage":"x"}') })
    const provider = createAnthropicProvider({
      apiKey: 'k',
      model: 'claude-haiku-5-5',
      fetch: fetchFn,
    })
    await provider.generateText(request)
    expect(sent[0]!.body).not.toHaveProperty('fallbacks')
    expect(sent[0]!.headers['anthropic-beta'] ?? '').not.toContain('server-side-fallback')
  })

  it('turns a refusal into an AiError', async () => {
    const { fetchFn } = fakeFetch({ body: message('', 'refusal') })
    const provider = createAnthropicProvider({
      apiKey: 'k',
      model: 'claude-opus-5-6',
      fetch: fetchFn,
    })
    await expect(provider.generateText(request)).rejects.toMatchObject({ kind: 'refused' })
  })

  it('rejects output that failed the schema', async () => {
    const { fetchFn } = fakeFetch({ body: message('', 'schema_enforcement_failed') })
    const provider = createAnthropicProvider({
      apiKey: 'k',
      model: 'claude-opus-5-6',
      fetch: fetchFn,
    })
    await expect(provider.generateText(request)).rejects.toMatchObject({ kind: 'bad-output' })
  })

  it('reports a rejected key', async () => {
    const { fetchFn } = fakeFetch({
      status: 401,
      body: {
        type: 'error',
        error: { type: 'authentication_error', message: 'invalid x-api-key' },
      },
    })
    const provider = createAnthropicProvider({
      apiKey: 'bad',
      model: 'claude-opus-5-6',
      fetch: fetchFn,
    })
    const err = await provider.generateText(request).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AiError)
    expect((err as AiError).kind).toBe('auth')
  })
})
