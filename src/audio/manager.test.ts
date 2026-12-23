import { describe, expect, it } from 'vitest'
import { AUDIO_MANIFEST } from '../content/audioManifest'
import { AudioManager, SEVERANCE_RETURN, UNWRITTEN_BEAT } from './manager'
import { DEFAULT_AUDIO } from './mixer'
import { fakeContext, type FakeNode, type FakeParam } from './testing'

function setup() {
  const ctx = fakeContext()
  const audio = new AudioManager({ createContext: () => ctx })
  return { ctx, audio }
}

type Gain = FakeNode & { gain: FakeParam }

describe('AudioManager', () => {
  it('plays nothing before the first click or tap', () => {
    const { ctx, audio } = setup()
    audio.setScene(AUDIO_MANIFEST[0]!, 'explore')
    expect(audio.emit({ type: 'notice' })).toBeNull()
    expect(audio.unlocked).toBe(false)
    expect(ctx.nodes).toHaveLength(1) // only the fake's destination
    audio.unlock()
    expect(audio.emit({ type: 'notice' })).toBe('notice')
  })

  it('resumes on a later gesture when the browser started it suspended (phones)', () => {
    const { ctx, audio } = setup()
    ctx.state = 'suspended'
    audio.unlock() // a finger press: the browser keeps the sound suspended
    ctx.state = 'suspended'
    audio.unlock() // the tap's end: now it may play
    expect(ctx.state).toBe('running')
  })

  it('works without Web Audio at all', () => {
    const audio = new AudioManager({ createContext: () => null })
    audio.unlock()
    expect(audio.emit({ type: 'select' })).toBeNull()
  })

  it('sets every bus from the sliders, and mutes through master', () => {
    const { audio } = setup()
    audio.unlock()
    audio.setSettings({
      ...DEFAULT_AUDIO,
      volumes: { master: 0.5, music: 0.3, ambience: 0.2, system: 0.9, voice: 0.7 },
    })
    expect(audio.level('master')).toBe(0.5)
    expect(audio.level('music')).toBe(0.3)
    expect(audio.level('ambience')).toBe(0.2)
    expect(audio.level('system')).toBe(0.9)
    expect(audio.level('voice')).toBe(0.7)
    audio.setSettings({ ...DEFAULT_AUDIO, muted: true })
    expect(audio.level('master')).toBe(0)
  })

  it('ducks music and ambience while narration speaks', () => {
    const { audio } = setup()
    audio.unlock()
    audio.setSettings(DEFAULT_AUDIO)
    audio.setDucked(true)
    expect(audio.level('music')).toBeCloseTo(DEFAULT_AUDIO.volumes.music * 0.4)
    expect(audio.level('ambience')).toBeCloseTo(DEFAULT_AUDIO.volumes.ambience * 0.4)
    expect(audio.level('voice')).toBe(DEFAULT_AUDIO.volumes.voice)
    expect(audio.level('system')).toBe(DEFAULT_AUDIO.volumes.system)
    audio.setDucked(false)
    expect(audio.level('music')).toBe(DEFAULT_AUDIO.volumes.music)
  })

  it('skips the same sound repeated within a few milliseconds', () => {
    const { audio } = setup()
    audio.unlock()
    expect(audio.emit({ type: 'hover' })).toBe('hover')
    expect(audio.emit({ type: 'hover' })).toBeNull()
  })

  it('silences everything for a beat before the Unwritten chime', () => {
    const { ctx, audio } = setup()
    audio.unlock()
    audio.emit({ type: 'rarity', rarity: 'Unwritten' })
    const inputs = (ctx.all('gain') as Gain[]).slice(1, 9).filter((_, i) => i % 2 === 0)
    for (const input of inputs) {
      expect(input.gain.events).toContainEqual(
        expect.objectContaining({ type: 'setValueAtTime', value: 0, time: UNWRITTEN_BEAT }),
      )
    }
    const late = ctx.all('oscillator') as (FakeNode & { started: number })[]
    expect(Math.min(...late.map((o) => o.started))).toBeGreaterThanOrEqual(UNWRITTEN_BEAT)
  })

  it('brings the world back after the Severance silence', () => {
    const { ctx, audio } = setup()
    audio.unlock()
    audio.emit({ type: 'fate', stage: 'Severance' })
    const inputs = (ctx.all('gain') as Gain[]).filter((g) =>
      g.gain.events.some((e) => e.time === SEVERANCE_RETURN && e.value === 0),
    )
    expect(inputs).toHaveLength(4)
    for (const i of inputs) expect(i.gain.events.at(-1)!.value).toBe(1)
  })

  it('cuts all audio at death before the long tone', () => {
    const { ctx, audio } = setup()
    audio.unlock()
    audio.emit({ type: 'death' })
    const cut = (ctx.all('gain') as Gain[]).filter((g) =>
      g.gain.events.some(
        (e) => e.type === 'linearRampToValueAtTime' && e.value === 0 && e.time < 0.05,
      ),
    )
    expect(cut).toHaveLength(4)
    const tone = ctx.all('oscillator') as (FakeNode & { started: number })[]
    expect(Math.min(...tone.map((o) => o.started))).toBeGreaterThan(0.1)
  })

  it('starts the world music on unlock for the scene set before it', async () => {
    const { ctx, audio } = setup()
    audio.setScene(AUDIO_MANIFEST[0]!, 'explore')
    audio.unlock()
    await new Promise((r) => setTimeout(r, 0))
    expect(ctx.nodes.length).toBeGreaterThan(10)
  })
})
