import { describe, expect, it } from 'vitest'
import {
  ART_KEY_KEY,
  ART_SETTINGS_KEY,
  artEnabled,
  artModel,
  DEFAULT_ART_SETTINGS,
  loadArtSettings,
  saveArtSettings,
} from './settings'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

describe('art settings', () => {
  it('keeps the key only when asked, under unwritten-prefixed names', () => {
    const storage = memoryStorage()
    saveArtSettings(storage, { ...DEFAULT_ART_SETTINGS, provider: 'openai', apiKey: 'sk-1' })
    expect(storage.map.has(ART_KEY_KEY)).toBe(false)
    expect(storage.map.get(ART_SETTINGS_KEY)).not.toContain('sk-1')
    saveArtSettings(storage, {
      ...DEFAULT_ART_SETTINGS,
      provider: 'openai',
      apiKey: 'sk-1',
      rememberKey: true,
    })
    expect(loadArtSettings(storage)).toMatchObject({
      provider: 'openai',
      apiKey: 'sk-1',
      rememberKey: true,
    })
    for (const k of storage.map.keys()) expect(k.startsWith('unwritten.')).toBe(true)
  })

  it('is off without a key and falls back to the provider default model', () => {
    expect(artEnabled({ ...DEFAULT_ART_SETTINGS, provider: 'google' })).toBe(false)
    expect(artModel({ ...DEFAULT_ART_SETTINGS, provider: 'google' })).toBe('gemini-2.5-flash-image')
    expect(artModel({ ...DEFAULT_ART_SETTINGS, provider: 'openai', model: ' my-model ' })).toBe(
      'my-model',
    )
  })

  it('survives broken storage', () => {
    const storage = memoryStorage()
    storage.map.set(ART_SETTINGS_KEY, '{not json')
    expect(loadArtSettings(storage)).toEqual(DEFAULT_ART_SETTINGS)
  })
})
