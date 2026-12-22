import { z } from 'zod'
import {
  changeSlot,
  DEFAULT_SLOT,
  loadSlot,
  saveSlot,
  slotReady,
  type KeyValueStorage,
  type SlotSettings,
} from '../providers'
import { ART_STYLES, type ArtStyle } from './types'

/**
 * Art AI settings: one AI slot (see providers/slots.ts) plus the art style.
 * Optional: without it the game shows empty frames.
 */

export interface ArtSettings extends SlotSettings {
  style: ArtStyle
}

export const DEFAULT_ART_SETTINGS: ArtSettings = { ...DEFAULT_SLOT, style: 'Manhwa' }

export const ART_SETTINGS_KEY = 'unwritten.art.settings'
export const ART_KEY_KEY = 'unwritten.art.key'

const StyleSchema = z.enum(ART_STYLES)

export function loadArtSettings(storage: KeyValueStorage | null): ArtSettings {
  const { slot, extra } = loadSlot(storage, 'art')
  const style = StyleSchema.safeParse(extra.style)
  return { ...slot, style: style.success ? style.data : 'Manhwa' }
}

export function saveArtSettings(storage: KeyValueStorage | null, settings: ArtSettings): void {
  const { style, ...slot } = settings
  saveSlot(storage, 'art', slot, { style })
}

export const changeArtSettings = (settings: ArtSettings, patch: Partial<ArtSettings>) =>
  changeSlot(settings, patch)

export function artEnabled(settings: ArtSettings): boolean {
  return slotReady(settings, 'art')
}
