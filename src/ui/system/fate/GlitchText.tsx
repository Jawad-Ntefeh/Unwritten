import { useEffect, useState } from 'react'
import { glitchText, letterPositions, useFate } from './fate'
import { sfx } from '../../useGameAudio'
import styles from './fate.module.css'

/** A random delay between `min` and `max` ms. Cosmetic only; never game logic. */
const between = (min: number, max: number) => min + Math.random() * (max - min)

type Glitch = { text: string; ghost: boolean } | null

/** Every header glitches on its own; their crackle is heard at most this often. */
const CRACKLE_GAP_MS = 6000
let lastCrackle = 0

/**
 * A System header or notice line that misbehaves under fate pressure:
 * Omens flicker one letter (under 150ms), Correction flickers [DESTINY]
 * behind it, Fracture swaps letters for symbols and back. Never used for
 * story text. With reduced motion it is still, with a monochrome marker.
 */
export function GlitchText({ text, ghost = false }: { text: string; ghost?: boolean }) {
  const { level, reduced } = useFate()
  const [glitch, setGlitch] = useState<Glitch>(null)

  useEffect(() => {
    if (level < 1 || level > 3 || reduced) return
    let timer: ReturnType<typeof setTimeout>
    const letters = letterPositions(text)
    const schedule = () => {
      // Rare: every 8 to 20 seconds, a little more often as fate presses.
      timer = setTimeout(fire, between(8000, 20000) / level)
    }
    const fire = () => {
      if (letters.length === 0) return schedule()
      const pick = () => letters[Math.floor(Math.random() * letters.length)]!
      const fracture = level >= 3 && Math.random() < 0.5
      const showGhost = ghost && level >= 2 && Math.random() < 0.4
      const at = fracture ? [pick(), pick(), pick()] : [pick()]
      setGlitch({ text: glitchText(text, at, Math.floor(Math.random() * 7)), ghost: showGhost })
      // Omens: a faint static crackle under the flicker.
      if (!fracture && Date.now() - lastCrackle > CRACKLE_GAP_MS) {
        lastCrackle = Date.now()
        sfx({ type: 'fate', stage: 'Omens' })
      }
      // Omens: under 150ms. Fracture: a moment longer, then it corrects itself.
      timer = setTimeout(
        () => {
          setGlitch(null)
          schedule()
        },
        fracture ? 320 : showGhost ? 260 : 120,
      )
    }
    schedule()
    return () => clearTimeout(timer)
  }, [level, reduced, text, ghost])

  const shown = level >= 1 && level <= 3 && !reduced ? glitch : null
  return (
    <span className={styles.glitch}>
      {shown?.ghost && (
        <span className={styles.ghost} aria-hidden="true">
          [DESTINY]
        </span>
      )}
      <span aria-label={shown ? text : undefined}>{shown ? shown.text : text}</span>
      {reduced && level >= 1 && level <= 3 && <span className={styles.marker} aria-hidden="true" />}
    </span>
  )
}
