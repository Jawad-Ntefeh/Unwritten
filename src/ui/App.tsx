import { useEffect, useState } from 'react'
import { DebugPanel } from '../debug/DebugPanel'
import { useHashFlag } from '../debug/useHashFlag'
import { getGameStore, useGame } from './gameStore'
import { getStoryStore } from './storyStore'
import { HomeScreen, type HomeTarget } from './HomeScreen'
import { BookScreen } from './screens/BookScreen'
import { EndingScreen } from './screens/EndingScreen'
import { GameScreen } from './screens/GameScreen'
import { WorldSelect } from './screens/WorldSelect'
import { StorySettingsWindow } from './StorySettings'
import { ArtSettingsWindow } from './ArtSettings'
import { SystemNotices } from './system/SystemNotices'
import { getArtStore } from './artStore'
import { DisplaySettingsWindow } from './DisplaySettings'
import { AudioSettingsWindow, VoiceSettingsWindow } from './AudioSettings'
import { useGameAudio } from './useGameAudio'
import { useApplyDisplay } from './theme/display'
import { useGenreAccent } from './theme/useTheme'
import c from './system/controls.module.css'
import styles from './screens/Screens.module.css'

type Screen = 'home' | 'select' | 'game' | 'ending' | 'book' | 'settings'

/**
 * Screens are switched by app state, never by URL paths (GitHub Pages would
 * return 404 on refresh). If a router is ever needed, use hash routing.
 */
export function App() {
  const debugOpen = useHashFlag('#debug')
  const [screen, setScreen] = useState<Screen>('home')
  const state = useGame((s) => s.state)

  useEffect(() => {
    void getGameStore().getState().init()
    getStoryStore()
    getArtStore()
  }, [])

  const go = (target: HomeTarget) => {
    if (target === 'continue') setScreen(state?.life.alive === false ? 'ending' : 'game')
    else if (target === 'new') setScreen('select')
    else setScreen(target)
  }

  // A life can only be on screen while it exists (abandoned from #debug, say).
  const shown = (screen === 'game' || screen === 'ending') && !state ? 'home' : screen
  const home = () => setScreen('home')
  useApplyDisplay()
  // The world on screen lends its accent; everywhere else the System's own shows.
  useGenreAccent((shown === 'game' || shown === 'ending') && state ? state.world.genre : null)
  // Music, ambience, System sounds and narration follow the screen and the life.
  useGameAudio((shown === 'game' || shown === 'ending') && state ? state : null, shown === 'ending')

  return (
    <>
      {shown === 'home' && <HomeScreen onGo={go} />}
      {shown === 'select' && <WorldSelect onBack={home} onStarted={() => setScreen('game')} />}
      {shown === 'game' && state && <GameScreen state={state} onEnd={() => setScreen('ending')} />}
      {shown === 'ending' && state && (
        <EndingScreen state={state} onClosed={() => setScreen('book')} />
      )}
      {shown === 'book' && <BookScreen onBack={home} />}
      {shown === 'settings' && (
        <main className={styles.page}>
          <div>
            <button className={c.button} onClick={home}>
              Back
            </button>
          </div>
          <DisplaySettingsWindow />
          <AudioSettingsWindow />
          <StorySettingsWindow />
          <ArtSettingsWindow />
          <VoiceSettingsWindow />
        </main>
      )}
      {(shown === 'game' || shown === 'ending') && <SystemNotices />}
      {debugOpen && <DebugPanel />}
    </>
  )
}
