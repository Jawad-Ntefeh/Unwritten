import { currentPortrait } from '../../ai/art'
import { useArt } from '../artStore'

/** The pictures of a run, for display, and whether each is being painted or has failed. */
export function useLifeArt(runId: string) {
  const artRun = useArt((s) => s.runId)
  const all = useArt((s) => s.art)
  const status = useArt((s) => s.status)
  const painting = useArt((s) => s.painting)
  const art = artRun === runId ? all : []
  const busy = status === 'painting' && painting !== null
  return {
    world: art.find((a) => a.kind === 'world')?.url ?? null,
    portrait: currentPortrait(art)?.url ?? null,
    severance: art.find((a) => a.kind === 'severance')?.url ?? null,
    paintingWorld: busy && painting.kind === 'world',
    paintingPortrait: busy && (painting.kind === 'portrait' || painting.kind === 'final'),
    paintingFinal: busy && painting.kind === 'final',
    paintingSeverance: busy && painting.kind === 'severance',
    hasFinal: art.some((a) => a.kind === 'final'),
    /** True once painting has failed: frames without a picture step aside. */
    failed: status === 'error',
    /** True when no Art AI is set up: empty frames stay, so the screen looks complete. */
    off: status === 'off',
    status,
  }
}
