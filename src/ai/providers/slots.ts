import { z } from 'zod'
import { providerById, PROVIDERS } from './registry'
import { relayUrlProblem } from './relay'
import { SLOT_CAPABILITY, type Capability, type Slot } from './types'

/**
 * The settings of one AI slot (Story AI or Art AI). Each slot picks its own
 * provider. Keys are typed in by the player, kept per provider (a key typed
 * for one provider is never sent to another), held in memory only unless
 * the player asks to remember them, and sent only to that provider or the
 * player's own relay.
 *
 * Storage keys carry the 'unwritten' prefix: every GitHub Pages project on
 * the same github.io account shares one origin, and so one localStorage.
 */

export interface SlotSettings {
  /** 'none' or a registry id. */
  provider: string
  /** The key for the chosen provider. */
  apiKey: string
  /** Keys typed this session for the other providers. */
  keys: Readonly<Record<string, string>>
  /** Keep keys in localStorage. Off: keys are forgotten when the tab closes. */
  rememberKey: boolean
  /** Non-secret settings, per provider and field: values[provider][field]. */
  values: Readonly<Record<string, Readonly<Record<string, string>>>>
  /** Optional relay in front of the provider (docs/RELAY_SETUP.md). */
  relayUrl: string
}

export const DEFAULT_SLOT: SlotSettings = {
  provider: 'none',
  apiKey: '',
  keys: {},
  rememberKey: false,
  values: {},
  relayUrl: '',
}

export const SETTINGS_VERSION = 2

/** The step-by-step relay guide, readable from the live site. */
export const RELAY_GUIDE = 'https://github.com/Jawad-Ntefeh/Unwritten/blob/main/docs/RELAY_SETUP.md'

export const SLOT_STORAGE: Readonly<Record<Slot, { settings: string; key: string }>> = {
  story: { settings: 'unwritten.ai.settings', key: 'unwritten.ai.key' },
  art: { settings: 'unwritten.art.settings', key: 'unwritten.art.key' },
  voice: { settings: 'unwritten.voice.settings', key: 'unwritten.voice.key' },
}

/** Where a remembered key lives: one entry per slot and provider. */
export const keyStorageName = (slot: Slot, provider: string) =>
  `${SLOT_STORAGE[slot].key}.${provider}`

/** Old (version 1) provider ids. */
const LEGACY_PROVIDER: Readonly<Record<string, string>> = {
  none: 'none',
  anthropic: 'anthropic',
  openai: 'openai',
  google: 'gemini',
}

const StoredSchema = z.object({
  version: z.literal(SETTINGS_VERSION),
  provider: z.string(),
  rememberKey: z.boolean(),
  values: z.record(z.string(), z.record(z.string(), z.string())),
  relayUrl: z.string(),
})

const LegacySchema = z.object({
  provider: z.string().optional(),
  model: z.string().optional(),
})

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface LoadedSlot {
  slot: SlotSettings
  /** The rest of the stored object (tone, style...), unchecked. */
  extra: Record<string, unknown>
  /** True when version-1 settings were found and converted (and saved). */
  migrated: boolean
}

function readKeys(storage: KeyValueStorage, slot: Slot): Record<string, string> {
  const keys: Record<string, string> = {}
  for (const p of PROVIDERS) {
    const k = storage.getItem(keyStorageName(slot, p.id))
    if (k) keys[p.id] = k
  }
  return keys
}

function split(provider: string, keys: Record<string, string>) {
  const { [provider]: apiKey = '', ...others } = keys
  return { apiKey, keys: others }
}

/** Reads a slot's settings, converting settings saved before the provider registry. */
export function loadSlot(storage: KeyValueStorage | null, slot: Slot): LoadedSlot {
  const empty = { slot: { ...DEFAULT_SLOT }, extra: {}, migrated: false }
  if (!storage) return empty
  const names = SLOT_STORAGE[slot]
  let raw: unknown
  try {
    const text = storage.getItem(names.settings)
    raw = text ? JSON.parse(text) : null
  } catch {
    raw = null
  }
  const extra = raw && typeof raw === 'object' ? { ...(raw as Record<string, unknown>) } : {}
  const current = StoredSchema.safeParse(raw)
  if (current.success) {
    const s = current.data
    const provider = s.provider === 'none' || providerById(s.provider) ? s.provider : 'none'
    const keys = readKeys(storage, slot)
    return {
      slot: {
        ...DEFAULT_SLOT,
        ...split(provider, keys),
        provider,
        rememberKey: s.rememberKey,
        values: s.values,
        relayUrl: s.relayUrl,
      },
      extra,
      migrated: false,
    }
  }
  // Version 1: { provider, model, tone|style } and one key for the slot.
  const legacy = LegacySchema.safeParse(raw ?? {})
  const legacyKey = storage.getItem(names.key) ?? ''
  if (!legacy.success || (raw === null && !legacyKey)) return { ...empty, extra }
  const provider = LEGACY_PROVIDER[legacy.data.provider ?? 'none'] ?? 'none'
  const values: Record<string, Record<string, string>> = {}
  const model = legacy.data.model?.trim()
  if (provider !== 'none' && model) values[provider] = { model }
  const keys = readKeys(storage, slot)
  if (legacyKey && provider !== 'none') keys[provider] = legacyKey
  const settings: SlotSettings = {
    ...DEFAULT_SLOT,
    ...split(provider, keys),
    provider,
    rememberKey: legacyKey !== '',
    values,
  }
  delete extra.model
  saveSlot(storage, slot, settings, extra)
  return { slot: settings, extra, migrated: true }
}

/** Saves a slot; keys are written only when the player asked to remember them. */
export function saveSlot(
  storage: KeyValueStorage | null,
  slot: Slot,
  settings: SlotSettings,
  extra: Record<string, unknown>,
): void {
  if (!storage) return
  const names = SLOT_STORAGE[slot]
  const stored = {
    ...extra,
    version: SETTINGS_VERSION,
    provider: settings.provider,
    rememberKey: settings.rememberKey,
    values: settings.values,
    relayUrl: settings.relayUrl,
  }
  storage.setItem(names.settings, JSON.stringify(stored))
  storage.removeItem(names.key)
  for (const p of PROVIDERS) {
    const key = p.id === settings.provider ? settings.apiKey : settings.keys[p.id]
    if (settings.rememberKey && key) storage.setItem(keyStorageName(slot, p.id), key)
    else storage.removeItem(keyStorageName(slot, p.id))
  }
}

/**
 * Applies a change. Switching provider puts the current key aside and brings
 * back the key typed for the new provider, so a key only goes where it belongs.
 */
export function changeSlot<S extends SlotSettings>(settings: S, patch: Partial<S>): S {
  if (patch.provider === undefined || patch.provider === settings.provider) {
    return { ...settings, ...patch }
  }
  const keys: Record<string, string> = { ...settings.keys }
  if (settings.apiKey) keys[settings.provider] = settings.apiKey
  const apiKey = keys[patch.provider] ?? ''
  delete keys[patch.provider]
  return { ...settings, ...patch, keys: patch.keys ?? keys, apiKey: patch.apiKey ?? apiKey }
}

/** A patch that sets one field of the chosen provider. */
export function fieldPatch(
  settings: SlotSettings,
  field: string,
  value: string,
): Partial<SlotSettings> {
  const own = settings.values[settings.provider] ?? {}
  return { values: { ...settings.values, [settings.provider]: { ...own, [field]: value } } }
}

/** The chosen provider's settings for this capability, with defaults filled in. */
export function resolvedValues(
  settings: SlotSettings,
  capability: Capability,
): Record<string, string> {
  const def = providerById(settings.provider)
  const own = settings.values[settings.provider] ?? {}
  const out: Record<string, string> = {}
  for (const f of def?.fields[capability] ?? []) {
    if (f.kind === 'secret') continue
    out[f.id] = (own[f.id] ?? '').trim() || f.default || ''
  }
  return out
}

/** Why the slot cannot be used yet, or null when it is ready. */
export function slotProblem(settings: SlotSettings, slot: Slot): string | null {
  if (settings.provider === 'none') return 'Choose a provider.'
  const def = providerById(settings.provider)
  const capability = SLOT_CAPABILITY[slot]
  if (!def || !def.capabilities.includes(capability)) return 'Choose a provider.'
  const values = resolvedValues(settings, capability)
  for (const f of def.fields[capability] ?? []) {
    if (!f.required) continue
    const filled = f.kind === 'secret' ? settings.apiKey.trim() : values[f.id]
    if (!filled)
      return `Enter the ${f.label.replace(/\b([A-Z])([a-z]+)\b/g, (w) => w.toLowerCase())}.`
  }
  const relay = relayUrlProblem(settings.relayUrl)
  if (relay) return relay
  if (def.needsRelay && !settings.relayUrl.trim()) {
    return `${def.name} does not accept calls from web pages: set up your own free relay (${RELAY_GUIDE}) and enter its URL.`
  }
  return null
}

export const slotReady = (settings: SlotSettings, slot: Slot) =>
  slotProblem(settings, slot) === null
