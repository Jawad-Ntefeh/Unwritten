import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import {
  applyAction,
  createRun,
  hashValue,
  type Action,
  type GameState,
  type WorldRules,
} from '../engine'
import { memoryNarrativeStore } from '../save/narrativeStore'
import { templatedEnding } from './fallback'
import {
  ensureSummary,
  ids,
  isKeyBatch,
  listPassages,
  loadBible,
  loadEnding,
  MAX_BATCH,
  RAW_TAIL,
  SUMMARY_TRIGGER,
  syncStory,
  type StoryDeps,
} from './narrator'
import { endingPrompt, passagePrompt, storySystem } from './prompts'
import { clip } from './schemas'
import { scriptedProvider } from './testing'
import { AiError } from './types'

function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}

function setup(world: WorldRules = TEST_WORLD_UNFATED, seed = 'story') {
  const store = memoryNarrativeStore()
  const provider = scriptedProvider()
  const deps: StoryDeps = { store, provider, tone: 'Standard', now: () => 1 }
  const state = createRun({ runId: 'run-1', seed, world })
  return { store, provider, deps, state }
}

/** Adds an enemy that always acts first and always kills, then fights it. */
function killed(state: GameState): GameState {
  const s = structuredClone(state)
  s.world.enemies.push({
    ...s.world.enemies[0]!,
    id: 'reaper',
    name: 'Reaper',
    attack: 500,
    agility: 99,
  })
  let next = act(s, { type: 'debug/fight', enemyId: 'reaper' })
  while (next.life.alive) next = act(next, { type: 'combat/defend' })
  return next
}

const kinds = (deps: ReturnType<typeof setup>['provider']) =>
  deps.calls.map((c) => Object.keys((c.schema as unknown as { shape: object }).shape)[0])

describe('the narrator', () => {
  it('writes the World Bible once and tells the birth', async () => {
    const { deps, provider, store, state } = setup()
    await syncStory(state, deps)
    expect(kinds(provider)).toEqual(['premise', 'passage'])
    const bible = await loadBible(store, state)
    expect(bible?.premise).toBe('A world of ash.')
    const passages = await listPassages(store, state.runId)
    expect(passages).toHaveLength(1)
    expect(passages[0]!.toSeq).toBe(state.log.at(-1)!.seq)

    // Nothing new: no request at all.
    await syncStory(state, deps)
    expect(provider.calls).toHaveLength(2)
  })

  it('never changes the game state', async () => {
    const { deps, state } = setup()
    const before = hashValue(state)
    await syncStory(state, deps)
    expect(hashValue(state)).toBe(before)
  })

  it('keeps engine names and falls back to engine descriptions the AI left out', async () => {
    const world = TEST_WORLD_UNFATED
    const [r0, r1] = world.regions
    const provider = scriptedProvider((keys) =>
      keys.includes('premise')
        ? {
            premise: 'P',
            history: '',
            voice: '',
            regions: [
              { id: r0!.id, description: 'Fresh words.' },
              { id: 'made-up', description: 'Ignored.' },
            ],
            factions: [],
          }
        : { passage: 'x' },
    )
    const { store, state } = setup()
    await syncStory(state, { store, provider, tone: 'Standard' })
    const bible = (await loadBible(store, state))!
    expect(bible.regions[r0!.id]).toBe('Fresh words.')
    expect(bible.regions[r1!.id]).toBe(r1!.description)
    expect(bible.regions['made-up']).toBeUndefined()
    expect(Object.keys(bible.factions).sort()).toEqual(world.factions.map((f) => f.id).sort())
  })

  it('tells only batches with a turning point', async () => {
    const { deps, provider, state } = setup()
    await syncStory(state, deps)
    const calls = provider.calls.length
    const quiet = act(state, { type: 'scene', minutes: 10 })
    expect(isKeyBatch(quiet, quiet.log.slice(state.log.length))).toBe(false)
    await syncStory(quiet, deps)
    expect(provider.calls).toHaveLength(calls)
    // A season skip crosses into a new chapter eventually; a fated event is a turning point.
    const fated = act(
      quiet,
      { type: 'debug/scheduleFated', inDays: 1, title: 'A stranger' },
      {
        type: 'daily',
        hours: 48,
      },
    )
    await syncStory(fated, deps)
    expect(provider.calls).toHaveLength(calls + 1)
    const passage = provider.calls.at(-1)!.prompt
    expect(passage).toContain('A stranger')
    // The quiet scene, not yet told, is part of the new passage.
    expect(passage.split('What just happened')[1]).toContain('scene')
  })

  it('tells a fight once it is over', async () => {
    const { deps, state } = setup()
    const s = structuredClone(state)
    s.world.enemies.push({
      ...s.world.enemies[0]!,
      id: 'dummy',
      name: 'Dummy',
      hp: 1,
      attack: 0,
      agility: 0,
    })
    const inFight = act(s, { type: 'debug/fight', enemyId: 'dummy' })
    expect(isKeyBatch(inFight, inFight.log.slice(s.log.length))).toBe(false)
    let after = inFight
    for (let i = 0; i < 20 && after.combat; i++) {
      const target = after.combat.enemies.find((e) => e.hp > 0)!.uid
      after = act(after, { type: 'combat/attack', skillId: null, target })
    }
    expect(after.combat).toBeNull()
    expect(isKeyBatch(after, after.log.slice(s.log.length))).toBe(true)
    await syncStory(after, deps)
  })

  it('sends at most MAX_BATCH new entries and a short context', async () => {
    const { deps, provider, state } = setup()
    await syncStory(state, deps)
    let s = state
    for (let i = 0; i < MAX_BATCH + 10; i++) s = act(s, { type: 'scene', minutes: 10 })
    s = act(
      s,
      { type: 'debug/scheduleFated', inDays: 1, title: 'Bell' },
      { type: 'daily', hours: 48 },
    )
    await syncStory(s, deps)
    const told = provider.calls.at(-1)!.prompt.split('What just happened (tell this):\n')[1]!
    const lines = told.split('\n\nNow:')[0]!.split('\n')
    expect(lines.length).toBeLessThanOrEqual(MAX_BATCH)
  })

  it('folds older entries into a rolling summary and keeps the newest raw', async () => {
    const { deps, provider, store, state } = setup()
    let s = state
    for (let i = 0; i < SUMMARY_TRIGGER + RAW_TAIL + 5; i++)
      s = act(s, { type: 'scene', minutes: 10 })
    await syncStory(s, deps)
    expect(kinds(provider)).toContain('summary')
    const rec = await store.get(ids.summary(s.runId))
    expect(rec?.kind).toBe('summary')
    if (rec?.kind === 'summary') {
      expect(rec.uptoSeq).toBe(s.log[s.log.length - RAW_TAIL - 1]!.seq)
    }
    // Not enough new entries for another summary.
    const n = provider.calls.length
    const bible = (await loadBible(store, s))!
    await ensureSummary(act(s, { type: 'scene', minutes: 10 }), bible, deps)
    expect(provider.calls).toHaveLength(n)
  })

  it('forges the ending once the life is over', async () => {
    const { deps, provider, store, state } = setup()
    await syncStory(state, deps)
    const dead = killed(state)
    expect(dead.life.alive).toBe(false)
    await syncStory(dead, deps)
    expect(kinds(provider)).toContain('title')
    const ending = await loadEnding(store, dead.runId)
    expect(ending).toEqual({ title: 'A Life', ending: 'You lived and died.', epitaph: 'Here.' })
    const n = provider.calls.length
    await syncStory(dead, deps)
    expect(provider.calls).toHaveLength(n)
  })

  it('keeps what was written when a request fails, and resumes', async () => {
    const { deps, provider, store, state } = setup()
    provider.failNext(new AiError('network', 'offline'))
    await expect(syncStory(state, deps)).rejects.toThrow('offline')
    expect(await loadBible(store, state)).toBeNull()
    await syncStory(state, deps)
    expect(await loadBible(store, state)).not.toBeNull()
    expect(await listPassages(store, state.runId)).toHaveLength(1)
  })

  it('cleans and clips model text', () => {
    expect(clip('  **Bold** words\u0007 here  ', 100)).toBe('Bold words here')
    const long = 'One sentence here. '.repeat(20)
    const cut = clip(long, 60)
    expect(cut.length).toBeLessThanOrEqual(60)
    expect(cut.endsWith('.')).toBe(true)
  })
})

describe('prompts', () => {
  it('never send hidden numbers or mechanics', () => {
    let s = createRun({ runId: 'r', seed: 'hidden', world: TEST_WORLD })
    s = act(s, { type: 'debug/defiance', amount: 47 })
    expect(s.destiny.stage).toBe('Correction')
    const dead = killed(s)
    const prompt = endingPrompt(dead, 'A short life.', dead.log.slice(-RAW_TAIL))
    expect(prompt).not.toMatch(/defiance|Correction|Fracture|\b47\b/)
    const passage = passagePrompt(dead, null, [], dead.log.slice(-5))
    expect(passage).not.toMatch(/defiance|\b47\b/)
  })

  it('describe the fate pattern in plain words', () => {
    const s = createRun({ runId: 'r', seed: 'pattern', world: TEST_WORLD })
    s.destiny.pattern = { refusal: 2, flight: 1 }
    const prompt = endingPrompt(s, null, [])
    expect(prompt).toContain('refused what fate offered')
    expect(prompt).toContain('fled from fights')
    expect(prompt).not.toContain('refusal')
  })

  it('carry the tone and the World Bible in the system prompt', () => {
    const grim = storySystem(
      TEST_WORLD,
      { premise: 'Ash.', history: '', voice: 'Terse.', regions: {}, factions: {} },
      'Grim',
    )
    expect(grim).toContain('grim')
    expect(grim).toContain('Premise: Ash.')
    expect(grim).toContain('Voice: Terse.')
    expect(storySystem(TEST_WORLD, null, 'Standard')).not.toContain('World Bible')
  })
})

describe('templated fallback', () => {
  it('gives every ended life a title, an ending and an epitaph', () => {
    const dead = killed(createRun({ runId: 'r', seed: 'fallback', world: TEST_WORLD }))
    for (const tone of ['Standard', 'Grim'] as const) {
      const e = templatedEnding(dead, tone)
      expect(e.title).not.toBe('')
      expect(e.ending).toMatch(/This soul/)
      expect(e.epitaph).not.toBe('')
    }
  })
})
