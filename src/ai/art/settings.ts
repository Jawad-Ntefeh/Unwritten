import { z } from 'zod'
import { ART_STYLES } from './types'

/**
 * Art AI settings. Like the Story AI key, the art key is typed in by the
 * player, kept in memory unless they ask to remember it, and only ever sent
 * to the provider they chose. Storage keys carry the 'unwritten' prefix.
 */

export const ART_PROVIDERS = ['none', 'openai', 'google'] as const
export type ArtProviderId = (typeof ART_PROVIDERS)[number]

export const ART_PROVIDER_INFO: Readonly<
  Record<Exclude<ArtProviderId, 'none'>, { label: string; defaultModel: string; keyHint: string }>
> = {
  openai: { label: 'OpenAI Images', defaultModel: 'gpt-image-1', keyHint: 'sk-…' },
  google: { label: 'Google Gemini', defaultModel: 'gemini-2.5-flash-image', keyHint: 'AIza…' },
}

export const ArtSettingsSchema = z.object({
  provider: z.enum(ART_PROVIDERS),
  apiKey: z.string(),
  rememberKey: z.boolean(),
  /** Model id; empty means the provider's default. */
  model: z.string(),
  style: z.enum(ART_STYLES),
})
export type ArtSettings = z.infer<typeof ArtSettingsSchema>

export const DEFAULT_ART_SETTINGS: ArtSettings = {
  provider: 'none',
  apiKey: '',
  rememberKey: false,
  model: '',
  style: 'Manhwa',
}

export const ART_SETTINGS_KEY = 'unwritten.art.settings'
export const ART_KEY_KEY = 'unwritten.art.key'

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function loadArtSettings(storage: KeyValueStorage | null): ArtSettings {
  if (!storage) return { ...DEFAULT_ART_SETTINGS }
  try {
    const raw = storage.getItem(ART_SETTINGS_KEY)
    const parsed = raw ? ArtSettingsSchema.partial().parse(JSON.parse(raw)) : {}
    const apiKey = storage.getItem(ART_KEY_KEY) ?? ''
    return { ...DEFAULT_ART_SETTINGS, ...parsed, apiKey, rememberKey: apiKey !== '' }
  } catch {
    return { ...DEFAULT_ART_SETTINGS }
  }
}

/** Saves the settings; the key is written only when the player asked to remember it. */
export function saveArtSettings(storage: KeyValueStorage | null, settings: ArtSettings): void {
  if (!storage) return
  const { apiKey, rememberKey, ...rest } = settings
  storage.setItem(ART_SETTINGS_KEY, JSON.stringify(rest))
  if (rememberKey && apiKey) storage.setItem(ART_KEY_KEY, apiKey)
  else storage.removeItem(ART_KEY_KEY)
}

export function artEnabled(settings: ArtSettings): boolean {
  return settings.provider !== 'none' && settings.apiKey.trim() !== ''
}

export function artModel(settings: ArtSettings): string {
  if (settings.provider === 'none') return ''
  return settings.model.trim() || ART_PROVIDER_INFO[settings.provider].defaultModel
}
