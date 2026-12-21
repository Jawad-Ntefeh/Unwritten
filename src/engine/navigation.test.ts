import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from '../content/testWorld'
import type { Action } from './actions'
import { applyAction, createRun, InvalidActionError } from './engine'
import { exitsFrom } from './navigation'
import type { GameState } from './state'

const newRun = (seed = 'nav') => createRun({ runId: 'r', seed, world: TEST_WORLD })
function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}
const toYouth = (s: GameState) =>
  act(s, { type: 'skip', seasons: 40 }, { type: 'skip', seasons: 20 })
const exitNames = (s: GameState) =>
  exitsFrom(s, s.location.current)
    .map((e) => e.to.id)
    .sort()

describe('navigation', () => {
  it('starts at the birthplace knowing its neighbours', () => {
    const s = newRun()
    expect(s.location.current).toBe('ashmere')
    expect(s.location.visited).toEqual(['ashmere'])
    expect([...s.location.known].sort()).toEqual([
      'ashmere',
      'kingsford',
      'millbrook',
      'whisperwood',
    ])
  })

  it('travel takes the route hours and updates discovery', () => {
    const s = newRun()
    const r = applyAction(s, { type: 'travel', to: 'kingsford' })
    expect(r.state.clock - s.clock).toBe(8 * 60)
    expect(r.state.location.current).toBe('kingsford')
    expect(r.state.location.visited).toContain('kingsford')
    expect(r.state.location.known).toContain('greyhollow')
    expect(r.entries.at(-1)!.text).toContain('You arrive at Kingsford after 8 hours')
  })

  it('cannot travel where no visible route leads', () => {
    const s = newRun()
    expect(() => applyAction(s, { type: 'travel', to: 'greyhollow' })).toThrow(InvalidActionError)
    expect(() => applyAction(s, { type: 'travel', to: 'nowhere' })).toThrow(InvalidActionError)
  })

  it('children cannot leave their home region', () => {
    const s = act(newRun(), { type: 'travel', to: 'kingsford' })
    expect(() => applyAction(s, { type: 'travel', to: 'greyhollow' })).toThrow(/too young/)
    const youth = toYouth(s)
    expect(act(youth, { type: 'travel', to: 'greyhollow' }).location.current).toBe('greyhollow')
  })

  it('a hidden route is invisible and unusable until its condition is met', () => {
    let s = toYouth(newRun())
    s = act(
      s,
      { type: 'travel', to: 'kingsford' },
      { type: 'travel', to: 'greyhollow' },
      { type: 'travel', to: 'old-delve' },
    )
    s.character.worldStats.aether!.base = 0
    expect(exitNames(s)).toEqual(['greyhollow'])
    expect(s.location.known).not.toContain('ember-shrine')
    expect(() => applyAction(s, { type: 'travel', to: 'ember-shrine' })).toThrow(InvalidActionError)

    s.character.worldStats.aether!.base = 6
    const r = applyAction(s, { type: 'scene', minutes: 1 })
    expect(
      r.entries.some((e) => e.kind === 'discovery' && e.text.includes('the Ember Shrine')),
    ).toBe(true)
    expect(exitNames(r.state)).toEqual(['ember-shrine', 'greyhollow'])
    expect(r.state.location.known).toContain('ember-shrine')
    const again = applyAction(r.state, { type: 'scene', minutes: 1 })
    expect(again.entries.some((e) => e.kind === 'discovery')).toBe(false)
    expect(act(r.state, { type: 'travel', to: 'ember-shrine' }).location.current).toBe(
      'ember-shrine',
    )
  })

  it('reputation can open a hidden shortcut', () => {
    let s = act(newRun(), { type: 'travel', to: 'whisperwood' })
    expect(exitNames(s)).toEqual(['ashmere', 'kingsford'])
    s = act(s, { type: 'debug/reputation', factionId: 'wardens', delta: 30 })
    expect(s.log.at(-1)!.kind).toBe('discovery')
    expect(exitNames(s)).toContain('greyhollow')
  })

  it('road events only happen on dangerous routes and are deterministic', () => {
    let safe = 0
    for (let i = 0; i < 30; i++) {
      const r = applyAction(newRun(`road-${i}`), { type: 'travel', to: 'millbrook' })
      safe += r.entries.filter((e) => e.kind === 'travel').length
    }
    expect(safe).toBe(30) // danger 0: only the arrival line
    const a = applyAction(newRun('road'), { type: 'travel', to: 'whisperwood' })
    const b = applyAction(newRun('road'), { type: 'travel', to: 'whisperwood' })
    expect(a.entries).toEqual(b.entries)
  })
})
