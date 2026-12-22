import { useEffect, useState, type ReactNode } from 'react'
import type { GameState } from '../../../engine'
import { useReducedMotion } from '../../theme/display'
import { useFxPreview } from '../fxPreview'
import { FateContext, fateLevel, SEVERANCE_SEEN_KEY } from './fate'
import { Severance } from './Severance'
import { sfx } from '../../useGameAudio'
import styles from './fate.module.css'

function seenFor(): string | null {
  try {
    return globalThis.localStorage?.getItem(SEVERANCE_SEEN_KEY) ?? null
  } catch {
    return null
  }
}

/**
 * Wraps the life on screen in its fate effects. Marks the page with the
 * level (html[data-fate], html[data-severed]) for the CSS-only effects,
 * draws the rare tear lines of Fracture, and plays the Severance event once.
 */
export function FateLayer({ state, children }: { state: GameState; children: ReactNode }) {
  const preview = useFxPreview((s) => s.fateLevel)
  const severancePreview = useFxPreview((s) => s.severance)
  const level = preview ?? fateLevel(state)
  const reduced = useReducedMotion()
  const [seen, setSeen] = useState(seenFor)
  const [previewSeen, setPreviewSeen] = useState(0)
  const [tear, setTear] = useState(0)

  useEffect(() => {
    const root = document.documentElement
    if (level >= 1) root.dataset.fate = String(level)
    else delete root.dataset.fate
    if (level === 4) root.dataset.severed = ''
    else delete root.dataset.severed
    return () => {
      delete root.dataset.fate
      delete root.dataset.severed
    }
  }, [level])

  // Fracture: brief horizontal tear lines, now and then.
  useEffect(() => {
    if (level !== 3 || reduced) return
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      timer = setTimeout(
        () => {
          setTear((n) => n + 1)
          // Fracture: a short tearing, bit-crushed noise with the tear lines.
          sfx({ type: 'fate', stage: 'Fracture' })
          schedule()
        },
        12000 + Math.random() * 18000,
      )
    }
    schedule()
    return () => clearTimeout(timer)
  }, [level, reduced])

  const replay = severancePreview > previewSeen
  const showSeverance = replay || (state.destiny.unwritten && seen !== state.runId)
  const done = () => {
    setPreviewSeen(severancePreview)
    try {
      globalThis.localStorage?.setItem(SEVERANCE_SEEN_KEY, state.runId)
    } catch {
      // Without storage it simply plays again next time.
    }
    setSeen(state.runId)
  }

  return (
    <FateContext.Provider value={{ level, reduced }}>
      {children}
      {tear > 0 && level === 3 && !reduced && (
        <div key={tear} className={styles.tears} aria-hidden="true">
          <span style={{ top: `${18 + ((tear * 37) % 60)}%` }} />
          <span style={{ top: `${30 + ((tear * 53) % 55)}%` }} />
        </div>
      )}
      {showSeverance && <Severance reduced={reduced} onDone={done} />}
    </FateContext.Provider>
  )
}
