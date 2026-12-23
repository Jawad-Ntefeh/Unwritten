import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { changeSlot, loadSlot, saveSlot, slotProblem, type SlotSettings } from '../ai/providers'
import type { VoiceCache } from '../ai/voice/types'
import {
  AudioManager,
  loadAudioSettings,
  Narrator,
  saveAudioSettings,
  type AudioSettings,
  type Bus,
  type Loader,
  type NarrationItem,
  type NarratorState,
  type Playback,
  type SpeechEngine,
  type Utterance,
} from '../audio'
import { dexieVoiceCache, getAppDb, memoryVoiceCache } from '../save'
import { getGameStore } from './gameStore'

/**
 * Audio settings, the AudioManager and the narrator, for the UI
 * (docs/ART_BIBLE.md, Audio). Settings persist in this browser; the Voice
 * AI slot follows the same key rules as the Story and Art slots.
 */

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export interface BrowserVoice {
  name: string
  lang: string
}

export interface AudioStoreState {
  settings: AudioSettings
  /** The Voice AI slot. */
  voice: SlotSettings
  narrator: NarratorState
  /** The device's speech voices; empty when it has none (or has not loaded them yet). */
  browserVoices: BrowserVoice[]
  /** False when the browser has no speech synthesis at all. */
  canSpeak: boolean
  setVolume(bus: Bus, value: number): void
  toggleMute(): void
  updateNarration(patch: Partial<AudioSettings['narration']>): void
  updateVoice(patch: Partial<SlotSettings>): void
  testVoice(): Promise<string>
  /** Reads a story passage (nothing happens when narration is off). */
  speak(item: NarrationItem): void
  stopReading(): void
}

/** The browser's AudioContext; null without Web Audio. */
function browserContext(): AudioContext | null {
  const w = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }
  const Ctx = w.AudioContext ?? w.webkitAudioContext
  if (!Ctx) return null
  // iPhones mute web audio while the silent switch is on, unless the page asks
  // for 'playback' like a music or video player (Safari 16.4 and later).
  const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } }
  if (nav?.audioSession) nav.audioSession.type = 'playback'
  return new Ctx()
}

/** Fetches music under the site's base URL. A missing file (404) means "use the fallback". */
const fileLoader = (ctx: AudioContext): Loader => {
  const cache = new Map<string, Promise<AudioBuffer | null>>()
  return (path) => {
    let p = cache.get(path)
    if (!p) {
      p = (async () => {
        try {
          const res = await fetch(`${import.meta.env.BASE_URL}${path}`)
          const type = res.headers.get('content-type') ?? ''
          if (!res.ok || type.startsWith('text/')) return null
          return await ctx.decodeAudioData(await res.arrayBuffer())
        } catch {
          return null
        }
      })()
      cache.set(path, p)
    }
    return p
  }
}

let manager: AudioManager | null = null

/** The one AudioManager. */
export function getAudio(): AudioManager {
  manager ??= new AudioManager({ createContext: browserContext, loader: fileLoader })
  return manager
}

/** Plays a recording on the Voice bus, at the narration speed, without changing its pitch. */
function playRecording(blob: Blob, speed: number): Playback {
  const url = URL.createObjectURL(blob)
  const el = new Audio(url)
  el.playbackRate = speed
  el.preservesPitch = true
  const audio = getAudio()
  const ctx = audio.context
  const dest = audio.voiceInput
  if (ctx && dest) ctx.createMediaElementSource(el).connect(dest)
  let finish: () => void = () => {}
  const done = new Promise<void>((resolve, reject) => {
    finish = resolve
    el.onended = () => resolve()
    el.onerror = () => reject(new Error('The recording could not be played.'))
    el.play().catch(reject)
  }).finally(() => URL.revokeObjectURL(url))
  return {
    done,
    stop: () => {
      el.pause()
      finish()
    },
  }
}

function voiceCache(): VoiceCache {
  try {
    if (typeof indexedDB !== 'undefined') return dexieVoiceCache(getAppDb())
  } catch {
    // Fall through: recordings last for this visit only.
  }
  return memoryVoiceCache()
}

const synthesis = (): SpeechSynthesis | null =>
  typeof globalThis.speechSynthesis !== 'undefined' ? globalThis.speechSynthesis : null

/** The browser's speech synthesis, behind the narrator's small interface. */
function speechEngine(): SpeechEngine | null {
  const s = synthesis()
  if (!s) return null
  return {
    speak: (u) => s.speak(u as unknown as SpeechSynthesisUtterance),
    cancel: () => s.cancel(),
  }
}

function readVoices(): BrowserVoice[] {
  return (synthesis()?.getVoices() ?? []).map((v) => ({ name: v.name, lang: v.lang }))
}

export function createAudioStore() {
  const loaded = loadSlot(storage(), 'voice')
  const store = createStore<AudioStoreState>()((set, get) => {
    const save = (settings: AudioSettings) => {
      saveAudioSettings(storage(), settings)
      getAudio().setSettings(settings)
      set({ settings })
    }
    return {
      settings: loadAudioSettings(storage()),
      voice: loaded.slot,
      narrator: { status: 'idle', current: null, error: null },
      browserVoices: readVoices(),
      canSpeak: synthesis() !== null,
      setVolume(bus, value) {
        const s = get().settings
        save({ ...s, volumes: { ...s.volumes, [bus]: Math.min(1, Math.max(0, value)) } })
      },
      toggleMute() {
        const s = get().settings
        save({ ...s, muted: !s.muted })
        if (!s.muted) narrator.stop()
      },
      updateNarration(patch) {
        const s = get().settings
        if (patch.mode === 'off') narrator.stop()
        save({ ...s, narration: { ...s.narration, ...patch } })
      },
      updateVoice(patch) {
        const voice = changeSlot(get().voice, patch)
        saveSlot(storage(), 'voice', voice, {})
        set({ voice })
      },
      async testVoice() {
        const problem = slotProblem(get().voice, 'voice')
        if (problem) throw new Error(problem)
        const { connectSpeech } = await import('../ai/providers/connect')
        const provider = await connectSpeech(get().voice)
        await provider.check()
        return `Connected to ${provider.label}.`
      },
      speak(item) {
        const { settings } = get()
        const { mode, speed, browserVoice } = settings.narration
        if (mode === 'off') return
        getAudio().unlock()
        const volume = settings.muted ? 0 : settings.volumes.master * settings.volumes.voice
        void narrator.speak(item, { mode, speed, browserVoice, volume })
      },
      stopReading() {
        narrator.stop()
      },
    }
  })
  const narrator: Narrator = new Narrator({
    setDucked: (d) => getAudio().setDucked(d),
    synthesis: speechEngine(),
    // The browser's utterance has these fields (and more); onerror's event carries .error.
    makeUtterance: (text) => new SpeechSynthesisUtterance(text) as unknown as Utterance,
    voices: () => synthesis()?.getVoices() ?? [],
    cache: voiceCache(),
    connect: async () => {
      const { connectSpeech } = await import('../ai/providers/connect')
      return connectSpeech(store.getState().voice)
    },
    play: playRecording,
    runId: () => getGameStore().getState().state?.runId ?? null,
  })
  narrator.subscribe((n) => store.setState({ narrator: n }))
  // Browsers load their voices late; refresh the list when they arrive.
  synthesis()?.addEventListener?.('voiceschanged', () =>
    store.setState({ browserVoices: readVoices() }),
  )
  getAudio().setSettings(store.getState().settings)
  return store
}

let audioStore: ReturnType<typeof createAudioStore> | null = null

export function getAudioStore() {
  audioStore ??= createAudioStore()
  return audioStore
}

export function useAudio<T>(selector: (s: AudioStoreState) => T): T {
  return useStore(getAudioStore(), selector)
}
