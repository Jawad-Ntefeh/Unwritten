import { useState } from 'react'
import { ART_PROVIDER_INFO, ART_STYLES, type ArtSettings } from '../ai/art'
import { useArt } from './artStore'
import { SystemWindow } from './system/SystemWindow'
import styles from './system/controls.module.css'

const PROVIDER_NAME = { openai: 'OpenAI', google: 'Google' } as const

/**
 * [ART AI] window: provider, key, model and style. Optional: without it the
 * game shows empty frames. The key stays in this browser.
 */
export function ArtSettingsWindow() {
  const settings = useArt((s) => s.settings)
  const status = useArt((s) => s.status)
  const error = useArt((s) => s.error)
  const updateSettings = useArt((s) => s.updateSettings)
  const testConnection = useArt((s) => s.testConnection)
  const [keyDraft, setKeyDraft] = useState(settings.apiKey)
  const [test, setTest] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const info = settings.provider === 'none' ? null : ART_PROVIDER_INFO[settings.provider]

  const change = (patch: Partial<ArtSettings>) => {
    setTest(null)
    updateSettings(patch)
  }

  return (
    <SystemWindow title="ART AI">
      <div className={styles.row}>
        <label className={styles.field}>
          Provider
          <select
            value={settings.provider}
            onChange={(e) =>
              change({ provider: e.target.value as ArtSettings['provider'], model: '' })
            }
          >
            <option value="none">None (no pictures)</option>
            <option value="openai">{ART_PROVIDER_INFO.openai.label}</option>
            <option value="google">{ART_PROVIDER_INFO.google.label}</option>
          </select>
        </label>
        <label className={styles.field}>
          Style
          <select
            value={settings.style}
            onChange={(e) => change({ style: e.target.value as ArtSettings['style'] })}
          >
            {ART_STYLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {info && settings.provider !== 'none' && (
        <>
          <label className={styles.field}>
            Model (blank for {info.defaultModel})
            <input
              spellCheck={false}
              value={settings.model}
              placeholder={info.defaultModel}
              onChange={(e) => change({ model: e.target.value })}
            />
          </label>
          <label className={styles.field}>
            API key
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keyDraft}
              placeholder={info.keyHint}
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
              {testing ? 'Checking…' : 'Check key'}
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
          {status === 'error' && error && <p className={styles.error}>{error}</p>}
          <p className={styles.note}>
            Pictures are made only at key moments: the world when a life begins, a portrait in each
            chapter of life, and a last portrait for the Book of Lives (at most 7 per life).
            {`Your key stays in this browser and is sent only to ${PROVIDER_NAME[settings.provider]}; each picture is billed to your account. Checking the key is free.`}
          </p>
        </>
      )}
    </SystemWindow>
  )
}
