import { useEffect, useRef } from 'react'

/**
 * Any key skips: the handler runs on every key press while the component is
 * shown, and the key goes no further (Enter never reaches the game behind,
 * nor clicks a button twice).
 */
export function useSkipKeys(handler: () => void): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  }, [handler])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Tab' || e.key === 'Shift') return
      e.preventDefault()
      e.stopPropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
}
