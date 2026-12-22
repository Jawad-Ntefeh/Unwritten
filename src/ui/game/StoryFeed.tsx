import { useEffect, useRef, useState } from 'react'
import { formatDate, type GameState, type LogEntry } from '../../engine'
import { useStory } from '../storyStore'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import styles from './StoryFeed.module.css'

const PAGE = 80

const KIND_CLASS: Partial<Record<LogEntry['kind'], string>> = {
  death: styles.death,
  fated: styles.fate,
  destiny: styles.fate,
  talent: styles.highlight,
  awakening: styles.highlight,
  title: styles.highlight,
  skill: styles.highlight,
  loot: styles.highlight,
  chapter: styles.chapter,
  birth: styles.chapter,
  combat: styles.combat,
  injury: styles.combat,
}

/** Day part of a formatted date ("Day 3 of Thaw, Year 1012"), without the time. */
function dayOf(at: number, state: GameState): string {
  const full = formatDate(at, state.world.calendar)
  const cut = full.lastIndexOf(', ')
  return cut > 0 ? full.slice(0, cut) : full
}

/**
 * [STORY] window: the life log, oldest at the top, newest at the bottom.
 * With the Story AI on, its passages appear as prose after the moments they tell.
 */
export function StoryFeed({ state }: { state: GameState }) {
  const storyRun = useStory((s) => s.runId)
  const allPassages = useStory((s) => s.passages)
  const status = useStory((s) => s.status)
  const passages = storyRun === state.runId ? allPassages : []
  const [shown, setShown] = useState(PAGE)
  const scroller = useRef<HTMLDivElement>(null)

  const log = state.log.filter((e) => !e.text.startsWith('[debug]'))
  const entries = log.slice(-shown)
  const firstSeq = entries[0]?.seq ?? 0
  const bySeq = new Map(passages.filter((p) => p.toSeq >= firstSeq).map((p) => [p.toSeq, p]))

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [state.log.length, passages.length])

  const days = entries.map((e) => dayOf(e.at, state))
  return (
    <SystemWindow title="STORY" className={styles.window}>
      <div ref={scroller} className={styles.scroller}>
        {log.length > entries.length && (
          <button className={c.button} onClick={() => setShown(shown + PAGE)}>
            Show earlier
          </button>
        )}
        {entries.map((e, i) => {
          const day = days[i]!
          const showDay = i === 0 || day !== days[i - 1]
          const passage = bySeq.get(e.seq)
          return (
            <div key={e.seq}>
              {showDay && <div className={styles.day}>{day}</div>}
              <p className={`${styles.line} ${KIND_CLASS[e.kind] ?? ''}`}>{e.text}</p>
              {passage && <p className={styles.passage}>{passage.data.text}</p>}
            </div>
          )
        })}
        {status === 'writing' && <p className={styles.writing}>The story is being written…</p>}
      </div>
    </SystemWindow>
  )
}
