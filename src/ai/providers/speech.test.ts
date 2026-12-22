import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectSpeech } from './connect'
import { providerById, providersFor } from './registry'
import { DEFAULT_SLOT, keyStorageName, loadSlot, saveSlot, type SlotSettings } from './slots'
import { fakeFetch, memoryStorage } from './test/helpers'

/** Voice AI adapters, against a mocked network. */

const MP3 = new Uint8Array([0xff, 0xfb, 0x90, 0x44, 0, 0, 0, 0])
const KEY = 'sk_0123456789abcdef0123456789abcdef'

const slot = (
  provider: string,
  values: Record<string, string> = {},
  relayUrl = '',
): SlotSettings => ({
  ...DEFAULT_SLOT,
  provider,
  apiKey: KEY,
  values: { [provider]: values },
  relayUrl,
})

afterEach(() => vi.restoreAllMocks())

describe('Voice AI slot', () => {
  it('offers OpenAI, ElevenLabs and a custom endpoint, and no text-only provider', () => {
    expect(providersFor('speech').map((p) => p.id)).toEqual(['openai', 'elevenlabs', 'custom'])
    expect(providerById('elevenlabs')!.capabilities).toEqual(['speech'])
  })

  it('keeps its keys apart from the Story and Art slots', () => {
    const storage = memoryStorage()
    saveSlot(storage, 'voice', { ...slot('openai'), rememberKey: true }, {})
    expect(storage.getItem(keyStorageName('voice', 'openai'))).toBe(KEY)
    expect(storage.getItem(keyStorageName('story', 'openai'))).toBeNull()
    expect(storage.getItem(keyStorageName('art', 'openai'))).toBeNull()
    expect(loadSlot(storage, 'voice').slot.apiKey).toBe(KEY)
    expect(loadSlot(storage, 'story').slot.provider).toBe('none')
    expect([...storage.map.keys()].every((k) => k.startsWith('unwritten.'))).toBe(true)
  })
})

describe('OpenAI text to speech', () => {
  it('posts the passage to /audio/speech and returns an MP3 blob', async () => {
    const { fetchFn, sent } = fakeFetch({ bytes: MP3, type: 'audio/mpeg' })
    const voice = await connectSpeech(slot('openai'), fetchFn)
    const audio = await voice.speak({ text: 'The river runs cold.' })
    expect(sent[0]!.url).toBe('https://api.openai.com/v1/audio/speech')
    expect(sent[0]!.headers.authorization).toBe(`Bearer ${KEY}`)
    expect(sent[0]!.body).toEqual({
      model: 'gpt-4o-mini-tts',
      voice: 'fable',
      input: 'The river runs cold.',
      response_format: 'mp3',
    })
    expect(audio.mimeType).toBe('audio/mpeg')
    expect(audio.blob.size).toBe(MP3.length)
    expect(voice.identity).toBe('openai:gpt-4o-mini-tts:fable')
  })

  it('checks the key for free with a model lookup', async () => {
    const { fetchFn, sent } = fakeFetch({ json: { id: 'gpt-4o-mini-tts' } })
    await (await connectSpeech(slot('openai'), fetchFn)).check()
    expect(sent[0]).toMatchObject({
      method: 'GET',
      url: 'https://api.openai.com/v1/models/gpt-4o-mini-tts',
    })
  })

  it('reports a rejected key without the key in the message', async () => {
    const { fetchFn } = fakeFetch({ status: 401, json: { error: { message: `bad key ${KEY}` } } })
    const voice = await connectSpeech(slot('openai'), fetchFn)
    const err = (await voice.speak({ text: 'Hello.' }).catch((e: Error) => e)) as Error
    expect(err.message).toMatch(/rejected the key/)
    expect(err.message).not.toContain(KEY)
  })

  it('refuses a reply that is not a recording', async () => {
    const { fetchFn } = fakeFetch({ json: { ok: true } })
    const voice = await connectSpeech(slot('openai'), fetchFn)
    await expect(voice.speak({ text: 'Hello.' })).rejects.toThrow(/instead of a recording/)
  })
})

describe('ElevenLabs', () => {
  it('posts to the voice with the xi-api-key header', async () => {
    const { fetchFn, sent } = fakeFetch({ bytes: MP3, type: 'audio/mpeg' })
    const voice = await connectSpeech(slot('elevenlabs', { voice: 'abc123' }), fetchFn)
    const audio = await voice.speak({ text: 'Snow falls on the pass.' })
    expect(sent[0]!.url).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/abc123?output_format=mp3_44100_128',
    )
    expect(sent[0]!.headers['xi-api-key']).toBe(KEY)
    expect(sent[0]!.body).toEqual({
      text: 'Snow falls on the pass.',
      model_id: 'eleven_multilingual_v2',
    })
    expect(audio.provider).toBe('elevenlabs')
  })

  it('checks the voice for free, and reads its error format', async () => {
    const ok = fakeFetch({ json: { voice_id: 'JBFqnCBsd6RMkjVDRZzb' } })
    await (await connectSpeech(slot('elevenlabs'), ok.fetchFn)).check()
    expect(ok.sent[0]!.url).toBe('https://api.elevenlabs.io/v1/voices/JBFqnCBsd6RMkjVDRZzb')
    const bad = fakeFetch({
      status: 401,
      json: { detail: { status: 'invalid_api_key', message: `Invalid key ${KEY}` } },
    })
    const err = (await (
      await connectSpeech(slot('elevenlabs'), bad.fetchFn)
    )
      .check()
      .catch((e: Error) => e)) as Error
    expect(err.message).toMatch(/ElevenLabs rejected the key/)
    expect(err.message).not.toContain(KEY)
  })
})

describe('custom speech endpoint', () => {
  it('uses its base URL, model and voice, and goes through the relay when set', async () => {
    const { fetchFn, sent } = fakeFetch({ bytes: MP3, type: 'audio/mpeg' })
    const voice = await connectSpeech(
      slot(
        'custom',
        { baseUrl: 'https://tts.example.org/v1/', model: 'kokoro', voice: 'bella' },
        'https://relay.example.workers.dev',
      ),
      fetchFn,
    )
    await voice.speak({ text: 'Rain on the glass.' })
    expect(sent[0]!.url).toBe('https://relay.example.workers.dev/tts.example.org/v1/audio/speech')
    expect(sent[0]!.body).toMatchObject({ model: 'kokoro', voice: 'bella' })
  })

  it('needs a base URL, model and voice before it connects', async () => {
    await expect(connectSpeech(slot('custom'), fakeFetch({ json: {} }).fetchFn)).rejects.toThrow(
      /base url/i,
    )
  })
})
