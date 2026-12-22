import styles from './Portrait.module.css'

/**
 * A portrait in a glowing System frame. Without art, an empty frame with a
 * silhouette: the game never needs a picture.
 */
export function Portrait({
  url,
  painting = false,
  size = 'medium',
  label,
}: {
  url: string | null
  painting?: boolean
  size?: 'small' | 'medium' | 'large'
  label?: string
}) {
  return (
    <figure className={`${styles.frame} ${styles[size]} ${painting ? styles.painting : ''}`}>
      {url ? (
        <img className={styles.image} src={url} alt={label ?? 'Portrait'} />
      ) : (
        <svg className={styles.empty} viewBox="0 0 60 80" aria-label={label ?? 'No portrait'}>
          <circle cx="30" cy="28" r="12" />
          <path d="M8 80c0-16 10-26 22-26s22 10 22 26z" />
        </svg>
      )}
      {painting && <figcaption className={styles.caption}>painting…</figcaption>}
    </figure>
  )
}

/** A wide picture of the world, shown only when there is one. */
export function WorldBanner({ url, name }: { url: string | null; name: string }) {
  if (!url) return null
  return (
    <figure className={styles.banner}>
      <img src={url} alt={`The land of ${name}`} />
    </figure>
  )
}
