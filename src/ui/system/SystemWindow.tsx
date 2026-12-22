import { m } from 'framer-motion'
import type { ReactNode } from 'react'
import styles from './SystemWindow.module.css'

interface SystemWindowProps {
  /** Shown in brackets, e.g. "STATUS" renders as [STATUS]. */
  title: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}

/**
 * Manhwa-style System window: dark translucent panel, thin glowing edge,
 * bracketed header. It opens like a System screen: a line of light that
 * unfolds into the panel.
 */
export function SystemWindow({ title, children, actions, className }: SystemWindowProps) {
  return (
    <m.section
      className={[styles.window, className].filter(Boolean).join(' ')}
      initial={{ opacity: 0, scaleY: 0.04 }}
      animate={{ opacity: 1, scaleY: 1 }}
      transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ transformOrigin: 'top center' }}
    >
      <header className={styles.header}>
        <h2 className={styles.title}>[{title}]</h2>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </m.section>
  )
}
