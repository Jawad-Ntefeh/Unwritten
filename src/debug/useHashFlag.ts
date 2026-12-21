import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** True while the URL ends with the given hash, e.g. '#debug'. */
export function useHashFlag(hash: string): boolean {
  return useSyncExternalStore(subscribe, () => window.location.hash === hash)
}

/** Clears the hash without adding a history entry or reloading. */
export function clearHash(): void {
  const url = window.location.pathname + window.location.search
  window.history.replaceState(null, '', url)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
