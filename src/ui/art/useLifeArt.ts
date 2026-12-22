import { currentPortrait } from '../../ai/art'
import { useArt } from '../artStore'

/** The pictures of a run, for display: the world view and the current portrait. */
export function useLifeArt(runId: string) {
  const artRun = useArt((s) => s.runId)
  const all = useArt((s) => s.art)
  const status = useArt((s) => s.status)
  const painting = useArt((s) => s.painting)
  const art = artRun === runId ? all : []
  return {
    world: art.find((a) => a.kind === 'world')?.url ?? null,
    portrait: currentPortrait(art)?.url ?? null,
    paintingPortrait: status === 'painting' && painting !== null && painting.kind !== 'world',
    paintingFinal: status === 'painting' && painting?.kind === 'final',
    hasFinal: art.some((a) => a.kind === 'final'),
    status,
  }
}
