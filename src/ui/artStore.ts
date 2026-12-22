import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import {
  artEnabled,
  changeArtSettings,
  listArt,
  loadArtSettings,
  saveArtSettings,
  syncArt,
  type ArtFormat,
  type ArtMoment,
  type ArtRecord,
  type ArtSettings,
  type ArtStore,
  type ImageProvider,
} from '../ai/art'
import { AiError, type StoryTone, type WorldBible } from '../ai'
import { slotProblem } from '../ai/providers/slots'
import type { NormalizedImage } from '../ai/providers/image'
import type { GameState } from '../engine'
import { dexieArtStore, getAppDb, memoryArtStore } from '../save'
import { shrinkImage } from './art/shrink'
import { getGameStore } from './gameStore'
import { getStoryStore } from './storyStore'

/**
 * The Art AI side of the app. After every action it checks whether a key
 * moment needs a picture and paints it. It never changes the game: without
 * a key, or when painting fails, the UI shows empty frames.
 */

export type ArtStatus = 'off' | 'idle' | 'painting' | 'error'

export interface ArtStoreState {
  settings: ArtSettings
  status: ArtStatus
  painting: ArtMoment | null
  error: string | null
  /** Set after the key is rejected; no request is made until the settings change. */
  paused: boolean
  runId: string | null
  art: ArtRecord[]

  updateSettings(patch: Partial<ArtSettings>): void
  sync(state: GameState | null): Promise<void>
  retry(): Promise<void>
  /** Checks the key and model with a free request. */
  testConnection(): Promise<string>
}

export type ImageProviderLoader = (settings: ArtSettings) => Promise<ImageProvider>

/** Builds the chosen provider's adapter, loaded on first use. */
export const loadImageProvider: ImageProviderLoader = async (settings) => {
  const { connectImage } = await import('../ai/providers/connect')
  return connectImage(settings)
}

export interface ArtStoreDeps {
  store: ArtStore
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  loadProvider: ImageProviderLoader
  shrink: (image: NormalizedImage, format: ArtFormat) => Promise<string>
  /** The World Bible of a run, if the Story AI has written one. */
  bible: (runId: string) => WorldBible | null
  /** The story tone (Grim darkens the pictures). */
  tone?: () => StoryTone
}

export function createArtStore(deps: ArtStoreDeps) {
  let latest: GameState | null = null
  let running: Promise<void> | null = null
  let rerun = false
  let abort: AbortController | null = null
  let purgedFor: string | null = null
  const initial = loadArtSettings(deps.storage)

  return createStore<ArtStoreState>()((set, get) => {
    const refresh = async (state: GameState | null) => {
      if (!state) {
        set({ runId: null, art: [] })
        return
      }
      const art = await listArt(deps.store, state.runId)
      if (latest?.runId !== state.runId) return
      set({ runId: state.runId, art })
    }

    const runOnce = async () => {
      const state = latest
      if (state && purgedFor !== state.runId) {
        purgedFor = state.runId
        await deps.store.deleteOtherRuns(state.runId)
      }
      const { settings, paused } = get()
      if (!state || !artEnabled(settings) || paused) {
        await refresh(state)
        if (!artEnabled(settings)) set({ status: 'off', painting: null })
        return
      }
      abort = new AbortController()
      set({ status: 'painting', error: null })
      try {
        await syncArt(state, {
          store: deps.store,
          provider: await deps.loadProvider(settings),
          bible: deps.bible(state.runId),
          tone: deps.tone?.(),
          shrink: deps.shrink,
          signal: abort.signal,
          onPaint: (moment) => {
            set({ painting: moment })
            void refresh(state)
          },
        })
        set({ status: 'idle', painting: null })
      } catch (err) {
        if (abort.signal.aborted) {
          set({ status: 'idle', painting: null })
        } else {
          const aiErr = err instanceof AiError ? err : null
          set({
            status: 'error',
            painting: null,
            error: (err as Error).message,
            // A rejected key, or a refusal: stop asking until the player acts.
            paused: aiErr?.kind === 'auth' || aiErr?.kind === 'refused',
          })
        }
      } finally {
        abort = null
        await refresh(state)
      }
    }

    const pump = async () => {
      if (running) {
        rerun = true
        return running
      }
      running = (async () => {
        do {
          rerun = false
          await runOnce()
        } while (rerun)
      })()
      try {
        await running
      } finally {
        running = null
      }
    }

    return {
      settings: initial,
      status: artEnabled(initial) ? 'idle' : 'off',
      painting: null,
      error: null,
      paused: false,
      runId: null,
      art: [],

      updateSettings(patch) {
        const settings = changeArtSettings(get().settings, patch)
        saveArtSettings(deps.storage, settings)
        abort?.abort()
        set({ settings, paused: false, error: null, status: artEnabled(settings) ? 'idle' : 'off' })
        // A new key or model does not paint straight away; the next action will.
        void refresh(latest)
      },

      async sync(state) {
        latest = state
        if (state?.runId !== get().runId) abort?.abort()
        await pump()
      },

      async retry() {
        set({ paused: false, error: null })
        await pump()
      },

      async testConnection() {
        const { settings } = get()
        if (!artEnabled(settings)) return `Not ready: ${slotProblem(settings, 'art') ?? ''}`
        try {
          const provider = await deps.loadProvider(settings)
          await provider.checkModel()
          set({ paused: false })
          return `Connected to ${provider.label}.`
        } catch (err) {
          return `Failed: ${(err as Error).message}`
        }
      },
    }
  })
}

export type ArtStoreApi = ReturnType<typeof createArtStore>

let appArt: ArtStoreApi | null = null

function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The app-wide art store. It follows the game store from the first call. */
export function getArtStore(): ArtStoreApi {
  if (appArt) return appArt
  let store: ArtStore
  try {
    store = dexieArtStore(getAppDb())
  } catch {
    store = memoryArtStore()
  }
  const story = getStoryStore()
  const art = createArtStore({
    store,
    storage: browserStorage(),
    loadProvider: loadImageProvider,
    shrink: shrinkImage,
    bible: (runId) => (story.getState().runId === runId ? story.getState().bible : null),
    tone: () => story.getState().settings.tone,
  })
  appArt = art
  const game = getGameStore()
  void art.getState().sync(game.getState().state)
  game.subscribe((s, prev) => {
    if (s.state !== prev.state) void art.getState().sync(s.state)
  })
  return art
}

export function useArt<T>(selector: (s: ArtStoreState) => T): T {
  return useStore(getArtStore(), selector)
}
