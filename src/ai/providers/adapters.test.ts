import type { ArtFormat } from '../art/types'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { AiError } from '../types'
import { DEFAULT_SLOT, type SlotSettings } from './slots'
import { connectImage, connectText } from './connect'
import { fakeFetch, JPEG_BYTES, PNG_BASE64, pngBytes, type Reply } from './test/helpers'

/** Every built-in adapter, text and picture, against a mocked network. */

const Reply = z.object({ passage: z.string() })
const textRequest = {
  system: 'You narrate.',
  prompt: 'Write one line.',
  schema: Reply,
  maxTokens: 500,
  effort: 'low' as const,
}

function slot(provider: string, values: Record<string, string>, extra: Partial<SlotSettings> = {}) {
  return {
    ...DEFAULT_SLOT,
    provider,
    apiKey: 'test-key-123',
    values: { [provider]: values },
    ...extra,
  }
}

async function text(settings: SlotSettings, ...replies: Reply[]) {
  const { fetchFn, sent } = fakeFetch(...replies)
  const provider = await connectText(settings, fetchFn)
  return { result: await provider.generateText(textRequest), sent, provider }
}

async function image(settings: SlotSettings, format: ArtFormat, ...replies: Reply[]) {
  const { fetchFn, sent } = fakeFetch(...replies)
  const provider = await connectImage(settings, fetchFn)
  return { result: await provider.generateImage({ prompt: 'a hill', format }), sent, provider }
}

const kindOf = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (err) {
    return err instanceof AiError ? err.kind : 'not an AiError'
  }
  return 'no error'
}

const chat = (content: string, finish = 'stop') => ({
  json: { choices: [{ finish_reason: finish, message: { content } }] },
})

describe('OpenAI', () => {
  it('writes text through chat completions in JSON mode', async () => {
    const { result, sent } = await text(
      slot('openai', { model: 'gpt-test' }),
      chat('{"passage":"Rain."}'),
    )
    expect(result).toEqual({ passage: 'Rain.' })
    expect(sent[0]!.url).toBe('https://api.openai.com/v1/chat/completions')
    expect(sent[0]!.headers.authorization).toBe('Bearer test-key-123')
    expect(sent[0]!.body).toMatchObject({
      model: 'gpt-test',
      max_completion_tokens: 500,
      response_format: { type: 'json_object' },
    })
    const messages = sent[0]!.body!.messages as { role: string; content: string }[]
    expect(messages[0]!.content).toContain('JSON Schema')
    expect(messages[1]).toEqual({ role: 'user', content: 'Write one line.' })
  })

  it('maps refusals, cut-off and wrong shapes onto error kinds', async () => {
    const s = slot('openai', {})
    const run = (r: Reply) => kindOf(text(s, r))
    expect(await run({ json: { choices: [{ message: { refusal: 'no' } }] } })).toBe('refused')
    expect(await run(chat('{"passage":', 'length'))).toBe('bad-output')
    expect(await run(chat('{"wrong":1}'))).toBe('bad-output')
    expect(await run({ status: 401, json: { error: { message: 'bad key' } } })).toBe('auth')
    expect(await run({ status: 429, json: {} })).toBe('rate-limit')
    expect(await run({ status: 503, json: {} })).toBe('unavailable')
    expect(await run({ networkError: 'Failed to fetch' })).toBe('network')
  })

  it('paints with images/generations and the default model', async () => {
    const { result, sent } = await image(slot('openai', {}), 'tall', {
      json: { data: [{ b64_json: PNG_BASE64 }] },
    })
    expect(result.mimeType).toBe('image/png')
    expect(result.blob).toBeInstanceOf(Blob)
    expect(result).toMatchObject({ provider: 'openai', model: 'gpt-image-1', source: 'base64' })
    expect(sent[0]!.url).toBe('https://api.openai.com/v1/images/generations')
    expect(sent[0]!.body).toMatchObject({ model: 'gpt-image-1', n: 1, size: '1024x1536' })
  })

  it('checks the key for free with a model lookup', async () => {
    const { fetchFn, sent } = fakeFetch({ json: { id: 'gpt-image-1' } })
    await (await connectImage(slot('openai', {}), fetchFn)).checkModel()
    expect(sent[0]).toMatchObject({
      method: 'GET',
      url: 'https://api.openai.com/v1/models/gpt-image-1',
    })
  })
})

describe('Anthropic Claude', () => {
  it('writes text through the Messages API with the browser header', async () => {
    const { result, sent } = await text(slot('anthropic', {}), {
      json: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-6',
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: '{"passage":"Ash falls."}' }],
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    })
    expect(result).toEqual({ passage: 'Ash falls.' })
    expect(sent[0]!.url).toContain('https://api.anthropic.com/v1/messages')
    expect(sent[0]!.headers['x-api-key'] ?? sent[0]!.headers.authorization).toMatch(
      /^(Bearer )?test-key-123$/,
    )
    expect(sent[0]!.headers['anthropic-dangerous-direct-browser-access']).toBe('true')
    expect(sent[0]!.body).toMatchObject({ model: 'claude-opus-5-6', max_tokens: 500 })
  })

  it('offers text only (Claude cannot make pictures)', async () => {
    expect(await kindOf(connectImage(slot('anthropic', {})))).toBe('auth')
  })
})

describe('Google Gemini', () => {
  it('writes text with generateContent in JSON mode', async () => {
    const { result, sent } = await text(slot('gemini', {}), {
      json: {
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: '```json\n{"passage":"Wind."}\n```' }] },
          },
        ],
      },
    })
    expect(result).toEqual({ passage: 'Wind.' })
    expect(sent[0]!.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    )
    expect(sent[0]!.headers['x-goog-api-key']).toBe('test-key-123')
    expect(sent[0]!.body).toMatchObject({
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 500 },
    })
  })

  it('reports blocked text as refused', async () => {
    const blocked = { json: { promptFeedback: { blockReason: 'SAFETY' } } }
    expect(await kindOf(text(slot('gemini', {}), blocked))).toBe('refused')
    const safety = { json: { candidates: [{ finishReason: 'SAFETY' }] } }
    expect(await kindOf(text(slot('gemini', {}), safety))).toBe('refused')
  })

  it('paints with an image reply in the right aspect', async () => {
    const { result, sent } = await image(slot('gemini', {}), 'wide', {
      json: {
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: PNG_BASE64 } }] } },
        ],
      },
    })
    // The type comes from the bytes, not the label.
    expect(result.mimeType).toBe('image/png')
    expect(result.provider).toBe('gemini')
    expect(sent[0]!.url).toContain('gemini-2.5-flash-image:generateContent')
    expect(sent[0]!.body).toMatchObject({
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } },
    })
  })
})

describe('picture sizes', () => {
  it('ask OpenAI for the nearest supported size for each format', async () => {
    const sizes: string[] = []
    for (const format of ['wide', 'tall', 'square', 'icon'] as const) {
      const { sent } = await image(slot('openai', {}), format, {
        json: { data: [{ b64_json: PNG_BASE64 }] },
      })
      sizes.push((sent[0]!.body as { size: string }).size)
    }
    expect(sizes).toEqual(['1536x1024', '1024x1536', '1024x1024', '1024x1024'])
  })

  it('send Gemini the latest portrait as a reference when given one', async () => {
    const { fetchFn, sent } = fakeFetch({
      json: {
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG_BASE64 } }] } },
        ],
      },
    })
    const provider = await connectImage(slot('gemini', {}), fetchFn)
    expect(provider.referenceImages).toBe(true)
    await provider.generateImage({
      prompt: 'a face',
      format: 'square',
      reference: { mimeType: 'image/png', base64: PNG_BASE64 },
    })
    const body = sent[0]!.body as {
      contents: { parts: { inlineData?: { data: string }; text?: string }[] }[]
      generationConfig: { imageConfig: { aspectRatio: string } }
    }
    expect(body.contents[0]!.parts[0]!.inlineData!.data).toBe(PNG_BASE64)
    expect(body.contents[0]!.parts.at(-1)!.text).toBe('a face')
    expect(body.generationConfig.imageConfig.aspectRatio).toBe('1:1')
  })
})

describe('Cloudflare Workers AI', () => {
  const relay = 'https://relay.example.workers.dev'
  const cf = (model?: string, extra: Partial<SlotSettings> = {}) =>
    slot(
      'cloudflare',
      { accountId: 'acc123', ...(model ? { model } : {}) },
      { relayUrl: relay, ...extra },
    )

  it('cannot be used without a relay (no CORS on the REST API)', async () => {
    expect(await kindOf(connectImage(cf(undefined, { relayUrl: '' })))).toBe('auth')
  })

  it('writes text through the OpenAI-compatible endpoint, via the relay', async () => {
    const { result, sent } = await text(cf(), chat('Sure! {"passage":"Steel."}'))
    expect(result).toEqual({ passage: 'Steel.' })
    expect(sent[0]!.url).toBe(
      `${relay}/api.cloudflare.com/client/v4/accounts/acc123/ai/v1/chat/completions`,
    )
    expect(sent[0]!.headers.authorization).toBe('Bearer test-key-123')
    expect(sent[0]!.body).toMatchObject({ model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' })
    expect(sent[0]!.body).not.toHaveProperty('response_format')
  })

  it('paints with FLUX.1 schnell (JSON in, base64 out)', async () => {
    const { result, sent } = await image(cf(), 'tall', {
      json: { success: true, errors: [], result: { image: PNG_BASE64 } },
    })
    expect(result).toMatchObject({
      mimeType: 'image/png',
      provider: 'cloudflare',
      model: '@cf/black-forest-labs/flux-1-schnell',
    })
    expect(sent[0]!.url).toBe(
      `${relay}/api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    )
    expect(sent[0]!.body).toEqual({ prompt: 'a hill', steps: 4 })
  })

  it('paints with Leonardo Phoenix (binary JPEG out)', async () => {
    const { result, sent } = await image(cf('@cf/leonardo/phoenix-1.0'), 'wide', {
      bytes: JPEG_BYTES,
      type: 'image/jpeg',
    })
    expect(result).toMatchObject({ mimeType: 'image/jpeg', source: 'binary' })
    expect(sent[0]!.body).toEqual({ prompt: 'a hill', width: 1344, height: 768 })
  })

  it('paints with Leonardo Lucid Origin (sizes in JSON)', async () => {
    const { sent } = await image(cf('@cf/leonardo/lucid-origin'), 'tall', {
      json: { result: { image: PNG_BASE64 } },
    })
    expect(sent[0]!.body).toEqual({ prompt: 'a hill', width: 832, height: 1216 })
  })

  it('paints with FLUX.2 (multipart form in)', async () => {
    const { result, sent } = await image(cf('@cf/black-forest-labs/flux-2-klein-4b'), 'square', {
      json: { result: { image: PNG_BASE64 } },
    })
    expect(result.mimeType).toBe('image/png')
    expect(sent[0]!.body).toEqual({ prompt: 'a hill', width: '1024', height: '1024' })
  })

  it('sends a separate negative prompt only to models that take one', async () => {
    const { fetchFn, sent } = fakeFetch(
      { json: { result: { image: PNG_BASE64 } } },
      { json: { result: { image: PNG_BASE64 } } },
    )
    const sdxl = await connectImage(cf('@cf/stabilityai/stable-diffusion-xl-base-1.0'), fetchFn)
    expect(sdxl.negativePrompt).toBe(true)
    await sdxl.generateImage({ prompt: 'a hill', negativePrompt: 'blurry', format: 'icon' })
    expect(sent[0]!.body).toEqual({
      prompt: 'a hill',
      width: 768,
      height: 768,
      negative_prompt: 'blurry',
    })
    const lucid = await connectImage(cf('@cf/leonardo/lucid-origin'), fetchFn)
    expect(lucid.negativePrompt).toBe(false)
    await lucid.generateImage({ prompt: 'a hill', negativePrompt: 'blurry', format: 'icon' })
    expect(sent[1]!.body).toEqual({ prompt: 'a hill', width: 768, height: 768 })
  })

  it('reads Cloudflare error replies', async () => {
    const err = await connectImage(
      cf(),
      fakeFetch({
        status: 400,
        json: { success: false, errors: [{ code: 5006, message: 'Bad input: prompt' }] },
      }).fetchFn,
    )
      .then((p) => p.generateImage({ prompt: 'x', format: 'square' }))
      .catch((e: unknown) => e as AiError)
    expect(err).toBeInstanceOf(AiError)
    expect((err as AiError).message).toContain('Bad input: prompt')
    const auth = {
      status: 401,
      json: { success: false, errors: [{ code: 10000, message: 'Authentication error' }] },
    }
    expect(await kindOf(image(cf(), 'tall', auth))).toBe('auth')
  })

  it('checks the token and model for free with a catalogue search', async () => {
    const found = { json: { result: [{ name: '@cf/black-forest-labs/flux-1-schnell' }] } }
    const { fetchFn, sent } = fakeFetch(found)
    await (await connectImage(cf(), fetchFn)).checkModel()
    expect(sent[0]!.method).toBe('GET')
    expect(sent[0]!.url).toBe(
      `${relay}/api.cloudflare.com/client/v4/accounts/acc123/ai/models/search?search=%40cf%2Fblack-forest-labs%2Fflux-1-schnell`,
    )
    const missing = fakeFetch({ json: { result: [] } })
    const p = await connectImage(cf(), missing.fetchFn)
    expect(await kindOf(p.checkModel())).toBe('unavailable')
  })
})

describe('Custom OpenAI-compatible endpoint', () => {
  const base = 'https://llm.example.org/v1/'

  it('writes text with chat completions at the given base URL', async () => {
    const { result, sent } = await text(
      slot('custom', { baseUrl: base, model: 'my-model', jsonMode: 'json_schema' }),
      chat('{"passage":"Hum."}'),
    )
    expect(result).toEqual({ passage: 'Hum.' })
    expect(sent[0]!.url).toBe('https://llm.example.org/v1/chat/completions')
    expect(sent[0]!.body).toMatchObject({
      model: 'my-model',
      max_tokens: 500,
      response_format: { type: 'json_schema' },
    })
  })

  it('works without a key (local tools) and sends no auth header then', async () => {
    const { sent } = await text(
      slot(
        'custom',
        { baseUrl: 'http://192.168.1.5:1234/v1', model: 'm', jsonMode: 'off' },
        { apiKey: '' },
      ),
      chat('{"passage":"Ok."}'),
    )
    expect(sent[0]!.headers).not.toHaveProperty('authorization')
    expect(sent[0]!.body).not.toHaveProperty('response_format')
  })

  it('needs a base URL and a model', async () => {
    expect(await kindOf(connectText(slot('custom', { model: 'm' })))).toBe('auth')
    expect(await kindOf(connectImage(slot('custom', { baseUrl: base })))).toBe('auth')
  })

  it('paints with image generations, base64 or a link', async () => {
    const s = slot('custom', { baseUrl: base, model: 'flux' })
    const b64 = await image(s, 'wide', { json: { data: [{ b64_json: PNG_BASE64 }] } })
    expect(b64.result).toMatchObject({
      mimeType: 'image/png',
      provider: 'custom',
      source: 'base64',
    })
    expect(b64.sent[0]!.url).toBe('https://llm.example.org/v1/images/generations')
    expect(b64.sent[0]!.body).toMatchObject({ model: 'flux', size: '1536x1024' })
  })
})

describe('picture links from providers', () => {
  it('are downloaded and normalised', async () => {
    const original = globalThis.fetch
    const download = fakeFetch({ bytes: pngBytes(), type: 'image/png' })
    globalThis.fetch = download.fetchFn
    try {
      const s = slot('custom', { baseUrl: 'https://llm.example.org/v1', model: 'flux' })
      const { result } = await image(s, 'tall', {
        json: { data: [{ url: 'https://cdn.example.org/pic.png' }] },
      })
      expect(result).toMatchObject({ mimeType: 'image/png', source: 'url' })
      expect(download.sent[0]!.url).toBe('https://cdn.example.org/pic.png')
      // The key never goes to the download host.
      expect(download.sent[0]!.headers).not.toHaveProperty('authorization')
    } finally {
      globalThis.fetch = original
    }
  })
})
