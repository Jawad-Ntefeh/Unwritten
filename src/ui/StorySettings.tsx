import { useState } from 'react'
import { CLAUDE_MODELS, STORY_TONES, type AiSettings } from '../ai'
import { useStory } from './storyStore'
import { SystemWindow } from './system/SystemWindow'
import styles from './system/controls.module.css'

/**
 * [STORY AI] window: provider, key, model and tone. The key stays in this
 * browser; requests go straight from here to the provider.
 */
export function StorySettingsWindow() {
  const settings = useStory((s) => s.settings)
  const updateSettings = useStory((s) => s.updateSettings)
  const testConnection = useStory((s) => s.testConnection)
  const [keyDraft, setKeyDraft] = useState(settings.apiKey)
  const [test, setTest] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)

  const change = (patch: Partial<AiSettings>) => {
    setTest(null)
    updateSettings(patch)
  }

  return (
    <SystemWindow title="STORY AI">
      <div className={styles.row}>
        <label className={styles.field}>
          Provider
          <select
            value={settings.provider}
            onChange={(e) => change({ provider: e.target.value as AiSettings['provider'] })}
          >
            <option value="none">None (templated text)</option>
            <option value="anthropic">Anthropic Claude</option>
          </select>
        </label>
        <label className={styles.field}>
          Story tone
          <select
            value={settings.tone}
            onChange={(e) => change({ tone: e.target.value as AiSettings['tone'] })}
          >
            {STORY_TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {settings.provider === 'anthropic' && (
        <>
          <label className={styles.field}>
            Model
            <select value={settings.model} onChange={(e) => change({ model: e.target.value })}>
              {CLAUDE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            API key
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keyDraft}
              placeholder="sk-ant-…"
              onChange={(e) => setKeyDraft(e.target.value)}
              onBlur={() => keyDraft !== settings.apiKey && change({ apiKey: keyDraft.trim() })}
            />
          </label>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={settings.rememberKey}
              onChange={(e) => change({ rememberKey: e.target.checked })}
            />
            Remember the key on this device
          </label>
          <div className={styles.buttons}>
            <button
              className={styles.button}
              disabled={testing || keyDraft.trim() === ''}
              onClick={() => {
                if (keyDraft !== settings.apiKey) change({ apiKey: keyDraft.trim() })
                setTesting(true)
                void testConnection()
                  .then(setTest)
                  .finally(() => setTesting(false))
              }}
            >
              {testing ? 'Testing…' : 'Test connection'}
            </button>
            {settings.apiKey && (
              <button
                className={`${styles.button} ${styles.danger}`}
                onClick={() => {
                  setKeyDraft('')
                  change({ apiKey: '', rememberKey: false })
                }}
              >
                Forget key
              </button>
            )}
          </div>
          {test && (
            <p className={test.startsWith('Connected') ? styles.pass : styles.error}>{test}</p>
          )}
          <p className={styles.note}>
            Your key stays in this browser and is sent only to Anthropic, with each story request.
            Without “remember”, it is forgotten when this tab closes. Requests are billed to your
            Anthropic account.
          </p>
        </>
      )}
    </SystemWindow>
  )
}
