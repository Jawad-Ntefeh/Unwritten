import { ART_STYLES, type ArtSettings } from '../ai/art'
import { useArt } from './artStore'
import { SlotSettingsWindow } from './SlotSettings'
import styles from './system/controls.module.css'

/**
 * [ART AI] window: the Art AI slot plus the art style. Optional: without it
 * the game shows empty frames.
 */
export function ArtSettingsWindow() {
  const settings = useArt((s) => s.settings)
  const status = useArt((s) => s.status)
  const error = useArt((s) => s.error)
  const updateSettings = useArt((s) => s.updateSettings)
  const testConnection = useArt((s) => s.testConnection)
  return (
    <SlotSettingsWindow
      slot="art"
      title="ART AI"
      settings={settings}
      update={updateSettings}
      testConnection={testConnection}
      noneLabel="None (no pictures)"
      error={status === 'error' ? error : null}
      note="Pictures are made only at key moments: the world when a life begins, a portrait in each chapter of life, and a last portrait for the Book of Lives (at most 7 per life). Each picture is billed to your account; the connection test is free."
      extra={
        <label className={styles.field}>
          Style
          <select
            value={settings.style}
            onChange={(e) => updateSettings({ style: e.target.value as ArtSettings['style'] })}
          >
            {ART_STYLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      }
    />
  )
}
