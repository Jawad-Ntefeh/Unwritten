import { toDataUrl } from '../providers/image'
import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../../content/testWorld'
import { applyAction, createRun, type GameState } from '../../engine'
import { memoryArtStore } from '../../save/artStore'
import { AiError } from '../types'
import { artId, currentPortrait, dueMoments, listArt, syncArt } from './director'
import { portraitPrompt, worldArtPrompt } from './prompts'
import { scriptedImageProvider } from './testing'

function setup(seed = 'art') {
  const state = createRun({ runId: 'run', seed, world: TEST_WORLD_UNFATED })
  const store = memoryArtStore()
  const provider = scriptedImageProvider()
  const deps = {
    store,
    provider,
    style: 'Manhwa' as const,
    bible: null,
    shrink: toDataUrl,
  }
  return { state, store, provider, deps }
}

const skipYears = (s: GameState, years: number) =>
  applyAction(s, { type: 'skip', seasons: years * 4 }).state

describe('art director', () => {
  it('paints the world and the first portrait once, at birth', async () => {
    const { state, store, provider, deps } = setup()
    const made = await syncArt(state, deps)
    expect(made.map((r) => r.key)).toEqual(['world', 'portrait-Childhood'])
    expect(provider.calls.map((c) => c.aspect)).toEqual(['landscape', 'portrait'])
    expect(made[0]!.url.startsWith('data:image/png;base64,')).toBe(true)
    await syncArt(state, deps)
    expect(provider.calls).toHaveLength(2)
    expect(store.records.size).toBe(2)
  })

  it('paints a portrait for the chapter you are in, not the ones skipped past', async () => {
    const { state, provider, deps, store } = setup()
    await syncArt(state, deps)
    const prime = skipYears(skipYears(skipYears(state, 10), 10), 10) // age ~30: Prime
    expect(prime.life.chapter).toBe('Prime')
    const made = await syncArt(prime, deps)
    expect(made.map((r) => r.key)).toEqual(['portrait-Prime'])
    expect(provider.calls).toHaveLength(3)
    const art = await listArt(store, 'run')
    expect(currentPortrait(art)?.key).toBe('portrait-Prime')
  })

  it('paints a final portrait when the life ends, and it stands for the person', async () => {
    const { state, deps, store } = setup()
    await syncArt(state, deps)
    const dead = {
      ...state,
      life: { ...state.life, alive: false, deathTime: state.clock, causeOfDeath: 'x' },
    }
    expect(dueMoments(dead).map((m) => m.key)).toEqual(['world', 'final'])
    await syncArt(dead, deps)
    expect(currentPortrait(await listArt(store, 'run'))?.kind).toBe('final')
  })

  it('keeps nothing when painting fails, and tries again next time', async () => {
    const { state, provider, deps, store } = setup()
    provider.failNext(new AiError('rate-limit', 'slow down'))
    await expect(syncArt(state, deps)).rejects.toThrow('slow down')
    expect(store.records.size).toBe(0)
    await syncArt(state, deps)
    expect(store.records.has(artId('run', 'world'))).toBe(true)
  })

  it('refuses to keep something that is not a picture', async () => {
    const { state, deps, store } = setup()
    const bad = { ...deps, shrink: async () => 'javascript:alert(1)' }
    await expect(syncArt(state, bad)).rejects.toThrow(/could not be kept/)
    expect(store.records.size).toBe(0)
  })

  it('ignores broken or foreign records', async () => {
    const { store } = setup()
    store.records.set('x', { id: 'x', runId: 'run' } as never)
    expect(await listArt(store, 'run')).toEqual([])
  })
})

describe('art prompts', () => {
  it('describe what the player can see, and never hidden fate', () => {
    const { state } = setup('prompts')
    const p = portraitPrompt(state, 'Ink', null)
    expect(p).toMatch(/aged 0/)
    expect(p).toMatch(/ink wash/)
    expect(p).toMatch(/No text/)
    expect(p).not.toMatch(/defiance|pressure|thread/i)
    const w = worldArtPrompt(state, 'Painterly', null)
    expect(w).toContain(state.world.name)
    expect(w).toMatch(/oil painting/)
  })

  it('use the World Bible when there is one', () => {
    const { state } = setup('prompts')
    const bible = {
      premise: 'A land of drowned bells.',
      history: '',
      voice: '',
      regions: {},
      factions: {},
    }
    expect(worldArtPrompt(state, 'Manhwa', bible)).toContain('drowned bells')
  })
})
