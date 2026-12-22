import { describe, expect, it } from 'vitest'
import { keyStorageName, resolvedValues } from '../providers'
import { memoryStorage } from '../providers/test/helpers'
import {
  ART_KEY_KEY,
  ART_SETTINGS_KEY,
  artEnabled,
  DEFAULT_ART_SETTINGS,
  loadArtSettings,
  saveArtSettings,
} from './settings'

describe('art settings', () => {
  it('keeps the key only when asked, under unwritten-prefixed names', () => {
    const storage = memoryStorage()
    saveArtSettings(storage, { ...DEFAULT_ART_SETTINGS, provider: 'openai', apiKey: 'sk-1' })
    expect([...storage.map.values()].join()).not.toContain('sk-1')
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
    expect(artEnabled({ ...DEFAULT_ART_SETTINGS, provider: 'gemini' })).toBe(false)
    expect(resolvedValues({ ...DEFAULT_ART_SETTINGS, provider: 'gemini' }, 'image').model).toBe(
      'gemini-2.5-flash-image',
    )
    const custom = {
      ...DEFAULT_ART_SETTINGS,
      provider: 'openai',
      values: { openai: { model: ' my-model ' } },
    }
    expect(resolvedValues(custom, 'image').model).toBe('my-model')
  })

  it('needs a relay for Cloudflare, and the account ID', () => {
    const cf = {
      ...DEFAULT_ART_SETTINGS,
      provider: 'cloudflare',
      apiKey: 'token',
      values: { cloudflare: { accountId: 'abc' } },
    }
    expect(artEnabled(cf)).toBe(false)
    expect(artEnabled({ ...cf, relayUrl: 'https://relay.example.workers.dev' })).toBe(true)
    expect(artEnabled({ ...cf, relayUrl: 'https://relay.example.workers.dev', values: {} })).toBe(
      false,
    )
    expect(artEnabled({ ...cf, relayUrl: 'http://not-secure.example' })).toBe(false)
  })

  it('keep a version 2 save that still holds the old style, and stop writing it', () => {
    const storage = memoryStorage()
    storage.setItem(
      ART_SETTINGS_KEY,
      JSON.stringify({
        version: 2,
        provider: 'openai',
        rememberKey: false,
        values: {},
        style: 'Ink',
      }),
    )
    const s = loadArtSettings(storage)
    expect(s.provider).toBe('openai')
    saveArtSettings(storage, s)
    expect(JSON.parse(storage.map.get(ART_SETTINGS_KEY)!)).not.toHaveProperty('style')
  })

  it('survives broken storage', () => {
    const storage = memoryStorage()
    storage.map.set(ART_SETTINGS_KEY, '{not json')
    expect(loadArtSettings(storage)).toEqual(DEFAULT_ART_SETTINGS)
  })

  it('converts settings from before the provider registry (google becomes gemini)', () => {
    const storage = memoryStorage()
    storage.setItem(
      ART_SETTINGS_KEY,
      JSON.stringify({ provider: 'google', model: '', style: 'Ink' }),
    )
    storage.setItem(ART_KEY_KEY, 'AIza-old-key')
    const s = loadArtSettings(storage)
    expect(s).toMatchObject({ provider: 'gemini', apiKey: 'AIza-old-key' })
    // The old art style choice is read and dropped: every picture uses the bible's style.
    expect(s).not.toHaveProperty('style')
    expect(s.values).toEqual({})
    expect(artEnabled(s)).toBe(true)
    expect(storage.map.has(ART_KEY_KEY)).toBe(false)
    expect(storage.map.get(keyStorageName('art', 'gemini'))).toBe('AIza-old-key')

    const openai = memoryStorage()
    openai.setItem(
      ART_SETTINGS_KEY,
      JSON.stringify({ provider: 'openai', model: 'gpt-image-1', style: 'Painterly' }),
    )
    expect(loadArtSettings(openai)).toMatchObject({
      provider: 'openai',
      values: { openai: { model: 'gpt-image-1' } },
      apiKey: '',
    })
  })
})
