import type { ArtFormat } from '../../ai/art'
import styles from './Portrait.module.css'

/**
 * Illustrations (docs/ART_BIBLE.md, Rules): every picture sits inside a thin
 * accent edge, in its format's exact ratio (cropped, never stretched).
 * - painting: a styled placeholder, the genre gradient with a soft System pulse;
 * - no art key: an empty frame, so the screen still looks complete;
 * - failed: nothing at all, a clean text-only layout.
 */
export type ArtState = 'ready' | 'painting' | 'empty' | 'failed'

const RATIO: Readonly<Record<ArtFormat, string>> = {
  wide: '1344 / 768',
  tall: '832 / 1216',
  square: '1 / 1',
  icon: '1 / 1',
}

export function Illustration({
  url,
  state,
  format,
  label,
  className,
  silhouette = false,
}: {
  url: string | null
  state: ArtState
  format: ArtFormat
  label: string
  className?: string
  silhouette?: boolean
}) {
  if (!url && state === 'failed') return null
  const shown = url ? 'ready' : state
  return (
    <figure
      className={[styles.frame, styles[shown], className].filter(Boolean).join(' ')}
      style={{ aspectRatio: RATIO[format] }}
      aria-busy={shown === 'painting'}
    >
      {url ? (
        <img className={styles.image} src={url} alt={label} />
      ) : (
        <>
          {silhouette && (
            <svg className={styles.silhouette} viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="22" r="10" />
              <path d="M10 60c0-14 9-22 20-22s20 8 20 22z" />
            </svg>
          )}
          <span className={styles.srOnly}>{label}</span>
        </>
      )}
      {shown === 'painting' && <figcaption className={styles.caption}>[PAINTING]</figcaption>}
    </figure>
  )
}

/** The player's portrait (1:1). */
export function Portrait({
  url,
  painting = false,
  failed = false,
  size = 'medium',
  label,
}: {
  url: string | null
  painting?: boolean
  failed?: boolean
  size?: 'small' | 'medium' | 'large'
  label?: string
}) {
  return (
    <Illustration
      url={url}
      state={painting ? 'painting' : failed ? 'failed' : 'empty'}
      format="square"
      label={label ?? (url ? 'Portrait' : 'No portrait yet')}
      className={styles[size]}
      silhouette
    />
  )
}

/** The world reveal (16:9), above the story. */
export function WorldBanner({
  url,
  name,
  painting = false,
  failed = false,
}: {
  url: string | null
  name: string
  painting?: boolean
  failed?: boolean
}) {
  return (
    <Illustration
      url={url}
      state={painting ? 'painting' : failed ? 'failed' : 'empty'}
      format="wide"
      label={`The land of ${name}`}
      className={styles.banner}
    />
  )
}
