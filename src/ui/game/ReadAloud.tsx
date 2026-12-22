import type { NarrationItem } from '../../audio'
import { useAudio } from '../audioStore'
import styles from './StoryFeed.module.css'

/**
 * A play button by a story passage (docs/ART_BIBLE.md, Audio, Narration).
 * Shown only while narration is on; pressing it again while it reads stops it.
 * It takes a NarrationItem, so System text can never reach it.
 */
export function ReadAloud({ item }: { item: NarrationItem | null }) {
  const mode = useAudio((s) => s.settings.narration.mode)
  const narrator = useAudio((s) => s.narrator)
  const speak = useAudio((s) => s.speak)
  const stop = useAudio((s) => s.stopReading)
  if (!item || mode === 'off') return null
  const active = narrator.current === item.id
  const label = active
    ? narrator.status === 'loading'
      ? 'Preparing…'
      : 'Stop reading'
    : 'Read aloud'
  return (
    <button
      className={styles.read}
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={() => (active ? stop() : speak(item))}
    >
      {active ? (narrator.status === 'loading' ? '…' : '■') : '▶'}
    </button>
  )
}
