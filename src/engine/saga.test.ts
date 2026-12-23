import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import { combatSkills } from './combat'
import { ageInYears, applyAction, createRun, InvalidActionError, replay } from './engine'
import { loadGameState } from './migrate'
import { asVersion9 } from './oldSaves'
import { currentScene, SCENE_YEARS, sceneSeasons } from './saga'
import { SAVE_SCHEMA_VERSION, type GameState } from './state'
import type { Action } from './actions'
import { minutesPerSeason } from './time'

const born = (seed = 'saga', world = TEST_WORLD_UNFATED) => createRun({ runId: 'r', seed, world })

/** Plays chapters (and the fights and fated choices they lead to) with a simple policy. */
function playLife(
  seed: string,
  world = TEST_WORLD,
  pick = (n: number, ids: string[]) => ids[n % ids.length]!,
) {
  let s = born(seed, world)
  const actions: Action[] = []
  let chapters = 0
  let fights = 0
  for (let n = 0; s.life.alive && n < 400; n++) {
    let action: Action
    if (s.combat) {
      const target = s.combat.enemies.find((e) => e.hp > 0)!.uid
      action =
        s.character.pools.hp < 10
          ? { type: 'combat/flee' }
          : { type: 'combat/attack', skillId: combatSkills(s)[0]?.id ?? null, target }
    } else {
      const pending = s.destiny.threads.find((t) => t.choice === 'pending')
      if (pending) {
        const def = s.world.threads.find((d) => d.id === pending.defId)!
        action = { type: 'fate/choose', threadId: def.id, optionId: def.choice!.options[0]!.id }
      } else {
        const ids = currentScene(s)!.options.map((o) => o.id)
        action = { type: 'saga/choose', optionId: pick(n, ids) }
        chapters++
      }
    }
    const before = !!s.combat
    s = applyAction(s, action).state
    if (!before && s.combat) fights++
    actions.push(action)
  }
  return { state: s, actions, chapters, fights }
}

describe('the life as manga chapters', () => {
  it('opens each chapter on three or four choices with distinct ids', () => {
    const scene = currentScene(born())!
    expect(scene.episode).toBe(1)
    expect(scene.options.length).toBeGreaterThanOrEqual(3)
    expect(scene.options.length).toBeLessThanOrEqual(4)
    expect(new Set(scene.options.map((o) => o.id)).size).toBe(scene.options.length)
    for (const o of scene.options) {
      expect(o.label.length).toBeGreaterThan(0)
      expect(o.detail.length).toBeGreaterThan(0)
    }
  })

  it('never sends a child on a hunt', () => {
    const scene = currentScene(born())!
    expect(scene.options.some((o) => o.kind === 'hunt')).toBe(false)
  })

  it('jumps years ahead in one choice and sums up the gains', () => {
    const s = born()
    const r = applyAction(s, { type: 'saga/choose', optionId: 'body' })
    const seasons = sceneSeasons(s)
    expect(SCENE_YEARS.Childhood).toBe(3)
    expect(r.state.clock - s.clock).toBeGreaterThanOrEqual(
      seasons * minutesPerSeason(s.world.calendar) - 1,
    )
    expect(r.state.saga.episode).toBe(1)
    expect(r.entries[0]).toMatchObject({ kind: 'episode' })
    expect(r.entries[0]!.text).toMatch(/^Chapter 1: /)
    expect(r.entries.some((e) => e.text.startsWith('[LEVEL UP]'))).toBe(true)
    expect(r.state.character.stats.Body.trained).toBeGreaterThan(0)
  })

  it('refuses a choice that is not in the scene, or while fighting', () => {
    const s = born()
    expect(() => applyAction(s, { type: 'saga/choose', optionId: 'hunt:nowhere' })).toThrow(
      InvalidActionError,
    )
    const fighting = applyAction(s, { type: 'debug/fight', enemyId: s.world.enemies[0]!.id }).state
    expect(currentScene(fighting)).toBeNull()
    expect(() => applyAction(fighting, { type: 'saga/choose', optionId: 'body' })).toThrow(
      InvalidActionError,
    )
  })

  it('waits for an answer while Fate asks for one', () => {
    let s: GameState = born('fate-wait', TEST_WORLD)
    for (let i = 0; i < 40 && !s.destiny.threads.some((t) => t.choice === 'pending'); i++) {
      if (s.combat) break
      s = applyAction(s, { type: 'saga/choose', optionId: 'body' }).state
    }
    if (s.destiny.threads.some((t) => t.choice === 'pending')) expect(currentScene(s)).toBeNull()
  })

  it('ends a hunt in a fight, and raises the stakes after a win', () => {
    let s = born('hunt')
    while (s.life.chapter === 'Childhood') {
      s = applyAction(s, { type: 'saga/choose', optionId: 'body' }).state
    }
    const hunt = currentScene(s)!.options.find((o) => o.kind === 'hunt')
    expect(hunt).toBeDefined()
    const r = applyAction(s, { type: 'saga/choose', optionId: hunt!.id })
    expect(
      r.state.combat !== null || r.entries.some((e) => e.text.includes('nothing answers')),
    ).toBe(true)
    // After beating a stronger foe, the next hunt looks for danger to match.
    const proven = structuredClone(r.state)
    proven.combat = null
    proven.deeds.maxTierDefeated = 4
    const next = currentScene(proven)!.options.find((o) => o.kind === 'hunt')
    if (next) expect(next.detail).not.toContain('danger 1 ')
  })

  it('teaches a few knowledge levels a chapter, not a whole field', () => {
    let s = born('study')
    while (s.life.chapter === 'Childhood') {
      s = applyAction(s, { type: 'saga/choose', optionId: 'body' }).state
    }
    const study = currentScene(s)!.options.find((o) => o.kind === 'study')
    if (!study) return
    const r = applyAction(s, { type: 'saga/choose', optionId: study.id })
    expect(r.state.knowledge[study.fieldId!]!.level).toBeLessThanOrEqual(6)
    expect(r.state.knowledge[study.fieldId!]!.level).toBeGreaterThan(0)
  })

  it('is replayable from the seed and the choices', () => {
    const life = playLife('replay')
    const again = replay({ runId: 'r', seed: 'replay', world: TEST_WORLD }, life.actions)
    expect(again).toEqual(life.state)
  })

  it('tells a whole life in a few dozen chapters, like a manga, not hundreds of clicks', () => {
    for (const seed of ['life-1', 'life-2', 'life-3']) {
      const life = playLife(seed)
      expect(life.state.life.alive).toBe(false)
      expect(life.chapters).toBeGreaterThanOrEqual(15)
      expect(life.chapters).toBeLessThanOrEqual(90)
      expect(life.fights).toBeGreaterThan(0)
      expect(ageInYears(life.state)).toBeGreaterThan(0)
    }
  })
})

describe('saves from before the chapters', () => {
  it('version 9 loads with the life so far as its prologue', () => {
    const s = applyAction(born(), { type: 'skip', seasons: 4 }).state
    const { state, migratedFrom } = loadGameState(asVersion9(s))
    expect(migratedFrom).toBe(9)
    expect(state.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(state.saga).toEqual({ episode: 0 })
    expect(currentScene(state)!.episode).toBe(1)
    expect(applyAction(state, { type: 'saga/choose', optionId: 'body' }).state.saga.episode).toBe(1)
  })
})
