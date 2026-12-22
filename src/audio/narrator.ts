import type { SpeechProvider, VoiceCache } from '../ai/voice/types'
import { voiceCacheId } from '../ai/voice/types'
import type { NarrationMode } from './mixer'
import type { NarrationItem } from './narration'

/**
 * Reads story passages aloud (docs/ART_BIBLE.md, Audio, Narration), with the
 * browser's own voices or the Voice AI. It only takes NarrationItems, which
 * hold story text and nothing else. One passage at a time: a new one stops
 * the last. Music and ambience duck while it speaks.
 */

/** The parts of the Web Speech API narration uses. */
export interface SpeechEngine {
  speak(u: Utterance): void
  cancel(): void
}

export interface Utterance {
  text: string
  rate: number
  volume: number
  voice: SpeechSynthesisVoice | null
  onend: (() => void) | null
  onerror: ((e: { error?: string }) => void) | null
}

export interface Playback {
  done: Promise<void>
  stop(): void
}

export interface NarratorDeps {
  /** Ducks music and ambience while a passage is read. */
  setDucked(ducked: boolean): void
  /** The browser's speech synthesis; null on devices without it. */
  synthesis: SpeechEngine | null
  makeUtterance(text: string): Utterance
  /** The device's voices (may be empty while the browser loads them). */
  voices(): SpeechSynthesisVoice[]
  cache: VoiceCache
  /** The Voice AI, built from the Voice AI slot's settings. */
  connect(): Promise<SpeechProvider>
  /** Plays a recording on the Voice bus. */
  play(blob: Blob, speed: number): Playback
  /** The life the recordings belong to. */
  runId(): string | null
}

export interface SpeakOptions {
  mode: NarrationMode
  speed: number
  /** Browser voice by name; '' = the device's default. */
  browserVoice: string
  /** Master x Voice volume (browser voices do not pass through the Voice bus). */
  volume: number
}

export type NarratorStatus = 'idle' | 'loading' | 'speaking'

export interface NarratorState {
  status: NarratorStatus
  /** The item being read. */
  current: string | null
  error: string | null
}

export class Narrator {
  private state: NarratorState = { status: 'idle', current: null, error: null }
  private token = 0
  private stopCurrent: (() => void) | null = null
  private abort: AbortController | null = null
  private listeners = new Set<(s: NarratorState) => void>()
  private readonly deps: NarratorDeps

  constructor(deps: NarratorDeps) {
    this.deps = deps
  }

  get snapshot(): NarratorState {
    return this.state
  }

  subscribe(fn: (s: NarratorState) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(patch: Partial<NarratorState>) {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn(this.state)
  }

  /** Stops whatever is being read. */
  stop(): void {
    this.token++
    this.abort?.abort()
    this.abort = null
    this.stopCurrent?.()
    this.stopCurrent = null
    this.deps.setDucked(false)
    if (this.state.status !== 'idle') this.set({ status: 'idle', current: null })
  }

  /** Reads one passage; resolves when it has been read (or stopped, or failed). */
  async speak(item: NarrationItem, options: SpeakOptions): Promise<void> {
    this.stop()
    if (options.mode === 'off') return
    const token = this.token
    const live = () => token === this.token
    this.set({ status: 'loading', current: item.id, error: null })
    try {
      if (options.mode === 'browser') await this.browser(item, options, live)
      else await this.ai(item, options, live)
    } catch (err) {
      if (live() && (err as Error).name !== 'AbortError') {
        this.set({ error: (err as Error).message || 'The passage could not be read.' })
      }
    } finally {
      if (live()) {
        this.stopCurrent = null
        this.deps.setDucked(false)
        this.set({ status: 'idle', current: null })
      }
    }
  }

  private browser(item: NarrationItem, o: SpeakOptions, live: () => boolean): Promise<void> {
    const synth = this.deps.synthesis
    if (!synth) {
      return Promise.reject(
        new Error('This browser cannot read aloud. Try the AI voice, or another browser.'),
      )
    }
    const u = this.deps.makeUtterance(item.text)
    u.rate = o.speed
    u.volume = o.volume
    u.voice = this.deps.voices().find((v) => v.name === o.browserVoice) ?? null
    return new Promise((resolve, reject) => {
      u.onend = () => resolve()
      u.onerror = (e) =>
        e.error === 'interrupted' || e.error === 'canceled' || !live()
          ? resolve()
          : reject(new Error('The browser voice could not read this passage.'))
      this.stopCurrent = () => {
        synth.cancel()
        resolve()
      }
      this.deps.setDucked(true)
      this.set({ status: 'speaking' })
      synth.speak(u)
    })
  }

  private async ai(item: NarrationItem, o: SpeakOptions, live: () => boolean): Promise<void> {
    const provider = await this.deps.connect()
    if (!live()) return
    const id = voiceCacheId(provider.identity, item.text)
    let blob = (await this.deps.cache.get(id))?.blob
    if (!blob) {
      this.abort = new AbortController()
      const audio = await provider.speak({ text: item.text, signal: this.abort.signal })
      blob = audio.blob
      const runId = this.deps.runId()
      // Paid for once: kept for the rest of this life.
      if (runId) {
        await this.deps.cache.put({
          id,
          runId,
          blob: audio.blob,
          mimeType: audio.mimeType,
          createdAt: Date.now(),
        })
      }
    }
    if (!live()) return
    const playback = this.deps.play(blob, o.speed)
    this.stopCurrent = () => playback.stop()
    this.deps.setDucked(true)
    this.set({ status: 'speaking' })
    await playback.done
  }
}
