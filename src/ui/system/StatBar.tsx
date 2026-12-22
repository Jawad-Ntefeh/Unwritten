import styles from './StatusWindow.module.css'

/** A small bar under a number. `tone` picks the colour token (never a rarity colour). */
export function StatBar({
  value,
  max,
  tone = 'accent',
}: {
  value: number
  max: number
  tone?: 'accent' | 'danger' | 'success' | 'quiet'
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value * 100) / max))) : 0
  return (
    <span className={`${styles.bar} ${styles[tone]}`} aria-hidden="true">
      <span className={styles.barFill} style={{ width: `${pct}%` }} />
    </span>
  )
}
