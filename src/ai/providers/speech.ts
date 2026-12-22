import { AiError } from '../types'
import type { SpeechAudio, SpeechProvider, SpeechRequest } from '../voice/types'
import { getJson, postJson, type HttpOptions } from './http'
import { trimBase } from './openaiCompatible'
import type { AdapterConfig } from './types'

/**
 * Voice AI adapters: text to speech for story passages. Each returns one
 * MP3 recording as a Blob. Every error passes through the registry's
 * redact() on its way out (connect.ts), so no key reaches a message.
 */

const v = (config: AdapterConfig, id: string) => (config.values[id] ?? '').trim()

/** The longest passage sent in one request (providers cap input; story passages are shorter). */
export const MAX_SPEECH_CHARS = 4000

async function recording(
  res: Response,
  meta: Omit<SpeechAudio, 'blob' | 'mimeType'>,
  service: string,
): Promise<SpeechAudio> {
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim()
  if (type.startsWith('application/json') || type.startsWith('text/')) {
    throw new AiError('other', `${service} sent text instead of a recording.`)
  }
  const blob = await res.blob()
  if (blob.size === 0) throw new AiError('other', `${service} sent an empty recording.`)
  const mimeType = type.startsWith('audio/') ? type : 'audio/mpeg'
  return {
    blob: blob.type === mimeType ? blob : new Blob([blob], { type: mimeType }),
    mimeType,
    ...meta,
  }
}

function input(request: SpeechRequest): string {
  const text = request.text.trim()
  if (!text) throw new AiError('other', 'There is nothing to read.')
  return text.slice(0, MAX_SPEECH_CHARS)
}

interface CompatibleSpeechOptions {
  baseUrl: string
  model: string
  voice: string
  apiKey: string
  fetch: typeof fetch
  service: string
  providerId: string
  /** Check with a free model lookup (OpenAI); else a one-word recording. */
  checkWithModelLookup: boolean
}

/** OpenAI's /audio/speech, and any API that copies it. */
export function createCompatibleSpeechProvider(o: CompatibleSpeechOptions): SpeechProvider {
  const base = trimBase(o.baseUrl)
  const key = o.apiKey.trim()
  const headers: Record<string, string> = key ? { authorization: `Bearer ${key}` } : {}
  const http = (signal?: AbortSignal): HttpOptions => ({
    fetch: o.fetch,
    service: o.service,
    signal,
  })
  const provider: SpeechProvider = {
    label: `${o.service} (${o.model}, ${o.voice})`,
    identity: `${o.providerId}:${o.model}:${o.voice}`,
    async check() {
      if (o.checkWithModelLookup) {
        await getJson(`${base}/models/${encodeURIComponent(o.model)}`, headers, http())
        return
      }
      await provider.speak({ text: 'Ready.' })
    },
    async speak(request) {
      const { res } = await postJson(
        `${base}/audio/speech`,
        headers,
        { model: o.model, voice: o.voice, input: input(request), response_format: 'mp3' },
        http(request.signal),
      )
      return recording(res, { provider: o.providerId, model: o.model, voice: o.voice }, o.service)
    },
  }
  return provider
}

export const openaiSpeech = (config: AdapterConfig) =>
  createCompatibleSpeechProvider({
    baseUrl: 'https://api.openai.com/v1',
    model: v(config, 'model'),
    voice: v(config, 'voice'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    service: 'OpenAI',
    providerId: 'openai',
    checkWithModelLookup: true,
  })

export const customSpeech = (config: AdapterConfig) =>
  createCompatibleSpeechProvider({
    baseUrl: v(config, 'baseUrl'),
    model: v(config, 'model'),
    voice: v(config, 'voice'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    service: 'Custom endpoint',
    providerId: 'custom',
    checkWithModelLookup: false,
  })

const ELEVENLABS = 'https://api.elevenlabs.io/v1'

export function elevenlabsSpeech(config: AdapterConfig): SpeechProvider {
  const voice = v(config, 'voice')
  const model = v(config, 'model')
  const headers = { 'xi-api-key': config.apiKey.trim() }
  const http = (signal?: AbortSignal): HttpOptions => ({
    fetch: config.fetch,
    service: 'ElevenLabs',
    signal,
  })
  return {
    label: `ElevenLabs (${model}, ${voice})`,
    identity: `elevenlabs:${model}:${voice}`,
    async check() {
      // Free: looks the voice up with the key.
      await getJson(`${ELEVENLABS}/voices/${encodeURIComponent(voice)}`, headers, http())
    },
    async speak(request) {
      const { res } = await postJson(
        `${ELEVENLABS}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
        { ...headers, accept: 'audio/mpeg' },
        { text: input(request), model_id: model },
        http(request.signal),
      )
      return recording(res, { provider: 'elevenlabs', model, voice }, 'ElevenLabs')
    },
  }
}
