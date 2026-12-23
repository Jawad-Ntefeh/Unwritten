import { useEffect, useRef, useState } from 'react'
import type { Notice } from './notices'
import { Pips, RarityFrame, RarityText } from './RarityText'
import { REVEAL_MS } from './rarityTiers'
import { sfx } from '../useGameAudio'
import styles from './Reveal.module.css'
import { useSkipKeys } from './useSkipKeys'

/** Epic stays this long in all before it fades by itself. */
const EPIC_STAY_MS = 1800

type Tier = keyof typeof REVEAL_MS

/** Frames of a header typed on one letter at a time. */
function typed(text: string, n: number) {
  return text.slice(0, Math.max(0, n))
}

/**
 * The centred reveal for Epic and up:
 * - Epic: a centred panel with a purple pulse (~1.2s), then it fades;
 * - Legendary: the screen dims, gold rays, the panel scales in; click (~2.5s);
 * - Mythic: a brief shake, a red shockwave, the header types on; click (~3.5s);
 * - Unwritten: the screen glitches to monochrome; the tier name is typed,
 *   erased and typed again; click.
 * Reduced motion shows the finished panel at once. Any tap or key skips to
 * the finished panel; the next one closes it.
 */
export function Reveal({
  notice,
  reduced,
  onDone,
}: {
  notice: Notice
  reduced: boolean
  onDone: () => void
}) {
  const tier = (notice.rarity ?? 'Epic') as Tier
  const [ready, setReady] = useState(reduced)
  const [skipped, setSkipped] = useState(false)
  const [typedN, setTypedN] = useState(reduced ? 99 : 0)
  const still = reduced || skipped
  const header = `[${notice.header}]`
  // Each tier's stinger, timed to its reveal (the Legendary bell to the gold rays).
  useEffect(() => {
    if (notice.rarity) sfx({ type: 'rarity', rarity: notice.rarity })
  }, [notice.rarity])

  // The parent passes a new callback on every render; timers keep the first.
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  useEffect(() => {
    if (still) return
    const t = setTimeout(() => setReady(true), REVEAL_MS[tier])
    return () => clearTimeout(t)
  }, [tier, still])

  const skip = () => {
    if (ready || tier === 'Epic') return done.current()
    setSkipped(true)
    setReady(true)
    setTypedN(99)
  }
  useSkipKeys(skip)

  // Epic leaves by itself.
  useEffect(() => {
    if (tier !== 'Epic') return
    const t = setTimeout(() => done.current(), EPIC_STAY_MS)
    return () => clearTimeout(t)
  }, [tier])

  // Mythic types its header on; Unwritten types its tier name, erases it and types it again.
  useEffect(() => {
    if (still || (tier !== 'Mythic' && tier !== 'Unwritten')) return
    const word = tier === 'Mythic' ? header : 'UNWRITTEN'
    const script =
      tier === 'Mythic'
        ? Array.from({ length: word.length }, (_, i) => i + 1)
        : [
            ...Array.from({ length: word.length }, (_, i) => i + 1),
            ...Array.from({ length: word.length }, (_, i) => word.length - i - 1),
            ...Array.from({ length: word.length }, (_, i) => i + 1),
          ]
    const step = Math.floor((REVEAL_MS[tier] - 900) / script.length)
    let i = 0
    let timer = setTimeout(function tick() {
      setTypedN(script[i]!)
      i += 1
      if (i < script.length) timer = setTimeout(tick, step)
    }, 600)
    return () => clearTimeout(timer)
  }, [tier, still, header])

  const shownHeader = tier === 'Mythic' && !still ? typed(header, typedN) : header
  const tierName =
    tier === 'Unwritten' && !still ? typed('UNWRITTEN', typedN) : notice.rarity!.toUpperCase()

  return (
    <div
      className={`${styles.layer} ${styles[tier]} ${still ? styles.still : ''}`}
      role="dialog"
      aria-modal={tier !== 'Epic'}
      aria-label={`${notice.rarity} ${notice.header}`}
      onClick={skip}
    >
      {tier === 'Legendary' && <div className={styles.rays} aria-hidden="true" />}
      {tier === 'Mythic' && <div className={styles.shock} aria-hidden="true" />}
      <RarityFrame rarity={notice.rarity!} className={styles.panel}>
        <h2 className={styles.header}>
          <RarityText rarity={notice.rarity!} pips={false}>
            {shownHeader || '\u00a0'}
          </RarityText>
        </h2>
        <p className={styles.body}>{notice.body}</p>
        <p className={styles.tier}>
          <RarityText rarity={notice.rarity!} pips={false}>
            {tierName || '\u00a0'}
          </RarityText>
          <Pips rarity={notice.rarity!} />
        </p>
        {tier !== 'Epic' && (
          // A real button takes the focus, so Enter here never reaches the game behind.
          <button
            type="button"
            className={`${styles.go} ${ready ? styles.goReady : ''}`}
            disabled={!ready}
            ref={(el) => {
              if (ready) el?.focus()
            }}
            onClick={(e) => {
              e.stopPropagation()
              onDone()
            }}
          >
            Continue
          </button>
        )}
      </RarityFrame>
    </div>
  )
}
