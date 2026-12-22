import { useEffect } from 'react'
import { DebugPanel } from '../debug/DebugPanel'
import { useHashFlag } from '../debug/useHashFlag'
import { getGameStore } from './gameStore'
import { getStoryStore } from './storyStore'
import { HomeScreen } from './HomeScreen'

/**
 * Screens are switched by app state, never by URL paths (GitHub Pages would
 * return 404 on refresh). If a router is ever needed, use hash routing.
 */
export function App() {
  const debugOpen = useHashFlag('#debug')

  useEffect(() => {
    void getGameStore().getState().init()
    getStoryStore()
  }, [])

  return (
    <>
      <HomeScreen />
      {debugOpen && <DebugPanel />}
    </>
  )
}
