import {
  changeSlot,
  DEFAULT_SLOT,
  loadSlot,
  saveSlot,
  slotReady,
  type KeyValueStorage,
  type SlotSettings,
} from '../providers'

/**
 * Art AI settings: one AI slot (see providers/slots.ts). Optional: without
 * it the game shows empty frames. There is one art style, the bible's
 * (docs/ART_BIBLE.md); the old style choice (Manhwa, Painterly, Ink) saved
 * by earlier versions is read and dropped.
 */

export type ArtSettings = SlotSettings

export const DEFAULT_ART_SETTINGS: ArtSettings = { ...DEFAULT_SLOT }

export const ART_SETTINGS_KEY = 'unwritten.art.settings'
export const ART_KEY_KEY = 'unwritten.art.key'

export function loadArtSettings(storage: KeyValueStorage | null): ArtSettings {
  return loadSlot(storage, 'art').slot
}

export function saveArtSettings(storage: KeyValueStorage | null, settings: ArtSettings): void {
  saveSlot(storage, 'art', settings, {})
}

export const changeArtSettings = (settings: ArtSettings, patch: Partial<ArtSettings>) =>
  changeSlot(settings, patch)

export function artEnabled(settings: ArtSettings): boolean {
  return slotReady(settings, 'art')
}
