import { z } from 'zod'
import { STORY_TONES } from './types'

/**
 * Story AI settings. The API key is typed in by the player and never leaves
 * their browser except in requests to the provider they chose. It is kept
 * in memory only, unless the player asks to remember it on this device.
 *
 * Storage keys carry the 'unwritten' prefix: every GitHub Pages project on
 * the same github.io account shares one origin, and so one localStorage.
 */

export const STORY_PROVIDERS = ['none', 'anthropic'] as const
export type StoryProviderId = (typeof STORY_PROVIDERS)[number]

/** Claude models offered for the Story AI; the first is the default. */
export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-6', label: 'Claude Opus 5.6 (best writing)' },
  { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6 (faster, cheaper)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
] as const
export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0].id

export const AiSettingsSchema = z.object({
  provider: z.enum(STORY_PROVIDERS),
  apiKey: z.string(),
  /** Keep the key in localStorage. Off: the key is forgotten when the tab closes. */
  rememberKey: z.boolean(),
  model: z.string().min(1),
  tone: z.enum(STORY_TONES),
})
export type AiSettings = z.infer<typeof AiSettingsSchema>

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'none',
  apiKey: '',
  rememberKey: false,
  model: DEFAULT_CLAUDE_MODEL,
  tone: 'Standard',
}

export const SETTINGS_KEY = 'unwritten.ai.settings'
export const API_KEY_KEY = 'unwritten.ai.key'

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function loadAiSettings(storage: KeyValueStorage | null): AiSettings {
  if (!storage) return { ...DEFAULT_AI_SETTINGS }
  try {
    const raw = storage.getItem(SETTINGS_KEY)
    const parsed = raw ? AiSettingsSchema.partial().parse(JSON.parse(raw)) : {}
    const apiKey = storage.getItem(API_KEY_KEY) ?? ''
    return { ...DEFAULT_AI_SETTINGS, ...parsed, apiKey, rememberKey: apiKey !== '' }
  } catch {
    return { ...DEFAULT_AI_SETTINGS }
  }
}

/** Saves the settings; the key is written only when the player asked to remember it. */
export function saveAiSettings(storage: KeyValueStorage | null, settings: AiSettings): void {
  if (!storage) return
  const { apiKey, rememberKey, ...rest } = settings
  storage.setItem(SETTINGS_KEY, JSON.stringify(rest))
  if (rememberKey && apiKey) storage.setItem(API_KEY_KEY, apiKey)
  else storage.removeItem(API_KEY_KEY)
}

/** Whether the Story AI can be called with these settings. */
export function aiEnabled(settings: AiSettings): boolean {
  return settings.provider !== 'none' && settings.apiKey.trim() !== ''
}
