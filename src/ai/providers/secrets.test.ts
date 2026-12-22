import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { DEFAULT_SLOT, type SlotSettings } from './slots'
import { connectImage, connectText } from './connect'
import { providersFor } from './registry'
import { redact } from './redact'
import { fakeFetch, type Reply } from './test/helpers'

/**
 * Keys never appear in messages, logs or error reports, whatever a provider
 * or the network sends back (some APIs echo part of the request in errors).
 */

const KEY = 'sk-SECRET-a1b2c3d4e5f6g7h8'
const OTHER_KEY = 'AIza-OTHER-SECRET-99887766554433221100'

const REQUIRED: Record<string, Record<string, string>> = {
  cloudflare: { accountId: 'acc' },
  custom: { baseUrl: 'https://llm.example.org/v1', model: 'm' },
}

function settingsFor(provider: string): SlotSettings {
  return {
    ...DEFAULT_SLOT,
    provider,
    apiKey: KEY,
    keys: { other: OTHER_KEY },
    values: { [provider]: REQUIRED[provider] ?? {} },
    relayUrl: provider === 'cloudflare' ? 'https://relay.example.workers.dev' : '',
  }
}

/** Replies that repeat the key back, in every place an error message could come from. */
const LEAKY: Reply[] = [
  { status: 401, json: { error: { message: `Invalid key ${KEY}` } } },
  { status: 400, json: { errors: [{ code: 1, message: `bad token Bearer ${KEY}` }] } },
  { status: 500, json: { error: `upstream said ${KEY} and ${OTHER_KEY}` } },
  { status: 200, json: { weird: KEY } },
  { networkError: `connect failed for ${KEY}` },
]

const request = {
  system: 's',
  prompt: 'p',
  schema: z.object({ passage: z.string() }),
  maxTokens: 50,
  effort: 'low' as const,
}

let logged: string[]
beforeEach(() => {
  logged = []
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(
        args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a))).join(' '),
      )
    })
  }
})
afterEach(() => vi.restoreAllMocks())

async function messageOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (err) {
    const e = err as Error
    return `${e.name} ${e.message} ${e.stack ?? ''} ${JSON.stringify(e)}`
  }
  return 'no error'
}

function expectClean(text: string) {
  expect(text).not.toContain(KEY)
  expect(text).not.toContain(OTHER_KEY)
  expect(text).not.toContain('a1b2c3d4e5f6')
}

describe('no key in errors or logs', () => {
  for (const def of providersFor('text')) {
    it(`text: ${def.name}`, async () => {
      for (const reply of LEAKY) {
        const { fetchFn } = fakeFetch(reply)
        const msg = await messageOf(async () =>
          (await connectText(settingsFor(def.id), fetchFn)).generateText(request),
        )
        expect(msg).not.toBe('no error')
        expectClean(msg)
      }
      expectClean(logged.join('\n'))
    })
  }

  for (const def of providersFor('image')) {
    it(`pictures: ${def.name}`, async () => {
      for (const reply of LEAKY) {
        const { fetchFn } = fakeFetch(reply)
        const provider = await connectImage(settingsFor(def.id), fetchFn)
        const paint = await messageOf(() =>
          provider.generateImage({ prompt: 'p', aspect: 'portrait' }),
        )
        const check = await messageOf(() => provider.checkModel())
        expect(paint).not.toBe('no error')
        expectClean(paint)
        expectClean(check)
      }
      expectClean(logged.join('\n'))
    })
  }

  it('hides keys even when only part of the reply is known', () => {
    expect(redact(`x ${KEY} y`, [KEY])).toBe('x [hidden] y')
    expect(redact('auth: Bearer abcdefghijklmnop')).toBe('auth: [hidden]')
    expect(redact('see https://x.example/?key=AIzaSyA123&b=2')).toBe(
      'see https://x.example/?key=[hidden]&b=2',
    )
    expect(redact('sk-proj-abcdefghijkl was wrong')).toBe('[hidden] was wrong')
    expect(redact('AIzaSyD-abcdefghijklmnopqrstu is bad')).toBe('[hidden] is bad')
  })

  it('sends a key only to its own provider', async () => {
    const { fetchFn, sent } = fakeFetch({
      json: { choices: [{ message: { content: '{"passage":"x"}' } }] },
    })
    await (await connectText(settingsFor('openai'), fetchFn)).generateText(request)
    const all = JSON.stringify(sent)
    expect(all).toContain(KEY)
    expect(all).not.toContain(OTHER_KEY)
    expect(sent.every((s) => s.url.startsWith('https://api.openai.com/'))).toBe(true)
  })
})
