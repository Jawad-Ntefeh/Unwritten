import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import {
  aiEnabled,
  AiError,
  changeAiSettings,
  listPassages,
  loadAiSettings,
  loadBible,
  loadEnding,
  pingPrompt,
  PingReplySchema,
  saveAiSettings,
  ids,
  NarrativeRecordSchema,
  syncStory,
  type AiSettings,
  type Ending,
  type NarrativeStore,
  type PassageRecord,
  type StoryStep,
  type TextProvider,
  type WorldBible,
} from '../ai'
import { slotProblem } from '../ai/providers/slots'
import type { GameState } from '../engine'
import { dexieNarrativeStore, getAppDb, memoryNarrativeStore } from '../save'
import { getGameStore } from './gameStore'

/**
 * The Story AI side of the app. It watches the saved game state and asks
 * the narrator to catch up after every action. It never changes the game:
 * if the AI is off, slow or failing, play goes on with templated text.
 */

export type StoryStatus = 'off' | 'idle' | 'writing' | 'error'

export interface StoryStoreState {
  settings: AiSettings
  status: StoryStatus
  step: StoryStep | null
  error: string | null
  /** Set after the key is rejected; no request is made until the settings change. */
  paused: boolean
  runId: string | null
  bible: WorldBible | null
  summary: string | null
  passages: PassageRecord[]
  ending: Ending | null

  updateSettings(patch: Partial<AiSettings>): void
  /** Catches the story up with this state (null: no life in progress). */
  sync(state: GameState | null): Promise<void>
  /** Tries again after an error (also clears a paused key). */
  retry(): Promise<void>
  /** Sends one tiny request; resolves to a message for the player. */
  testConnection(): Promise<string>
}

export type ProviderLoader = (settings: AiSettings) => Promise<TextProvider>

/** Builds the chosen provider's adapter (loaded on first use, keeping SDKs out of the main bundle). */
export const loadProvider: ProviderLoader = async (settings) => {
  const { connectText } = await import('../ai/providers/connect')
  return connectText(settings)
}

export interface StoryStoreDeps {
  store: NarrativeStore
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  loadProvider: ProviderLoader
}

export function createStoryStore(deps: StoryStoreDeps) {
  let latest: GameState | null = null
  let running: Promise<void> | null = null
  let rerun = false
  let abort: AbortController | null = null
  let provider: { key: string; value: TextProvider } | null = null
  let purgedFor: string | null = null

  const getProvider = async (settings: AiSettings) => {
    const key = JSON.stringify([
      settings.provider,
      settings.values[settings.provider] ?? {},
      settings.apiKey,
      settings.relayUrl,
    ])
    if (provider?.key !== key) provider = { key, value: await deps.loadProvider(settings) }
    return provider.value
  }

  const initial = loadAiSettings(deps.storage)

  return createStore<StoryStoreState>()((set, get) => {
    /** Reads what has been written for this run, for display. */
    const refresh = async (state: GameState | null) => {
      if (!state) {
        set({ runId: null, bible: null, summary: null, passages: [], ending: null })
        return
      }
      const [bible, passages, ending, summaryRec] = await Promise.all([
        loadBible(deps.store, state),
        listPassages(deps.store, state.runId),
        loadEnding(deps.store, state.runId),
        deps.store.get(ids.summary(state.runId)),
      ])
      const parsed = NarrativeRecordSchema.safeParse(summaryRec)
      const summary =
        parsed.success && parsed.data.kind === 'summary' ? parsed.data.data.text : null
      // Ignore a late answer for a run that is no longer current.
      if (latest?.runId !== state.runId) return
      set({ runId: state.runId, bible, passages, ending, summary })
    }

    const runOnce = async () => {
      const state = latest
      if (state && purgedFor !== state.runId) {
        purgedFor = state.runId
        await deps.store.deleteOtherRuns(state.runId)
      }
      const { settings, paused } = get()
      if (!state || !aiEnabled(settings) || paused) {
        await refresh(state)
        if (!aiEnabled(settings)) set({ status: 'off', step: null })
        return
      }
      abort = new AbortController()
      set({ status: 'writing', error: null })
      try {
        const textProvider = await getProvider(settings)
        await syncStory(state, {
          store: deps.store,
          provider: textProvider,
          tone: settings.tone,
          signal: abort.signal,
          onStep: (step) => {
            set({ step })
            void refresh(state)
          },
        })
        set({ status: 'idle', step: null })
      } catch (err) {
        if (abort.signal.aborted) {
          set({ status: 'idle', step: null })
        } else {
          const aiErr = err instanceof AiError ? err : null
          set({
            status: 'error',
            step: null,
            error: (err as Error).message,
            paused: aiErr?.kind === 'auth',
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
      status: aiEnabled(initial) ? 'idle' : 'off',
      step: null,
      error: null,
      paused: false,
      runId: null,
      bible: null,
      summary: null,
      passages: [],
      ending: null,

      updateSettings(patch) {
        const settings = changeAiSettings(get().settings, patch)
        saveAiSettings(deps.storage, settings)
        abort?.abort()
        set({
          settings,
          paused: false,
          error: null,
          status: aiEnabled(settings) ? 'idle' : 'off',
        })
        // Catch up straight away with the new settings.
        if (latest && aiEnabled(settings)) void pump()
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
        if (!aiEnabled(settings)) return `Not ready: ${slotProblem(settings, 'story') ?? ''}`
        try {
          const textProvider = await getProvider(settings)
          const reply = await textProvider.generateText({
            system: 'You are a connection test.',
            prompt: pingPrompt(),
            schema: PingReplySchema,
            maxTokens: 2000,
            effort: 'low',
          })
          set({ paused: false })
          return reply.ok
            ? `Connected to ${textProvider.label}.`
            : `${textProvider.label} answered, oddly.`
        } catch (err) {
          return `Failed: ${(err as Error).message}`
        }
      },
    }
  })
}

export type StoryStore = ReturnType<typeof createStoryStore>

let appStory: StoryStore | null = null

function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** The app-wide story store. It follows the game store from the first call. */
export function getStoryStore(): StoryStore {
  if (appStory) return appStory
  let store: NarrativeStore
  try {
    store = dexieNarrativeStore(getAppDb())
  } catch {
    store = memoryNarrativeStore()
  }
  const story = createStoryStore({ store, storage: browserStorage(), loadProvider })
  appStory = story
  const game = getGameStore()
  void story.getState().sync(game.getState().state)
  game.subscribe((s, prev) => {
    if (s.state !== prev.state) void story.getState().sync(s.state)
  })
  return story
}

export function useStory<T>(selector: (s: StoryStoreState) => T): T {
  return useStore(getStoryStore(), selector)
}
