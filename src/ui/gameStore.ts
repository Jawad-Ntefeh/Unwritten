import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { TEST_WORLD } from '../content/testWorld'
import {
  applyAction,
  createRun,
  lifeRecord,
  OutdatedSaveError,
  type Action,
  type GameState,
  type LogEntry,
  type ScheduledEvent,
  type WorldRules,
} from '../engine'
import {
  closeLife,
  deleteRun,
  getAppDb,
  listBook,
  loadRun,
  saveRun,
  type BookOfLivesEntry,
  type UnwrittenDB,
} from '../save'

/** 'outdated': a life saved by an older version; it can only be abandoned. */
export type RunStatus = 'loading' | 'none' | 'active' | 'outdated' | 'error'

export interface GameStoreState {
  status: RunStatus
  state: GameState | null
  history: Action[]
  /** True while an action is being applied and saved; further actions are refused. */
  busy: boolean
  error: string | null
  lastEntries: LogEntry[]
  lastInterrupt: ScheduledEvent | null
  /** The Book of Lives, newest first. Read-only memorial. */
  book: BookOfLivesEntry[]

  init(): Promise<void>
  loadBook(): Promise<void>
  /** Writes the ended life into the Book of Lives and clears it, so a new life can begin. */
  closeLife(ending: BookOfLivesEntry['ending'], portrait?: string | null): Promise<boolean>
  /** `world` is a fixed world or a function building one from the run seed. */
  startRun(options?: {
    seed?: string
    world?: WorldRules | ((seed: string) => WorldRules)
  }): Promise<void>
  dispatch(action: Action): Promise<boolean>
  abandonRun(): Promise<void>
}

/** Random seed for a new run. Only the seed is random; everything after it is deterministic. */
export function newSeed(): string {
  const bytes = new Uint32Array(2)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(36).padStart(7, '0')).join('')
}

/**
 * Creates the game store. Ironman rule: every action is written to IndexedDB
 * before the screen shows its result, so a refresh can never undo it.
 */
export function createGameStore(db: UnwrittenDB) {
  return createStore<GameStoreState>()((set, get) => ({
    status: 'loading',
    state: null,
    history: [],
    busy: false,
    error: null,
    lastEntries: [],
    lastInterrupt: null,
    book: [],

    async loadBook() {
      try {
        set({ book: await listBook(db) })
      } catch (err) {
        set({ error: (err as Error).message })
      }
    },

    async closeLife(ending, portrait = null) {
      const { state, busy } = get()
      if (busy || !state || state.life.alive) return false
      set({ busy: true })
      try {
        await closeLife(db, { ...lifeRecord(state), endedAt: Date.now(), ending, portrait })
        set({
          status: 'none',
          state: null,
          history: [],
          error: null,
          lastEntries: [],
          lastInterrupt: null,
          book: await listBook(db),
        })
        return true
      } catch (err) {
        set({ error: (err as Error).message })
        return false
      } finally {
        set({ busy: false })
      }
    },

    async init() {
      void get().loadBook()
      try {
        const loaded = await loadRun(db)
        if (loaded) {
          set({ status: 'active', state: loaded.state, history: loaded.history, error: null })
        } else {
          set({ status: 'none', state: null, history: [], error: null })
        }
      } catch (err) {
        const status = err instanceof OutdatedSaveError ? 'outdated' : 'error'
        set({ status, state: null, history: [], error: (err as Error).message })
      }
    },

    async startRun(options = {}) {
      if (get().busy) return
      if (get().state || get().status === 'outdated') {
        set({ error: 'A life is already in progress. Only one life at a time.' })
        return
      }
      set({ busy: true })
      try {
        const seed = options.seed?.trim() || newSeed()
        const world =
          typeof options.world === 'function' ? options.world(seed) : (options.world ?? TEST_WORLD)
        const state = createRun({ runId: crypto.randomUUID(), seed, world })
        await saveRun(db, state, [])
        set({
          status: 'active',
          state,
          history: [],
          error: null,
          lastEntries: state.log.slice(),
          lastInterrupt: null,
        })
      } catch (err) {
        set({ error: (err as Error).message })
      } finally {
        set({ busy: false })
      }
    },

    async dispatch(action) {
      const { state, history, busy } = get()
      if (busy || !state) return false
      set({ busy: true })
      try {
        const result = applyAction(state, action)
        const nextHistory = [...history, action]
        await saveRun(db, result.state, nextHistory)
        set({
          state: result.state,
          history: nextHistory,
          error: null,
          lastEntries: result.entries,
          lastInterrupt: result.interruptedBy ?? null,
        })
        return true
      } catch (err) {
        set({ error: (err as Error).message })
        return false
      } finally {
        set({ busy: false })
      }
    },

    async abandonRun() {
      if (get().busy) return
      set({ busy: true })
      try {
        await deleteRun(db)
        set({
          status: 'none',
          state: null,
          history: [],
          error: null,
          lastEntries: [],
          lastInterrupt: null,
        })
      } catch (err) {
        set({ error: (err as Error).message })
      } finally {
        set({ busy: false })
      }
    },
  }))
}

export type GameStore = ReturnType<typeof createGameStore>

let appStore: GameStore | null = null

/** The app-wide store, created on first use. */
export function getGameStore(): GameStore {
  appStore ??= createGameStore(getAppDb())
  return appStore
}

export function useGame<T>(selector: (s: GameStoreState) => T): T {
  return useStore(getGameStore(), selector)
}
