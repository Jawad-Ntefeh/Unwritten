import { RARITIES } from '../engine'
import type { FateLevel } from '../ui/system/fate/fate'
import { fxPreview, useFxPreview } from '../ui/system/fxPreview'
import styles from './DebugPanel.module.css'

const LEVELS: [FateLevel | null, string][] = [
  [null, 'Life'],
  [0, 'None'],
  [1, 'Omens'],
  [2, 'Correction'],
  [3, 'Fracture'],
  [4, 'Unwritten'],
]

/**
 * Previews of the System's effects (docs/ART_BIBLE.md): every rarity reveal,
 * each fate pressure stage's glitches and the Severance event. Visual only;
 * the life and its save are never touched.
 */
export function EffectsPanel() {
  const level = useFxPreview((s) => s.fateLevel)
  const { setFateLevel, playSeverance, showTier } = fxPreview.getState()
  return (
    <details className={styles.section}>
      <summary>Effects preview (visual only)</summary>
      <p className={styles.note}>Rarity reveal (open a life first):</p>
      <div className={styles.buttons}>
        {RARITIES.filter((r) => r !== 'Common' && r !== 'Uncommon').map((r) => (
          <button key={r} className={styles.button} onClick={() => showTier(r)}>
            {r}
          </button>
        ))}
      </div>
      <p className={styles.note}>Fate glitches shown (Life = the real stage):</p>
      <div className={styles.buttons}>
        {LEVELS.map(([l, label]) => (
          <button
            key={label}
            className={styles.button}
            aria-pressed={level === l}
            onClick={() => setFateLevel(l)}
          >
            {level === l ? `[${label}]` : label}
          </button>
        ))}
        <button className={styles.button} onClick={playSeverance}>
          Play Severance
        </button>
      </div>
    </details>
  )
}
