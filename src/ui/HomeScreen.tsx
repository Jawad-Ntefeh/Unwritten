import { ageInYears } from '../engine'
import { useGame } from './gameStore'
import c from './system/controls.module.css'
import styles from './HomeScreen.module.css'

export type HomeTarget = 'continue' | 'new' | 'book' | 'settings'

/** Title screen: continue the life in progress, or begin a new one. */
export function HomeScreen({ onGo }: { onGo: (target: HomeTarget) => void }) {
  const status = useGame((s) => s.status)
  const state = useGame((s) => s.state)
  const error = useGame((s) => s.error)
  const busy = useGame((s) => s.busy)
  const abandonRun = useGame((s) => s.abandonRun)

  return (
    <main className={styles.screen}>
      <div className={styles.stack}>
        <h1 className={styles.title}>UNWRITTEN</h1>
        <p className={styles.tagline}>One life. One world. A fate you can keep or break.</p>
        <nav className={styles.menu}>
          {status === 'loading' && <p className={c.note}>Opening the book…</p>}
          {status === 'active' && state && (
            <button className={`${c.button} ${c.primary}`} onClick={() => onGo('continue')}>
              {state.life.alive ? 'Continue your life' : 'See how your life ended'}
              <span className={styles.sub}>
                {state.world.name} · age {Math.floor(ageInYears(state))}
              </span>
            </button>
          )}
          {status === 'none' && (
            <button className={`${c.button} ${c.primary}`} onClick={() => onGo('new')}>
              Begin a new life
            </button>
          )}
          {(status === 'outdated' || status === 'error') && (
            <div className={c.callout}>
              <p className={c.lead}>
                {status === 'outdated'
                  ? 'The life in progress was saved by an older version of the game and cannot be continued.'
                  : 'The life in progress could not be loaded.'}
              </p>
              {error && <p className={c.note}>{error}</p>}
              <button
                className={`${c.button} ${c.danger}`}
                disabled={busy}
                onClick={() => {
                  if (window.confirm('Abandon that life? It will not go into the Book of Lives.')) {
                    void abandonRun()
                  }
                }}
              >
                Abandon it
              </button>
            </div>
          )}
          <button className={c.button} onClick={() => onGo('book')}>
            Book of Lives
          </button>
          <button className={c.button} onClick={() => onGo('settings')}>
            Story settings
          </button>
        </nav>
      </div>
    </main>
  )
}
