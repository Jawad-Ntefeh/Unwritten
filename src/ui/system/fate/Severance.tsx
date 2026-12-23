import { useEffect, useState } from 'react'
import { sfx } from '../../useGameAudio'
import styles from './fate.module.css'
import { useSkipKeys } from '../useSkipKeys'

import { rewriteFrames, SEVERANCE_FROM as FROM } from './fate'

const FRAMES = rewriteFrames()

/**
 * The one full-screen Severance event (docs/ART_BIBLE.md): the screen
 * freezes, glass cracks, and the header rewrites [DESTINY] to [UNWRITTEN].
 * Any tap or key skips to the end; the next one goes on. Reduced motion
 * shows the end state at once.
 */
export function Severance({ reduced, onDone }: { reduced: boolean; onDone: () => void }) {
  const [frame, setFrame] = useState(-1)
  const [skipped, setSkipped] = useState(false)
  const still = reduced || skipped
  const last = FRAMES.length - 1

  // Silence, glass crack (with the crack lines), sub-boom, silence, then the world returns.
  useEffect(() => {
    sfx({ type: 'fate', stage: 'Severance' })
  }, [])

  useEffect(() => {
    if (still) return
    // Freeze, then crack (CSS), then rewrite the header.
    let i = -1
    let timer = setTimeout(function step() {
      i += 1
      setFrame(i)
      if (i < last) timer = setTimeout(step, i < FROM.length - 1 ? 90 : 110)
    }, 1100)
    return () => clearTimeout(timer)
  }, [still, last])

  const shown = still ? last : frame
  const finished = shown >= last
  const header = shown < 0 ? FROM : FRAMES[shown]!
  const skip = () => (finished ? onDone() : setSkipped(true))
  useSkipKeys(skip)

  return (
    <div
      className={`${styles.severance} ${still ? styles.still : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Severance"
      onClick={skip}
    >
      <svg
        className={styles.crack}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M52 46 L38 0 M52 46 L71 0 M52 46 L100 31 M52 46 L100 78 M52 46 L64 100 M52 46 L22 100 M52 46 L0 63 M52 46 L0 18" />
        <path d="M45 24 L60 20 L80 44 L74 70 L48 78 L30 62 L32 38 Z" />
      </svg>
      <div className={styles.severancePanel}>
        <h2 className={styles.severanceHeader}>
          {header}
          {!finished && <span className={styles.caret} aria-hidden="true" />}
        </h2>
        <p className={styles.severanceText}>The threads snap. No fate holds you now.</p>
        {/* A real button takes the focus, so Enter here never reaches the game behind. */}
        <button
          type="button"
          className={`${styles.severanceGo} ${finished ? styles.ready : ''}`}
          disabled={!finished}
          ref={(el) => {
            if (finished) el?.focus()
          }}
          onClick={(e) => {
            e.stopPropagation()
            onDone()
          }}
        >
          Continue
        </button>
      </div>
    </div>
  )
}
