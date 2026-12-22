import { describe, expect, it } from 'vitest'
import {
  aiEnabled,
  API_KEY_KEY,
  DEFAULT_AI_SETTINGS,
  loadAiSettings,
  saveAiSettings,
  SETTINGS_KEY,
} from './settings'

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}

describe('Story AI settings', () => {
  it('default to no AI', () => {
    const s = loadAiSettings(memoryStorage())
    expect(s).toEqual(DEFAULT_AI_SETTINGS)
    expect(aiEnabled(s)).toBe(false)
  })

  it('never store the key unless asked to remember it', () => {
    const storage = memoryStorage()
    const settings = { ...DEFAULT_AI_SETTINGS, provider: 'anthropic' as const, apiKey: 'sk-secret' }
    saveAiSettings(storage, settings)
    expect([...storage.data.values()].join()).not.toContain('sk-secret')
    expect(loadAiSettings(storage)).toMatchObject({ provider: 'anthropic', apiKey: '' })

    saveAiSettings(storage, { ...settings, rememberKey: true })
    expect(storage.data.get(API_KEY_KEY)).toBe('sk-secret')
    expect(storage.data.get(SETTINGS_KEY)).not.toContain('sk-secret')
    expect(loadAiSettings(storage)).toMatchObject({ apiKey: 'sk-secret', rememberKey: true })

    saveAiSettings(storage, { ...settings, rememberKey: false })
    expect(storage.data.has(API_KEY_KEY)).toBe(false)
  })

  it('prefix every storage key (github.io origins are shared)', () => {
    expect(SETTINGS_KEY.startsWith('unwritten')).toBe(true)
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
})
