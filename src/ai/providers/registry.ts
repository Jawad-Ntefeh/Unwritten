import { CLAUDE_MODELS } from '../models'
import type { Capability, FieldDef, ProviderDef } from './types'
import { CLOUDFLARE_IMAGE_MODELS, CLOUDFLARE_TEXT_MODELS } from './catalog'

/**
 * Every AI provider the game knows. The settings screen is built from this
 * list: adding a provider here (with its adapter) needs no UI work.
 * Adapters are imported on demand, so a provider nobody picks costs nothing.
 */

const model = (extra: Partial<FieldDef>): FieldDef => ({
  id: 'model',
  label: 'Model',
  kind: 'text',
  required: true,
  ...extra,
})

const apiKey = (placeholder: string, label = 'API key'): FieldDef => ({
  id: 'apiKey',
  label,
  kind: 'secret',
  required: true,
  placeholder,
})

/** OpenAI's built-in text-to-speech voices. */
const OPENAI_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'nova',
  'onyx',
  'sage',
  'shimmer',
] as const

const voice = (fallback: string, known: readonly string[]): FieldDef => ({
  id: 'voice',
  label: 'Voice',
  kind: 'text',
  required: true,
  ...(fallback ? { default: fallback } : { placeholder: 'voice name' }),
  ...(known.length ? { suggestions: known } : {}),
})

const accountId: FieldDef = {
  id: 'accountId',
  label: 'Account ID',
  kind: 'text',
  required: true,
  placeholder: '32 letters and digits',
  help: 'Cloudflare dashboard: Workers AI, then “Use REST API”.',
}

const baseUrl = (placeholder: string): FieldDef => ({
  id: 'baseUrl',
  label: 'Base URL',
  kind: 'url',
  required: true,
  placeholder,
  help: 'The address that ends before /chat/completions or /images/generations.',
})

export const PROVIDERS: readonly ProviderDef[] = [
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    capabilities: ['text'],
    needsRelay: false,
    keyNote: 'Anthropic',
    fields: {
      text: [
        model({
          kind: 'select',
          default: CLAUDE_MODELS[0].id,
          options: CLAUDE_MODELS.map((m) => ({ value: m.id, label: m.label })),
        }),
        apiKey('sk-ant-…'),
      ],
    },
    text: async () => (await import('./anthropicAdapter')).anthropicText,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    capabilities: ['text', 'image', 'speech'],
    needsRelay: false,
    keyNote: 'OpenAI',
    fields: {
      text: [
        model({ default: 'gpt-5-mini', suggestions: ['gpt-5', 'gpt-5-mini'] }),
        apiKey('sk-…'),
      ],
      image: [model({ default: 'gpt-image-1', suggestions: ['gpt-image-1'] }), apiKey('sk-…')],
      speech: [
        model({
          default: 'gpt-4o-mini-tts',
          suggestions: ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd'],
        }),
        voice('fable', OPENAI_VOICES),
        apiKey('sk-…'),
      ],
    },
    text: async () => (await import('./adapters')).openaiText,
    image: async () => (await import('./adapters')).openaiImage,
    speech: async () => (await import('./speech')).openaiSpeech,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    capabilities: ['text', 'image'],
    needsRelay: false,
    keyNote: 'Google',
    fields: {
      text: [
        model({ default: 'gemini-2.5-flash', suggestions: ['gemini-2.5-flash', 'gemini-2.5-pro'] }),
        apiKey('AIza…'),
      ],
      image: [
        model({ default: 'gemini-2.5-flash-image', suggestions: ['gemini-2.5-flash-image'] }),
        apiKey('AIza…'),
      ],
    },
    text: async () => (await import('./adapters')).geminiText,
    image: async () => (await import('./adapters')).geminiImage,
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    capabilities: ['text', 'image'],
    needsRelay: true,
    keyNote: 'Cloudflare',
    fields: {
      text: [
        accountId,
        model({ default: CLOUDFLARE_TEXT_MODELS[0], suggestions: CLOUDFLARE_TEXT_MODELS }),
        apiKey('API token', 'API token'),
      ],
      image: [
        accountId,
        model({
          default: CLOUDFLARE_IMAGE_MODELS[0],
          suggestions: CLOUDFLARE_IMAGE_MODELS,
          help: 'FLUX.1 schnell is the cheapest; Leonardo models (lucid-origin, phoenix) cost more.',
        }),
        apiKey('API token', 'API token'),
      ],
    },
    text: async () => (await import('./adapters')).cloudflareText,
    image: async () => (await import('./adapters')).cloudflareImage,
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    capabilities: ['speech'],
    needsRelay: false,
    keyNote: 'ElevenLabs',
    fields: {
      speech: [
        {
          id: 'voice',
          label: 'Voice ID',
          kind: 'text',
          required: true,
          default: 'JBFqnCBsd6RMkjVDRZzb',
          help: 'ElevenLabs: Voices, pick a voice, then “Copy voice ID”. Blank: a calm narrator voice.',
        },
        {
          id: 'model',
          label: 'Model',
          kind: 'select',
          required: true,
          default: 'eleven_multilingual_v2',
          options: [
            { value: 'eleven_multilingual_v2', label: 'Multilingual v2 (best quality)' },
            { value: 'eleven_flash_v2_5', label: 'Flash v2.5 (fastest, cheapest)' },
            { value: 'eleven_turbo_v2_5', label: 'Turbo v2.5' },
          ],
        },
        apiKey('sk_…'),
      ],
    },
    speech: async () => (await import('./speech')).elevenlabsSpeech,
  },
  {
    id: 'custom',
    name: 'Custom endpoint (OpenAI-compatible)',
    capabilities: ['text', 'image', 'speech'],
    needsRelay: false,
    keyNote: 'the endpoint you entered',
    fields: {
      text: [
        baseUrl('https://openrouter.ai/api/v1'),
        model({ placeholder: 'model id' }),
        { ...apiKey('key (blank if none)'), required: false },
        {
          id: 'jsonMode',
          label: 'JSON mode',
          kind: 'select',
          required: true,
          default: 'json_object',
          options: [
            { value: 'json_object', label: 'JSON object (most APIs)' },
            { value: 'json_schema', label: 'JSON schema' },
            { value: 'off', label: 'Off (instructions only)' },
          ],
        },
      ],
      image: [
        baseUrl('https://api.together.xyz/v1'),
        model({ placeholder: 'model id' }),
        { ...apiKey('key (blank if none)'), required: false },
        {
          id: 'size',
          label: 'Picture size',
          kind: 'select',
          required: true,
          default: '1024x1536',
          options: [
            { value: '1024x1536', label: '1024×1536 / 1536×1024 / 1024×1024' },
            { value: '832x1216', label: '832×1216 / 1216×832 / 832×832' },
            { value: '768x1024', label: '768×1024 / 1024×768 / 768×768' },
            { value: '1024x1024', label: '1024×1024 (square)' },
          ],
        },
      ],
      speech: [
        {
          ...baseUrl('https://api.openai.com/v1'),
          help: 'The address that ends before /audio/speech (an OpenAI-compatible speech API).',
        },
        model({ placeholder: 'model id' }),
        voice('', []),
        { ...apiKey('key (blank if none)'), required: false },
      ],
    },
    text: async () => (await import('./adapters')).customText,
    image: async () => (await import('./adapters')).customImage,
    speech: async () => (await import('./speech')).customSpeech,
  },
]

export function providerById(id: string): ProviderDef | null {
  return PROVIDERS.find((p) => p.id === id) ?? null
}

export function providersFor(capability: Capability): ProviderDef[] {
  return PROVIDERS.filter((p) => p.capabilities.includes(capability))
}
