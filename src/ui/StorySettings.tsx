import { STORY_TONES, type AiSettings } from '../ai'
import { useStory } from './storyStore'
import { SlotSettingsWindow } from './SlotSettings'
import styles from './system/controls.module.css'

/** [STORY AI] window: the Story AI slot plus the story tone. */
export function StorySettingsWindow() {
  const settings = useStory((s) => s.settings)
  const updateSettings = useStory((s) => s.updateSettings)
  const testConnection = useStory((s) => s.testConnection)
  const status = useStory((s) => s.status)
  const error = useStory((s) => s.error)
  return (
    <SlotSettingsWindow
      slot="story"
      title="STORY AI"
      settings={settings}
      update={updateSettings}
      testConnection={testConnection}
      noneLabel="None (templated text)"
      error={status === 'error' ? error : null}
      note="Each story request is billed to your account with the provider."
      extra={
        <label className={styles.field}>
          Story tone
          <select
            value={settings.tone}
            onChange={(e) => updateSettings({ tone: e.target.value as AiSettings['tone'] })}
          >
            {STORY_TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      }
    />
  )
}
