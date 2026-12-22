import { toDataUrl } from '../ai/providers/image'
import { describe, expect, it } from 'vitest'
import { AiError } from '../ai'
import { DEFAULT_ART_SETTINGS, type ArtSettings } from '../ai/art'
import { scriptedImageProvider } from '../ai/art/testing'
import { TEST_WORLD_UNFATED } from '../content/testWorld'
import { createRun } from '../engine'
import { memoryArtStore } from '../save/artStore'
import { createArtStore } from './artStore'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

function setup(settings: Partial<ArtSettings> = {}) {
  const provider = scriptedImageProvider()
  const store = memoryArtStore()
  const art = createArtStore({
    store,
    storage: memoryStorage(),
    loadProvider: async () => provider,
    shrink: toDataUrl,
    bible: () => null,
  })
  art.getState().updateSettings({ ...DEFAULT_ART_SETTINGS, ...settings })
  const state = createRun({ runId: 'run', seed: 'art-store', world: TEST_WORLD_UNFATED })
  return { art, provider, store, state }
}

describe('art store', () => {
  it('stays off and makes no request without a key', async () => {
    const { art, provider, state } = setup()
    await art.getState().sync(state)
    expect(art.getState().status).toBe('off')
    expect(provider.calls).toHaveLength(0)
  })

  it('paints the key moments and shows them', async () => {
    const { art, state } = setup({ provider: 'openai', apiKey: 'sk' })
    await art.getState().sync(state)
    expect(art.getState().status).toBe('idle')
    expect(art.getState().art.map((a) => a.key)).toEqual(['world', 'portrait-Childhood'])
  })

  it('pauses on a rejected key until the settings change', async () => {
    const { art, provider, state } = setup({ provider: 'openai', apiKey: 'bad' })
    provider.failNext(new AiError('auth', 'The art key was rejected'))
    await art.getState().sync(state)
    expect(art.getState()).toMatchObject({ status: 'error', paused: true })
    await art.getState().sync(state)
    expect(provider.calls).toHaveLength(1)
    art.getState().updateSettings({ apiKey: 'good' })
    await art.getState().sync(state)
    expect(art.getState().art).toHaveLength(2)
  })

  it('forgets the pictures of other lives', async () => {
    const { art, store, state } = setup({ provider: 'gemini', apiKey: 'k' })
    await art.getState().sync(state)
    const next = createRun({ runId: 'next', seed: 'n', world: TEST_WORLD_UNFATED })
    await art.getState().sync(next)
    expect([...store.records.values()].every((r) => r.runId === 'next')).toBe(true)
  })
})
