import { describe, expect, it } from 'vitest'
import { AiError } from '../types'
import { createGoogleImageProvider } from './google'
import { createOpenAiImageProvider } from './openai'
import { TINY_PNG } from './testing'

interface Sent {
  url: string
  method: string
  headers: Record<string, string>
  body: Record<string, unknown> | null
}

function fakeFetch(reply: { status?: number; body: unknown }) {
  const sent: Sent[] = []
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {}
    new Headers(init?.headers).forEach((v, k) => (headers[k] = v))
    sent.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers,
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    })
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 })
  }) as typeof fetch
  return { fetchFn, sent }
}

const kindOf = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (err) {
    return err instanceof AiError ? err.kind : 'not an AiError'
  }
  return 'no error'
}

describe('OpenAI image adapter', () => {
  it('asks for one picture of the right shape with the player key', async () => {
    const { fetchFn, sent } = fakeFetch({ body: { data: [{ b64_json: TINY_PNG }] } })
    const p = createOpenAiImageProvider({ apiKey: 'sk-test', model: 'gpt-image-1', fetch: fetchFn })
    const image = await p.generateImage({ prompt: 'a hill', aspect: 'portrait' })
    expect(image).toEqual({ mimeType: 'image/png', base64: TINY_PNG })
    expect(sent[0]!.url).toBe('https://api.openai.com/v1/images/generations')
    expect(sent[0]!.headers.authorization).toBe('Bearer sk-test')
    expect(sent[0]!.body).toMatchObject({
      model: 'gpt-image-1',
      prompt: 'a hill',
      n: 1,
      size: '1024x1536',
    })
  })

  it('maps failures onto error kinds', async () => {
    const make = (status: number, body: unknown) =>
      createOpenAiImageProvider({
        apiKey: 'k',
        model: 'm',
        fetch: fakeFetch({ status, body }).fetchFn,
      })
    const ask = (status: number, body: unknown) =>
      make(status, body).generateImage({ prompt: 'x', aspect: 'landscape' })
    expect(await kindOf(ask(401, { error: { message: 'bad key' } }))).toBe('auth')
    expect(await kindOf(ask(429, {}))).toBe('rate-limit')
    expect(await kindOf(ask(503, {}))).toBe('unavailable')
    expect(await kindOf(ask(400, { error: { message: 'rejected by the safety system' } }))).toBe(
      'refused',
    )
    expect(await kindOf(ask(200, { data: [] }))).toBe('bad-output')
    expect(
      await kindOf(
        ask(200, {
          data: [{ b64_json: 'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjwvc3ZnPg==' }],
        }),
      ),
    ).toBe('bad-output')
  })

  it('checks the key and model for free', async () => {
    const { fetchFn, sent } = fakeFetch({ body: { id: 'gpt-image-1' } })
    await createOpenAiImageProvider({
      apiKey: 'k',
      model: 'gpt-image-1',
      fetch: fetchFn,
    }).checkModel()
    expect(sent[0]).toMatchObject({
      method: 'GET',
      url: 'https://api.openai.com/v1/models/gpt-image-1',
    })
  })
})

describe('Google image adapter', () => {
  const reply = (parts: unknown[], extra: object = {}) => ({
    candidates: [{ finishReason: 'STOP', content: { parts } }],
    ...extra,
  })

  it('asks for an image reply and reads the inline picture', async () => {
    const { fetchFn, sent } = fakeFetch({
      body: reply([{ text: 'here' }, { inlineData: { mimeType: 'image/png', data: TINY_PNG } }]),
    })
    const p = createGoogleImageProvider({ apiKey: 'AIza-test', model: 'img-model', fetch: fetchFn })
    const image = await p.generateImage({ prompt: 'a hill', aspect: 'landscape' })
    expect(image.base64).toBe(TINY_PNG)
    expect(sent[0]!.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/img-model:generateContent',
    )
    expect(sent[0]!.headers['x-goog-api-key']).toBe('AIza-test')
    expect(sent[0]!.body).toMatchObject({
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } },
    })
  })

  it('reports blocked prompts as refusals', async () => {
    const ask = (body: unknown) =>
      createGoogleImageProvider({
        apiKey: 'k',
        model: 'm',
        fetch: fakeFetch({ body }).fetchFn,
      }).generateImage({
        prompt: 'x',
        aspect: 'portrait',
      })
    expect(await kindOf(ask({ promptFeedback: { blockReason: 'SAFETY' } }))).toBe('refused')
    expect(
      await kindOf(ask({ candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }] })),
    ).toBe('refused')
    expect(await kindOf(ask(reply([{ text: 'no picture' }])))).toBe('bad-output')
  })
})
