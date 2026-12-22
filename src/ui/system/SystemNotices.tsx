import { AnimatePresence, m } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../gameStore'
import { RarityText } from './RarityText'
import { systemNotices, type Notice } from './notices'
import styles from './SystemNotices.module.css'

const SHOW_MS = 4500
const SHOW_MAJOR_MS = 7000

/**
 * Pop-up System windows for what the last action brought: titles, skills,
 * awakenings, fate, rare finds, death. Click to dismiss. Purely visual.
 */
export function SystemNotices() {
  const entries = useGame((s) => s.lastEntries)
  const runId = useGame((s) => s.state?.runId ?? null)
  const [shown, setShown] = useState<(Notice & { key: string })[]>([])
  const seen = useRef<Set<string>>(new Set())
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  useEffect(() => {
    if (!runId) return
    const fresh = systemNotices(entries)
      .map((n) => ({ ...n, key: `${runId}:${n.seq}` }))
      .filter((n) => !seen.current.has(n.key))
    if (fresh.length === 0) return
    for (const n of fresh) seen.current.add(n.key)
    // Shown on the next tick, so the state change stays out of the effect body.
    later(() => setShown((list) => [...list, ...fresh].slice(-6)), 0)
    for (const n of fresh) {
      later(
        () => setShown((list) => list.filter((x) => x.key !== n.key)),
        n.major ? SHOW_MAJOR_MS : SHOW_MS,
      )
    }
  }, [entries, runId])

  return (
    <div className={styles.stack} aria-live="polite">
      <AnimatePresence initial={false}>
        {shown.map((n) => (
          <m.button
            key={n.key}
            className={`${styles.notice} ${n.major ? styles.major : ''} ${n.rarity ? styles[n.rarity] : ''}`}
            initial={{ opacity: 0, y: -16, scaleY: 0.4 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, scaleY: 0.2, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={() => setShown((list) => list.filter((x) => x.key !== n.key))}
          >
            <span className={styles.header}>
              [{n.rarity ? <RarityText rarity={n.rarity}>{n.header}</RarityText> : n.header}]
            </span>
            <span className={styles.body}>{n.body}</span>
          </m.button>
        ))}
      </AnimatePresence>
    </div>
  )
}
