import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { Rarity } from '../../engine'
import type { FateLevel } from './fate/fate'
import type { Notice } from './notices'

/**
 * Previews of the System's effects for the #debug panel, so every reveal
 * and fate glitch can be checked on the live site without playing to it.
 * Purely visual: nothing here touches the game state or the save.
 */
interface FxPreview {
  /** Shows the fate glitches of this level instead of the life's own. */
  fateLevel: FateLevel | null
  /** Bumped to play the Severance event once more. */
  severance: number
  /** Queued previews of notices and reveals. */
  notices: Notice[]
  setFateLevel(level: FateLevel | null): void
  playSeverance(): void
  showTier(rarity: Rarity): void
  take(): Notice[]
}

let seq = -1

export const fxPreview = createStore<FxPreview>()((set, get) => ({
  fateLevel: null,
  severance: 0,
  notices: [],
  setFateLevel: (fateLevel) => set({ fateLevel }),
  playSeverance: () => set((s) => ({ severance: s.severance + 1 })),
  showTier: (rarity) =>
    set((s) => ({
      notices: [
        ...s.notices,
        {
          seq: seq--,
          header: 'PREVIEW',
          body: `This is how a find of this tier is revealed.`,
          rarity,
          major: false,
          show:
            rarity === 'Epic' ||
            rarity === 'Legendary' ||
            rarity === 'Mythic' ||
            rarity === 'Unwritten'
              ? 'reveal'
              : 'notice',
        },
      ],
    })),
  take: () => {
    const list = get().notices
    if (list.length) set({ notices: [] })
    return list
  },
}))

export function useFxPreview<T>(selector: (s: FxPreview) => T): T {
  return useStore(fxPreview, selector)
}
