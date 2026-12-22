import { describe, expect, it } from 'vitest'
import { keyStorageName } from './providers'
import { memoryStorage } from './providers/test/helpers'
import {
  aiEnabled,
  API_KEY_KEY,
  changeAiSettings,
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  saveAiSettings,
  SETTINGS_KEY,
} from './settings'

describe('Story AI settings', () => {
  it('default to no AI', () => {
    const s = loadAiSettings(memoryStorage())
    expect(s).toEqual(DEFAULT_AI_SETTINGS)
    expect(aiEnabled(s)).toBe(false)
  })

  it('never store the key unless asked to remember it', () => {
    const storage = memoryStorage()
    const settings = { ...DEFAULT_AI_SETTINGS, provider: 'anthropic', apiKey: 'sk-secret' }
    saveAiSettings(storage, settings)
    expect([...storage.map.values()].join()).not.toContain('sk-secret')
    expect(loadAiSettings(storage)).toMatchObject({ provider: 'anthropic', apiKey: '' })

    saveAiSettings(storage, { ...settings, rememberKey: true })
    expect(storage.map.get(keyStorageName('story', 'anthropic'))).toBe('sk-secret')
    expect(storage.map.get(SETTINGS_KEY)).not.toContain('sk-secret')
    expect(loadAiSettings(storage)).toMatchObject({ apiKey: 'sk-secret', rememberKey: true })

    saveAiSettings(storage, { ...settings, rememberKey: false })
    expect([...storage.map.values()].join()).not.toContain('sk-secret')
  })

  it('keep the tone', () => {
    const storage = memoryStorage()
    saveAiSettings(storage, { ...DEFAULT_AI_SETTINGS, tone: 'Grim' })
    expect(loadAiSettings(storage).tone).toBe('Grim')
  })

  it('prefix every storage key (github.io origins are shared)', () => {
    const storage = memoryStorage()
    saveAiSettings(storage, {
      ...DEFAULT_AI_SETTINGS,
      provider: 'openai',
      apiKey: 'k1',
      keys: { anthropic: 'k2' },
      rememberKey: true,
    })
    for (const k of storage.map.keys()) expect(k.startsWith('unwritten.')).toBe(true)
    expect(API_KEY_KEY.startsWith('unwritten')).toBe(true)
  })

  it('survive corrupt storage', () => {
    const storage = memoryStorage()
    storage.setItem(SETTINGS_KEY, '{not json')
    expect(loadAiSettings(storage)).toEqual(DEFAULT_AI_SETTINGS)
    expect(loadAiSettings(null)).toEqual(DEFAULT_AI_SETTINGS)
  })

  it('need a provider and a key', () => {
    expect(aiEnabled({ ...DEFAULT_AI_SETTINGS, provider: 'anthropic', apiKey: '  ' })).toBe(false)
    expect(aiEnabled({ ...DEFAULT_AI_SETTINGS, provider: 'anthropic', apiKey: 'k' })).toBe(true)
    expect(aiEnabled({ ...DEFAULT_AI_SETTINGS, provider: 'none', apiKey: 'k' })).toBe(false)
  })

  it('keep each key with its provider when switching', () => {
    let s = changeAiSettings(DEFAULT_AI_SETTINGS, { provider: 'anthropic', apiKey: 'ant-key' })
    s = changeAiSettings(s, { provider: 'openai' })
    expect(s.apiKey).toBe('')
    s = changeAiSettings(s, { apiKey: 'oai-key' })
    s = changeAiSettings(s, { provider: 'anthropic' })
    expect(s.apiKey).toBe('ant-key')
    expect(s.keys).toEqual({ openai: 'oai-key' })
  })
})

describe('Story AI settings from before the provider registry', () => {
  it('are converted: provider, model, tone and the remembered key', () => {
    const storage = memoryStorage()
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ provider: 'anthropic', model: 'claude-sonnet-5-6', tone: 'Grim' }),
    )
    storage.setItem(API_KEY_KEY, 'sk-ant-old')
    const s = loadAiSettings(storage)
    expect(s).toMatchObject({
      provider: 'anthropic',
      apiKey: 'sk-ant-old',
      rememberKey: true,
      tone: 'Grim',
      values: { anthropic: { model: 'claude-sonnet-5-6' } },
    })
    expect(aiEnabled(s)).toBe(true)
    // Saved in the new form straight away; the old key entry is gone.
    expect(storage.map.has(API_KEY_KEY)).toBe(false)
    expect(storage.map.get(keyStorageName('story', 'anthropic'))).toBe('sk-ant-old')
    expect(JSON.parse(storage.map.get(SETTINGS_KEY)!)).toMatchObject({ version: 2 })
    expect(loadAiSettings(storage)).toEqual(s)
  })

  it('are converted when the key was not remembered', () => {
    const storage = memoryStorage()
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ provider: 'anthropic', model: 'claude-haiku-5-5', tone: 'Standard' }),
    )
    expect(loadAiSettings(storage)).toMatchObject({
      provider: 'anthropic',
      apiKey: '',
      rememberKey: false,
      values: { anthropic: { model: 'claude-haiku-5-5' } },
    })
  })

  it('with no provider stay off', () => {
    const storage = memoryStorage()
    storage.setItem(SETTINGS_KEY, JSON.stringify({ provider: 'none', model: 'x', tone: 'Grim' }))
    expect(loadAiSettings(storage)).toMatchObject({ provider: 'none', tone: 'Grim' })
  })
})
