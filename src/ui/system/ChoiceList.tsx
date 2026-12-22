import type { ReactNode } from 'react'
import { sfx } from '../useGameAudio'
import styles from './ChoiceList.module.css'

export interface Choice {
  key: string
  label: ReactNode
  /** Quiet text on the right: time, cost, odds. */
  meta?: ReactNode
  onSelect: () => void
  disabled?: boolean
  /** A plain-text name for screen readers when the label is not plain text. */
  title?: string
  /** Fracture: a faint monochrome shimmer on choices that turn from fate. */
  offFate?: boolean
}

/**
 * The choice list (docs/ART_BIBLE.md, Components): full-width rows, each
 * with an index number, the text, and quiet metadata on the right; an
 * accent edge on hover and focus.
 */
export function ChoiceList({ choices, start = 1 }: { choices: Choice[]; start?: number }) {
  return (
    <ol className={styles.list} start={start}>
      {choices.map((ch, i) => (
        <li key={ch.key}>
          <button
            className={`${styles.row} ${ch.offFate ? styles.offFate : ''}`}
            disabled={ch.disabled}
            onClick={() => {
              sfx({ type: 'select' })
              ch.onSelect()
            }}
            onPointerEnter={() => !ch.disabled && sfx({ type: 'hover' })}
            onFocus={() => sfx({ type: 'hover' })}
            title={ch.title}
          >
            <span className={styles.index} aria-hidden="true">
              {start + i}
            </span>
            <span className={styles.text}>{ch.label}</span>
            {ch.meta !== undefined && <span className={styles.meta}>{ch.meta}</span>}
          </button>
        </li>
      ))}
    </ol>
  )
}
