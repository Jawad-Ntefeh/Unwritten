import { m } from 'framer-motion'
import type { ReactNode } from 'react'
import { GlitchText } from './fate/GlitchText'
import { RISE } from './motion'
import styles from './SystemWindow.module.css'

interface SystemWindowProps {
  /** Shown in brackets, e.g. "STATUS" renders as [STATUS]. */
  title: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}

/**
 * Manhwa-style System window (docs/ART_BIBLE.md): dark translucent panel
 * with an 8px blur, a 1px accent edge with a soft glow, a bracketed
 * Rajdhani header. It enters with the one motion rule: fade and rise 8px
 * over 180ms. Its header is where fate glitches show.
 */
export function SystemWindow({ title, children, actions, className }: SystemWindowProps) {
  return (
    <m.section className={[styles.window, className].filter(Boolean).join(' ')} {...RISE}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          <GlitchText text={`[${title}]`} ghost />
        </h2>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </m.section>
  )
}
