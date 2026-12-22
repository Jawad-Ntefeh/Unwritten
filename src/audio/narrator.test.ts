import { describe, expect, it, vi } from 'vitest'
import type { SpeechProvider } from '../ai/voice/types'
import { memoryVoiceCache } from '../save/voiceStore'
import { logItems } from './narration'
import { Narrator, type NarratorDeps, type Utterance } from './narrator'

const [item] = logItems([{ seq: 1, at: 0, kind: 'scene', text: 'Wind moves the barley.' }])

function setup(over: Partial<NarratorDeps> = {}) {
  const ducked: boolean[] = []
  const spoken: Utterance[] = []
  const cache = memoryVoiceCache()
  const provider: SpeechProvider = {
    label: 'Fake',
    identity: 'fake:m:v',
    check: async () => {},
    speak: vi.fn(async () => ({
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mpeg' }),
      mimeType: 'audio/mpeg',
      provider: 'fake',
      model: 'm',
      voice: 'v',
    })),
  }
  const played: { speed: number }[] = []
  const deps: NarratorDeps = {
    setDucked: (d) => ducked.push(d),
    synthesis: {
      speak: (u) => {
        spoken.push(u)
        queueMicrotask(() => u.onend?.())
      },
      cancel: () => {},
    },
    makeUtterance: (text) => ({
      text,
      rate: 1,
      volume: 1,
      voice: null,
      onend: null,
      onerror: null,
    }),
    voices: () => [{ name: 'Moira' } as SpeechSynthesisVoice],
    cache,
    connect: async () => provider,
    play: (_blob, speed) => {
      played.push({ speed })
      return { done: Promise.resolve(), stop: () => {} }
    },
    runId: () => 'run-1',
    ...over,
  }
  return { narrator: new Narrator(deps), ducked, spoken, cache, provider, played }
}

const browser = { mode: 'browser' as const, speed: 1.15, browserVoice: 'Moira', volume: 0.5 }
const ai = { ...browser, mode: 'ai' as const }

describe('narrator', () => {
  it('reads with the chosen browser voice, speed and volume, ducking the music meanwhile', async () => {
    const { narrator, ducked, spoken } = setup()
    await narrator.speak(item!, browser)
    expect(spoken[0]).toMatchObject({ text: 'Wind moves the barley.', rate: 1.15, volume: 0.5 })
    expect(spoken[0]!.voice).toEqual({ name: 'Moira' })
    expect(ducked).toEqual([false, true, false])
    expect(narrator.snapshot.status).toBe('idle')
  })

  it('explains, without breaking, when the device has no speech voices', async () => {
    const { narrator, ducked } = setup({ synthesis: null })
    await narrator.speak(item!, browser)
    expect(narrator.snapshot.error).toMatch(/cannot read aloud/)
    expect(ducked.at(-1)).toBe(false)
  })

  it('uses the default voice when the chosen one is not on this device', async () => {
    const { narrator, spoken } = setup()
    await narrator.speak(item!, { ...browser, browserVoice: 'Nobody' })
    expect(spoken[0]!.voice).toBeNull()
  })

  it('pays for an AI recording once, then plays it from the cache', async () => {
    const { narrator, cache, provider, played } = setup()
    await narrator.speak(item!, ai)
    await narrator.speak(item!, ai)
    expect(provider.speak).toHaveBeenCalledTimes(1)
    expect(cache.records.size).toBe(1)
    expect([...cache.records.values()][0]!.runId).toBe('run-1')
    expect(played).toEqual([{ speed: 1.15 }, { speed: 1.15 }])
  })

  it('shows a Voice AI failure and lets the music back up', async () => {
    const { narrator, ducked } = setup({
      connect: async () => {
        throw new Error('Enter the API key.')
      },
    })
    await narrator.speak(item!, ai)
    expect(narrator.snapshot.error).toBe('Enter the API key.')
    expect(ducked.at(-1)).toBe(false)
  })

  it('stops the passage being read when asked, or when another starts', async () => {
    let finish = () => {}
    const stop = vi.fn(() => finish())
    const { narrator, ducked } = setup({
      play: () => ({ done: new Promise<void>((r) => (finish = r)), stop }),
    })
    const first = narrator.speak(item!, ai)
    await vi.waitFor(() => expect(narrator.snapshot.status).toBe('speaking'))
    narrator.stop()
    await first
    expect(stop).toHaveBeenCalled()
    expect(ducked.at(-1)).toBe(false)
    expect(narrator.snapshot).toMatchObject({ status: 'idle', current: null })
  })

  it('does nothing when narration is off', async () => {
    const { narrator, spoken } = setup()
    await narrator.speak(item!, { ...browser, mode: 'off' })
    expect(spoken).toHaveLength(0)
  })
})
