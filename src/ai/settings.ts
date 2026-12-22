import { z } from 'zod'
import {
  changeSlot,
  DEFAULT_SLOT,
  loadSlot,
  saveSlot,
  slotReady,
  type KeyValueStorage,
  type SlotSettings,
} from './providers'
import { STORY_TONES, type StoryTone } from './types'

export { CLAUDE_MODELS, DEFAULT_CLAUDE_MODEL } from './models'

/**
 * Story AI settings: one AI slot (see providers/slots.ts) plus the story tone.
 * Settings saved before the provider registry are converted on load.
 */

export interface AiSettings extends SlotSettings {
  tone: StoryTone
}

export const DEFAULT_AI_SETTINGS: AiSettings = { ...DEFAULT_SLOT, tone: 'Standard' }

export const SETTINGS_KEY = 'unwritten.ai.settings'
/** The one key of version-1 settings; now one entry per provider (see keyStorageName). */
export const API_KEY_KEY = 'unwritten.ai.key'

const ToneSchema = z.enum(STORY_TONES)

export function loadAiSettings(storage: KeyValueStorage | null): AiSettings {
  const { slot, extra } = loadSlot(storage, 'story')
  const tone = ToneSchema.safeParse(extra.tone)
  return { ...slot, tone: tone.success ? tone.data : 'Standard' }
}

export function saveAiSettings(storage: KeyValueStorage | null, settings: AiSettings): void {
  const { tone, ...slot } = settings
  saveSlot(storage, 'story', slot, { tone })
}

export const changeAiSettings = (settings: AiSettings, patch: Partial<AiSettings>) =>
  changeSlot(settings, patch)

/** Whether the Story AI can be called with these settings. */
export function aiEnabled(settings: AiSettings): boolean {
  return slotReady(settings, 'story')
}
