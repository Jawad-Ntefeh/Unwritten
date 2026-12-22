import { useState } from 'react'
import type { Rarity } from '../../../engine'
import { corrupt } from './fate'
import styles from './fate.module.css'

/**
 * A stat line of an Unwritten item: partly corrupted until hovered, focused
 * or tapped (docs/ART_BIBLE.md, Fate glitches). Any other tier shows plainly.
 */
export function Corrupted({ text, rarity }: { text: string; rarity: Rarity }) {
  const [clear, setClear] = useState(false)
  if (rarity !== 'Unwritten') return <>{text}</>
  return (
    <span
      className={styles.corrupted}
      tabIndex={0}
      aria-label={text}
      onMouseEnter={() => setClear(true)}
      onMouseLeave={() => setClear(false)}
      onFocus={() => setClear(true)}
      onBlur={() => setClear(false)}
      onClick={() => setClear((c) => !c)}
    >
      <span aria-hidden="true">{clear ? text : corrupt(text)}</span>
    </span>
  )
}
