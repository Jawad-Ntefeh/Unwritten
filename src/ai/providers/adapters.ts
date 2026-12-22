import { createCloudflareImageProvider, createCloudflareTextProvider } from './cloudflare'
import { createGeminiImageProvider, createGeminiTextProvider } from './gemini'
import {
  createCompatibleImageProvider,
  createCompatibleTextProvider,
  type JsonMode,
} from './openaiCompatible'
import type { AdapterConfig } from './types'

/** Registry entry points: each turns the player's settings into an adapter. */

const v = (config: AdapterConfig, id: string) => (config.values[id] ?? '').trim()
const download: typeof fetch = (input, init) => globalThis.fetch(input, init)

const OPENAI = 'https://api.openai.com/v1'

export const openaiText = (config: AdapterConfig) =>
  createCompatibleTextProvider({
    baseUrl: OPENAI,
    model: v(config, 'model'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    service: 'OpenAI',
    jsonMode: 'json_object',
    tokenField: 'max_completion_tokens',
  })

export const openaiImage = (config: AdapterConfig) =>
  createCompatibleImageProvider({
    baseUrl: OPENAI,
    model: v(config, 'model'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    download,
    service: 'OpenAI',
    providerId: 'openai',
    sizes: { portrait: '1024x1536', landscape: '1536x1024' },
    extraBody: { quality: 'medium', output_format: 'jpeg', output_compression: 85 },
    checkWithModelLookup: true,
  })

export const geminiText = (config: AdapterConfig) =>
  createGeminiTextProvider({
    apiKey: config.apiKey.trim(),
    model: v(config, 'model'),
    fetch: config.fetch,
  })

export const geminiImage = (config: AdapterConfig) =>
  createGeminiImageProvider({
    apiKey: config.apiKey.trim(),
    model: v(config, 'model'),
    fetch: config.fetch,
  })

const cloudflareOptions = (config: AdapterConfig) => ({
  accountId: v(config, 'accountId'),
  apiToken: config.apiKey,
  model: v(config, 'model'),
  fetch: config.fetch,
})

export const cloudflareText = (config: AdapterConfig) =>
  createCloudflareTextProvider(cloudflareOptions(config))

export const cloudflareImage = (config: AdapterConfig) =>
  createCloudflareImageProvider(cloudflareOptions(config))

export const customText = (config: AdapterConfig) =>
  createCompatibleTextProvider({
    baseUrl: v(config, 'baseUrl'),
    model: v(config, 'model'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    service: 'Custom endpoint',
    jsonMode: (v(config, 'jsonMode') || 'json_object') as JsonMode,
    tokenField: 'max_tokens',
  })

/** '1024x1536' means portrait 1024×1536 and landscape 1536×1024. */
function customSizes(size: string) {
  const [w, h] = (size || '1024x1536').split('x')
  return { portrait: `${w}x${h}`, landscape: `${h}x${w}` }
}

export const customImage = (config: AdapterConfig) =>
  createCompatibleImageProvider({
    baseUrl: v(config, 'baseUrl'),
    model: v(config, 'model'),
    apiKey: config.apiKey,
    fetch: config.fetch,
    download,
    service: 'Custom endpoint',
    providerId: 'custom',
    sizes: customSizes(v(config, 'size')),
    extraBody: { response_format: 'b64_json' },
    checkWithModelLookup: false,
  })
