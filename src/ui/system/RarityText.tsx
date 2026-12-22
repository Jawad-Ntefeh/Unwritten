import type { ReactNode } from 'react'
import type { Rarity } from '../../engine'
import styles from './rarity.module.css'
import { PIPS, UNWRITTEN_GLYPH } from './rarityTiers'

/** The tier's pips (or the Unwritten glyph), with the tier name for screen readers. */
export function Pips({ rarity }: { rarity: Rarity }) {
  const label = `${rarity} rarity`
  if (rarity === 'Unwritten') {
    return (
      <span className={styles.glyph} role="img" aria-label={label} title={rarity}>
        {UNWRITTEN_GLYPH}
      </span>
    )
  }
  return (
    <span
      className={`${styles.pips} ${styles[rarity]}`}
      role="img"
      aria-label={label}
      title={rarity}
    >
      {Array.from({ length: PIPS[rarity] }, (_, i) => (
        <span key={i} className={styles.pip} />
      ))}
    </span>
  )
}

/**
 * A name in its tier colour, followed by its pips, so rarity never rests on
 * colour alone. Unwritten gets the shifting black-and-white treatment.
 */
export function RarityText({
  rarity,
  children,
  pips = true,
}: {
  rarity: Rarity
  children?: ReactNode
  pips?: boolean
}) {
  return (
    <>
      <span className={`${styles.name} ${styles[rarity]}`}>{children ?? rarity}</span>
      {pips && <Pips rarity={rarity} />}
    </>
  )
}

/** A card or slot in its tier frame (skills, items, titles, talents). */
export function RarityFrame({
  rarity,
  children,
  className,
  title,
}: {
  rarity: Rarity
  children: ReactNode
  className?: string
  title?: string
}) {
  return (
    <div
      className={[styles.frame, styles[rarity], className].filter(Boolean).join(' ')}
      title={title}
      data-rarity={rarity}
    >
      {children}
    </div>
  )
}
