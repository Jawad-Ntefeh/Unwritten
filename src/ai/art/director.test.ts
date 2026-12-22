import { toDataUrl } from '../providers/image'
import { describe, expect, it } from 'vitest'
import { TEST_WORLD_UNFATED } from '../../content/testWorld'
import { applyAction, createRun, type GameState } from '../../engine'
import { memoryArtStore } from '../../save/artStore'
import { AiError } from '../types'
import { artId, currentPortrait, dueMoments, listArt, syncArt } from './director'
import { lockFor, portraitMoment, statusLine, worldMoment } from './prompts'
import { characterLock, lockLine } from './lock'
import {
  ART_FORMATS,
  assemblePrompt,
  cropToFormat,
  MASTER_STYLE,
  NEGATIVE_PROMPT,
  nearestSize,
  paletteLine,
} from './style'
import { promptFor } from './director'
import { scriptedImageProvider } from './testing'

function setup(seed = 'art') {
  const state = createRun({ runId: 'run', seed, world: TEST_WORLD_UNFATED })
  const store = memoryArtStore()
  const provider = scriptedImageProvider()
  const deps = {
    store,
    provider,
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
    expect(provider.calls.map((c) => c.format)).toEqual(['wide', 'square'])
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
    const p = portraitMoment(state, null)
    expect(p).toMatch(/aged 0/)
    expect(p).toMatch(/a small child/)
    expect(p).not.toMatch(/defiance|pressure|thread/i)
    const w = worldMoment(state, null)
    expect(w).toContain(state.world.name)
    expect(w).toMatch(/Establishing shot/)
  })

  it('are assembled in the bible order: style, palette, moment, negative', () => {
    const { state } = setup('prompts')
    const moment = { key: 'world', kind: 'world' as const, format: 'wide' as const }
    const plain = promptFor(state, moment, null).prompt.split('\n')
    expect(plain[0]).toBe(MASTER_STYLE)
    expect(plain[1]).toBe(paletteLine(state.world.genre))
    expect(plain[2]).toMatch(/^Establishing shot/)
    expect(plain[3]).toBe(`Avoid: ${NEGATIVE_PROMPT}.`)
    const split = promptFor(state, moment, null, { negativePrompt: true })
    expect(split.prompt).not.toMatch(/Avoid:/)
    expect(split.negativePrompt).toBe(NEGATIVE_PROMPT)
  })

  it('use the genre palette, darker for the Grim tone', () => {
    expect(paletteLine('low fantasy')).toMatch(/golden hour/)
    expect(paletteLine('cyberpunk')).toMatch(/neon magenta/)
    expect(paletteLine('low fantasy', 'Grim')).toMatch(/15% lower saturation/)
    expect(assemblePrompt('x', 'Standard', 'm', false).prompt).toMatch(/white rim light/)
  })

  it('never name an existing series or artist', () => {
    const { state } = setup('prompts')
    const all = [
      MASTER_STYLE,
      promptFor(state, { key: 'world', kind: 'world', format: 'wide' }, null).prompt,
      promptFor(state, { key: 'p', kind: 'portrait', format: 'square' }, null).prompt,
      promptFor(state, { key: 's', kind: 'severance', format: 'tall' }, null).prompt,
    ].join(' ')
    expect(all).not.toMatch(/in the style of|solo leveling|studio|ghibli/i)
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
    expect(worldMoment(state, bible)).toContain('drowned bells')
  })
})

describe('character lock', () => {
  it('is fixed by the run: same run, same look, in every picture of the player', () => {
    const { state } = setup('lock')
    expect(characterLock(state)).toEqual(characterLock(state))
    const line = lockLine(characterLock(state))
    expect(portraitMoment(state, null)).toContain(line)
    const older = skipYears(skipYears(skipYears(state, 10), 10), 10)
    expect(portraitMoment(older, null)).toContain(line)
    const other = createRun({ runId: 'other', seed: 'lock', world: TEST_WORLD_UNFATED })
    const looks = new Set(
      Array.from({ length: 12 }, (_, i) =>
        JSON.stringify(characterLock({ ...other, runId: `r${i}` })),
      ),
    )
    expect(looks.size).toBeGreaterThan(1)
  })

  it('comes from the World Bible when it holds one', () => {
    const { state } = setup('lock')
    const character = { ...characterLock(state), hair: 'bright green hair' }
    const bible = { premise: '', history: '', voice: '', regions: {}, factions: {}, character }
    expect(lockFor(state, bible).hair).toBe('bright green hair')
    expect(portraitMoment(state, bible)).toContain('bright green hair')
  })

  it('gets injuries and status appended, never removed', () => {
    const { state } = setup('lock')
    const hurt = {
      ...state,
      character: {
        ...state.character,
        awakened: true,
        injuries: [{ id: 'deep-scar', at: 0, healsAt: null }],
      },
    }
    expect(statusLine(hurt)).toMatch(/Injuries: deep scar/)
    expect(statusLine(hurt)).toMatch(/awakened/)
    expect(portraitMoment(hurt, null)).toContain(lockLine(characterLock(hurt)))
  })

  it('adds an age line for each chapter', () => {
    const { state } = setup('lock')
    expect(portraitMoment(state, null)).toMatch(/a small child/)
    const prime = skipYears(skipYears(skipYears(state, 10), 10), 10)
    expect(portraitMoment(prime, null)).toMatch(/full strength/)
  })
})

describe('picture formats', () => {
  it('pick the nearest supported size by shape', () => {
    const sizes = [
      { width: 1024, height: 1024 },
      { width: 1536, height: 1024 },
      { width: 1024, height: 1536 },
    ]
    expect(nearestSize('wide', sizes)).toEqual({ width: 1536, height: 1024 })
    expect(nearestSize('tall', sizes)).toEqual({ width: 1024, height: 1536 })
    expect(nearestSize('icon', sizes)).toEqual({ width: 1024, height: 1024 })
  })

  it('crop to the exact ratio, centred, never stretched', () => {
    // 1536x1024 (3:2) to the wide format (1344x768): full width, trimmed top and bottom.
    expect(cropToFormat(1536, 1024, 'wide')).toEqual({ x: 0, y: 73, width: 1536, height: 878 })
    // 1024x1536 to 1:1: full width, centred square.
    expect(cropToFormat(1024, 1536, 'square')).toEqual({ x: 0, y: 256, width: 1024, height: 1024 })
    // Already the right shape: untouched.
    const t = ART_FORMATS.tall
    expect(cropToFormat(t.width, t.height, 'tall')).toEqual({ x: 0, y: 0, ...t })
  })
})

describe('Severance picture', () => {
  it('is due once the player is Unwritten, as a tall scene panel', () => {
    const { state } = setup('sev')
    expect(dueMoments(state).some((m) => m.kind === 'severance')).toBe(false)
    const unwritten = { ...state, destiny: { ...state.destiny, unwritten: true } }
    const sev = dueMoments(unwritten).find((m) => m.kind === 'severance')
    expect(sev).toEqual({ key: 'severance', kind: 'severance', format: 'tall' })
  })

  it('sends the latest portrait to models that take a reference', async () => {
    const { state, provider, deps } = setup('ref')
    Object.assign(provider, { referenceImages: true })
    await syncArt(state, deps)
    expect(provider.calls[0]!.reference).toBeUndefined()
    const older = skipYears(skipYears(skipYears(state, 10), 10), 10)
    await syncArt(older, deps)
    expect(provider.calls.at(-1)!.reference?.mimeType).toBe('image/png')
  })
})
