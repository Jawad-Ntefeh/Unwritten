import type { TextProvider } from '../types'
import type { ImageProvider } from '../art/types'
import type { SpeechProvider } from '../voice/types'

/**
 * The provider registry's contracts. Each AI provider is one adapter that
 * declares what it can do and which settings it needs; the settings screen
 * is built from these declarations, so a new provider needs no UI work.
 */

export type Capability = 'text' | 'image' | 'speech'
/** The AI slots of the game: the Story AI writes, the Art AI paints, the Voice AI reads aloud. */
export type Slot = 'story' | 'art' | 'voice'
export const SLOT_CAPABILITY: Readonly<Record<Slot, Capability>> = {
  story: 'text',
  art: 'image',
  voice: 'speech',
}

export interface FieldDef {
  /** 'apiKey' is the one secret field: kept apart, never saved unless asked. */
  id: string
  label: string
  kind: 'secret' | 'text' | 'url' | 'select'
  required: boolean
  placeholder?: string
  /** Used when the player leaves the field empty. */
  default?: string
  /** For 'select'. */
  options?: readonly { value: string; label: string }[]
  /** Offered as suggestions for a free 'text' field (any value is allowed). */
  suggestions?: readonly string[]
  help?: string
}

/** Everything an adapter is built from. Values are already filled with defaults. */
export interface AdapterConfig {
  values: Readonly<Record<string, string>>
  apiKey: string
  /** The network, already routed through the player's relay when one is set. */
  fetch: typeof fetch
}

export interface ProviderDef {
  id: string
  /** Shown in the settings, e.g. "Cloudflare Workers AI". */
  name: string
  capabilities: readonly Capability[]
  /** Settings per capability (a provider can use different models for text and pictures). */
  fields: Partial<Record<Capability, readonly FieldDef[]>>
  /**
   * The provider does not accept calls straight from a web page (no CORS), so
   * requests must go through the player's own relay (docs/RELAY_SETUP.md).
   */
  needsRelay: boolean
  /** Where the key goes and how it is billed, for the privacy note. */
  keyNote: string
  /** Loaded on demand so that unused adapters (and SDKs) stay out of the main bundle. */
  text?: () => Promise<(config: AdapterConfig) => TextProvider>
  image?: () => Promise<(config: AdapterConfig) => ImageProvider>
  speech?: () => Promise<(config: AdapterConfig) => SpeechProvider>
}
