import type { ReactNode } from 'react'
import styles from './SystemWindow.module.css'

interface SystemWindowProps {
  /** Shown in brackets, e.g. "STATUS" renders as [STATUS]. */
  title: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}

/** Manhwa-style System window: dark translucent panel, thin glowing edge, bracketed header. */
export function SystemWindow({ title, children, actions, className }: SystemWindowProps) {
  return (
    <section className={[styles.window, className].filter(Boolean).join(' ')}>
      <header className={styles.header}>
        <h2 className={styles.title}>[{title}]</h2>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  )
}
