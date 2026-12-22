import { useArt } from '../ui/artStore'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

/** [ART] debug window: every picture of this life, with the prompt it was made from. */
export function ArtDebugWindow() {
  const art = useArt((s) => s.art)
  const status = useArt((s) => s.status)
  const painting = useArt((s) => s.painting)
  const error = useArt((s) => s.error)
  const retry = useArt((s) => s.retry)
  return (
    <SystemWindow title="ART">
      <p className={styles.note}>
        Status: {status}
        {painting ? ` (${painting.key})` : ''}
      </p>
      {error && (
        <p className={styles.error}>
          {error}{' '}
          <button className={styles.button} onClick={() => void retry()}>
            Retry
          </button>
        </p>
      )}
      {art.length === 0 && <p className={styles.note}>No pictures for this life.</p>}
      {art.map((a) => (
        <details key={a.id}>
          <summary>
            {a.key} · age {a.ageYears} · {Math.round(a.url.length / 1024)} kB
          </summary>
          <img src={a.url} alt={a.key} style={{ maxWidth: '100%' }} />
          <p className={styles.mono}>{a.prompt}</p>
        </details>
      ))}
    </SystemWindow>
  )
}
