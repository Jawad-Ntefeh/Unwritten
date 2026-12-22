import type { Action } from '../../engine'
import { useGame } from '../gameStore'

/** Dispatches a player action; `busy` is true while the last one is being saved. */
export function useAct() {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  return { act: (action: Action) => void dispatch(action), busy }
}
