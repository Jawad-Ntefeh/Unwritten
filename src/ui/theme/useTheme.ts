import { useEffect } from 'react'
import { DEFAULT_LOOK, genreLook } from '../../content/genreLooks'

/**
 * Swaps the accent colour for the world on screen (docs/ART_BIBLE.md: each
 * world has its own light). With no world (home, settings), the System's own
 * accent shows.
 */
export function useGenreAccent(genre: string | null): void {
  useEffect(() => {
    const look = genre ? genreLook(genre) : DEFAULT_LOOK
    document.documentElement.style.setProperty('--accent', look.accent)
  }, [genre])
}
