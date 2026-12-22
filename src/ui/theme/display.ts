import { useEffect, useSyncExternalStore } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { z } from 'zod'

/**
 * Display settings ([DISPLAY] window): text size and the in-game reduced
 * motion switch. Kept in localStorage (prefixed 'unwritten', like every
 * storage name on the shared github.io origin). No gameplay effect.
 */

export const TEXT_SCALES = [0.9, 1, 1.15, 1.3] as const
export const TEXT_SCALE_LABELS: Readonly<Record<(typeof TEXT_SCALES)[number], string>> = {
  0.9: 'Small',
  1: 'Normal',
  1.15: 'Large',
  1.3: 'Largest',
}

const DisplaySchema = z.object({
  textScale: z
    .number()
    .refine((n): n is (typeof TEXT_SCALES)[number] =>
      (TEXT_SCALES as readonly number[]).includes(n),
    ),
  reducedMotion: z.boolean(),
})
export type DisplaySettings = { textScale: (typeof TEXT_SCALES)[number]; reducedMotion: boolean }

export const DISPLAY_KEY = 'unwritten.display'
export const DEFAULT_DISPLAY: DisplaySettings = { textScale: 1, reducedMotion: false }

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

export function loadDisplay(storage: KeyValueStorage | null): DisplaySettings {
  try {
    const raw = storage?.getItem(DISPLAY_KEY)
    const parsed = DisplaySchema.partial().safeParse(raw ? JSON.parse(raw) : {})
    return { ...DEFAULT_DISPLAY, ...(parsed.success ? parsed.data : {}) } as DisplaySettings
  } catch {
    return { ...DEFAULT_DISPLAY }
  }
}

function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

interface DisplayState extends DisplaySettings {
  update(patch: Partial<DisplaySettings>): void
}

export const displayStore = createStore<DisplayState>()((set, get) => ({
  ...loadDisplay(browserStorage()),
  update(patch) {
    set(patch)
    const { textScale, reducedMotion } = get()
    try {
      browserStorage()?.setItem(DISPLAY_KEY, JSON.stringify({ textScale, reducedMotion }))
    } catch {
      // Display settings are a nicety; private mode can refuse storage.
    }
  },
}))

export function useDisplay<T>(selector: (s: DisplayState) => T): T {
  return useStore(displayStore, selector)
}

/** Applies the display settings to the page (text size, reduced motion flag). */
export function useApplyDisplay(): void {
  const textScale = useDisplay((s) => s.textScale)
  const reduced = useDisplay((s) => s.reducedMotion)
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--text-scale', String(textScale))
    if (reduced) root.dataset.motion = 'reduced'
    else delete root.dataset.motion
  }, [textScale, reduced])
}

const QUERY = '(prefers-reduced-motion: reduce)'

function subscribeQuery(cb: () => void) {
  const mq = globalThis.matchMedia?.(QUERY)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}

/** True when either the system or the in-game setting asks for less motion. */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(
    subscribeQuery,
    () => globalThis.matchMedia?.(QUERY).matches ?? false,
    () => false,
  )
  const setting = useDisplay((s) => s.reducedMotion)
  return system || setting
}
