import { describe, expect, it, vi } from 'vitest'
import { AUDIO_MANIFEST } from '../content/audioManifest'
import { chord, CROSSFADE, MusicPlayer, trackFor } from './music'
import { fakeContext, type FakeNode, type FakeParam } from './testing'

const fantasy = AUDIO_MANIFEST.find((a) => a.genre === 'highFantasy')!
const cyber = AUDIO_MANIFEST.find((a) => a.genre === 'cyberpunk')!
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup(loaded: Record<string, boolean> = {}) {
  const ctx = fakeContext()
  const music = ctx.createGain()
  const ambience = ctx.createGain()
  const load = vi.fn(async (path: string) =>
    loaded[path] ? (ctx.createBuffer(1, 8, 8000) as unknown as AudioBuffer) : null,
  )
  const player = new MusicPlayer(
    ctx,
    music as unknown as AudioNode,
    ambience as unknown as AudioNode,
    load,
  )
  return { ctx, player, load, music, ambience }
}

/** Gain nodes fed into a bus (the tracks), with where each is heading. */
const tracks = (bus: unknown, ctx: ReturnType<typeof fakeContext>) =>
  (ctx.all('gain') as (FakeNode & { gain: FakeParam })[]).filter((g) => g.outputs.includes(bus))

describe('music and ambience', () => {
  it('load only the files of the genre on screen, when they are needed', async () => {
    const { player, load } = setup()
    player.setScene(fantasy, 'explore')
    await flush()
    expect(load.mock.calls.map((c) => c[0])).toEqual([
      'audio/high-fantasy/ambience.mp3',
      'audio/high-fantasy/explore-1.mp3',
    ])
    player.setScene(fantasy, 'combat')
    await flush()
    expect(load).toHaveBeenLastCalledWith('audio/high-fantasy/combat.mp3')
    expect(load.mock.calls.every((c) => String(c[0]).startsWith('audio/high-fantasy/'))).toBe(true)
  })

  it('falls back to the synthesized pad and bed when a genre has no files yet', async () => {
    const { ctx, player, music, ambience } = setup()
    player.setScene(cyber, 'explore')
    await flush()
    expect(tracks(music, ctx)).toHaveLength(1)
    expect(tracks(ambience, ctx)).toHaveLength(1)
    expect(ctx.all('oscillator').length).toBeGreaterThan(4)
  })

  it('plays a real file when there is one', async () => {
    const { ctx, player } = setup({ 'audio/cyberpunk/explore-1.mp3': true })
    player.setScene(cyber, 'explore')
    await flush()
    const loops = ctx.all('buffer') as (FakeNode & { loop: boolean; buffer: { length: number } })[]
    expect(loops.some((b) => b.loop && b.buffer.length === 8)).toBe(true)
  })

  it('crossfades over 2 seconds between track types', async () => {
    const { ctx, player, music } = setup()
    player.setScene(fantasy, 'explore')
    await flush()
    player.setScene(fantasy, 'combat')
    await flush()
    const [first, second] = tracks(music, ctx)
    expect(CROSSFADE).toBe(2)
    expect(first!.gain.events.at(-1)).toMatchObject({ value: 0, time: 2 })
    expect(second!.gain.events.at(-1)).toMatchObject({ value: 1, time: 2 })
  })

  it('takes turns between the two exploration tracks', () => {
    expect(trackFor('explore', 0)).toBe('explore-1')
    expect(trackFor('explore', 1)).toBe('explore-2')
    expect(trackFor('boss', 3)).toBe('boss')
  })

  it('does not restart a mood that is already playing', async () => {
    const { player, load } = setup()
    player.setScene(fantasy, 'explore')
    player.setScene(fantasy, 'explore')
    await flush()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('builds pad chords from the genre scale', () => {
    expect(chord('major', 0)).toEqual([0, 4, 7])
    expect(chord('minor', 0)).toEqual([0, 3, 7])
    expect(chord('major', 3)).toEqual([5, 9, 12])
  })
})
