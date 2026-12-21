import type { ReactNode } from 'react'
import type { Rarity } from '../../engine'
import styles from './rarity.module.css'

/** Text in its rarity colour. Unwritten gets the shifting glitch effect. */
export function RarityText({ rarity, children }: { rarity: Rarity; children?: ReactNode }) {
  const text = children ?? rarity
  return (
    <span className={styles[rarity]} data-text={typeof text === 'string' ? text : undefined}>
      {text}
    </span>
  )
}
