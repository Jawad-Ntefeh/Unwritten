import { AnimatePresence, m } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../gameStore'
import { FateContext, fateLevel } from './fate/fate'
import { useReducedMotion } from '../theme/display'
import { GlitchText } from './fate/GlitchText'
import { RISE_MS } from './motion'
import { chimeFor, systemNotices, type Notice } from './notices'
import { Pips, RarityText } from './RarityText'
import { Reveal } from './Reveal'
import { sfx } from '../useGameAudio'
import { fxPreview, useFxPreview } from './fxPreview'
import styles from './SystemNotices.module.css'

/** Every notice holds for 1.5 seconds, then fades (docs/ART_BIBLE.md, Components). */
export const HOLD_MS = 1500
/** At most this many toasts for one moment; the story feed keeps every line. */
export const MAX_TOASTS = 3
/** Omens: now and then, half a second of static before a notice. */
const STATIC_MS = 500
const FATE_HEADERS = new Set(['DESTINY', 'FATE', 'OMEN', 'SEVERANCE'])

type Shown = Notice & { key: string; static: boolean }

/**
 * System notifications: "[HEADER] Message - Tier", sliding in from the
 * top, held 1.5s, then fading. Click to dismiss. A new moment clears the
 * last one's toasts, so they never pile over the story. Epic and up are revealed in
 * the centre instead (Reveal). Purely visual.
 */
export function SystemNotices() {
  const entries = useGame((s) => s.lastEntries)
  const state = useGame((s) => s.state)
  const runId = state?.runId ?? null
  const previewLevel = useFxPreview((s) => s.fateLevel)
  const previews = useFxPreview((s) => s.notices)
  const level = previewLevel ?? fateLevel(state)
  const reduced = useReducedMotion()
  const [shown, setShown] = useState<Shown[]>([])
  const [reveals, setReveals] = useState<(Notice & { key: string })[]>([])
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
    const fresh = [
      ...systemNotices(entries),
      ...(previews.length ? fxPreview.getState().take() : []),
    ]
      .map((n) => ({ ...n, key: `${runId}:${n.seq}` }))
      .filter((n) => !seen.current.has(n.key))
    if (fresh.length === 0) return
    for (const n of fresh) seen.current.add(n.key)
    // The loudest few: rarity first, then the major headers, in story order.
    const toasts = fresh
      .filter((n) => n.show === 'notice')
      .map((n, i) => ({ n, i, rank: (n.rarity ? 2 : 0) + (n.major ? 1 : 0) }))
      .sort((a, b) => b.rank - a.rank || a.i - b.i)
      .slice(0, MAX_TOASTS)
      .sort((a, b) => a.i - b.i)
      .map((x) => x.n)
    const big = fresh.filter((n) => n.show === 'reveal')
    // Omens: an occasional half second of static before a notice.
    const withStatic = level >= 1 && level <= 3 && !reduced && Math.random() < 0.35
    later(() => {
      setShown((list) =>
        toasts.length ? toasts.map((n, i) => ({ ...n, static: withStatic && i === 0 })) : list,
      )
      if (big.length) setReveals((list) => [...list, ...big])
      if (toasts.length && withStatic) sfx({ type: 'fate', stage: 'Omens' })
    }, 0)
    // The notification chime (a Rare find has its own, brighter one; an Uncommon a soft tick).
    if (toasts.length) later(() => sfx(chimeFor(toasts)), withStatic ? STATIC_MS : 0)
    for (const n of toasts) {
      if (withStatic) {
        later(
          () =>
            setShown((list) => list.map((x) => (x.key === n.key ? { ...x, static: false } : x))),
          STATIC_MS,
        )
      }
      later(
        () => setShown((list) => list.filter((x) => x.key !== n.key)),
        HOLD_MS + RISE_MS + (withStatic ? STATIC_MS : 0),
      )
    }
  }, [entries, previews, runId, level, reduced])

  return (
    <FateContext.Provider value={{ level, reduced }}>
      <div className={styles.stack} aria-live="polite">
        <AnimatePresence initial={false}>
          {shown.map((n) => (
            <m.button
              key={n.key}
              className={[
                styles.notice,
                n.major ? styles.major : '',
                n.rarity ? styles[n.rarity] : '',
                FATE_HEADERS.has(n.header) ? styles.fate : '',
                n.static ? styles.static : '',
              ].join(' ')}
              initial={{ opacity: 0, y: -24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: RISE_MS / 1000 } }}
              transition={{ duration: RISE_MS / 1000, ease: [0.2, 0.8, 0.2, 1] }}
              onClick={() => setShown((list) => list.filter((x) => x.key !== n.key))}
            >
              <span className={styles.header}>
                <GlitchText text={`[${n.header}]`} />
              </span>{' '}
              <span className={styles.body}>{n.body}</span>
              {n.rarity && (
                <span className={styles.tier}>
                  {' - '}
                  <RarityText rarity={n.rarity} pips={false} />
                  <Pips rarity={n.rarity} />
                </span>
              )}
            </m.button>
          ))}
        </AnimatePresence>
      </div>
      {reveals[0] && (
        <Reveal
          key={reveals[0].key}
          notice={reveals[0]}
          reduced={reduced}
          onDone={() => setReveals((list) => list.slice(1))}
        />
      )}
    </FateContext.Provider>
  )
}
