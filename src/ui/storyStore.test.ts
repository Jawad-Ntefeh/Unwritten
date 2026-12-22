import { describe, expect, it } from 'vitest'
import { scriptedProvider } from '../ai/testing'
import { AiError, DEFAULT_AI_SETTINGS } from '../ai'
import { TEST_WORLD_UNFATED } from '../content/testWorld'
import { createRun } from '../engine'
import { memoryNarrativeStore } from '../save/narrativeStore'
import { createStoryStore } from './storyStore'

function setup() {
  const store = memoryNarrativeStore()
  const provider = scriptedProvider()
  let loads = 0
  const story = createStoryStore({
    store,
    storage: null,
    loadProvider: async () => {
      loads += 1
      return provider
    },
  })
  return { store, provider, story, loads: () => loads }
}

const run = (runId = 'run-a') => createRun({ runId, seed: 'store', world: TEST_WORLD_UNFATED })

describe('story store', () => {
  it('makes no request while the Story AI is off', async () => {
    const { story, provider, loads } = setup()
    await story.getState().sync(run())
    expect(story.getState().status).toBe('off')
    expect(provider.calls).toHaveLength(0)
    expect(loads()).toBe(0)
    expect(story.getState().runId).toBe('run-a')
  })

  it('writes the story once a key is set', async () => {
    const { story } = setup()
    story.getState().updateSettings({ provider: 'anthropic', apiKey: 'k' })
    await story.getState().sync(run())
    const s = story.getState()
    expect(s.status).toBe('idle')
    expect(s.bible?.premise).toBe('A world of ash.')
    expect(s.passages).toHaveLength(1)
  })

  it('pauses after a rejected key, until the settings change', async () => {
    const { story, provider } = setup()
    story.getState().updateSettings({ provider: 'anthropic', apiKey: 'bad' })
    provider.failNext(new AiError('auth', 'The API key was rejected.'))
    const state = run()
    await story.getState().sync(state)
    expect(story.getState()).toMatchObject({ status: 'error', paused: true })
    const calls = provider.calls.length
    await story.getState().sync(state)
    expect(provider.calls).toHaveLength(calls)
    story.getState().updateSettings({ apiKey: 'good' })
    await story.getState().sync(state)
    expect(story.getState().status).toBe('idle')
    expect(story.getState().passages).toHaveLength(1)
  })

  it('keeps only the current life’s text', async () => {
    const { story, store } = setup()
    story.getState().updateSettings({ provider: 'anthropic', apiKey: 'k' })
    await story.getState().sync(run('old'))
    expect((await store.list('old')).length).toBeGreaterThan(0)
    await story.getState().sync(run('new'))
    expect(await store.list('old')).toEqual([])
    expect(story.getState().runId).toBe('new')
  })

  it('answers a connection test', async () => {
    const { story } = setup()
    expect(await story.getState().testConnection()).toMatch(/provider/)
    story.getState().updateSettings({ ...DEFAULT_AI_SETTINGS, provider: 'anthropic', apiKey: 'k' })
    expect(await story.getState().testConnection()).toBe('Connected to Scripted.')
  })
})
