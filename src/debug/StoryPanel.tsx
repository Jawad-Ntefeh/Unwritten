import { useState } from 'react'
import {
  aiEnabled,
  CLAUDE_MODELS,
  fallbackBible,
  STORY_TONES,
  templatedEnding,
  type AiSettings,
  type StoryStep,
} from '../ai'
import { formatDate, type GameState } from '../engine'
import { useStory } from '../ui/storyStore'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

const STEP_TEXT: Readonly<Record<StoryStep, string>> = {
  bible: 'Writing the World Bible…',
  summary: 'Summarising the story so far…',
  passage: 'Writing…',
  ending: 'Forging the ending…',
}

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

/** [CHRONICLE] window: the World Bible, the story passages and the forged ending. */
export function ChronicleWindow({ state }: { state: GameState }) {
  const settings = useStory((s) => s.settings)
  const status = useStory((s) => s.status)
  const step = useStory((s) => s.step)
  const error = useStory((s) => s.error)
  const paused = useStory((s) => s.paused)
  const retry = useStory((s) => s.retry)
  const runId = useStory((s) => s.runId)
  const storedBible = useStory((s) => s.bible)
  const passages = useStory((s) => s.passages)
  const storedEnding = useStory((s) => s.ending)
  const summary = useStory((s) => s.summary)
  const current = runId === state.runId
  const bible = (current && storedBible) || fallbackBible(state.world)
  const ending = current && storedEnding ? storedEnding : null
  const cal = state.world.calendar
  const ai = aiEnabled(settings)

  return (
    <SystemWindow title="CHRONICLE">
      <p className={styles.note}>
        {!ai && 'Story AI off: the life log tells the story in templated text.'}
        {ai && status === 'writing' && (step ? STEP_TEXT[step] : 'Writing…')}
        {ai && status === 'idle' && 'The story is up to date.'}
        {ai && status === 'off' && 'Story AI off.'}
      </p>
      {ai && status === 'error' && (
        <div className={styles.section}>
          <p className={styles.error}>
            {error} {paused ? 'Story requests are paused until the key changes.' : ''} Play goes on
            with templated text.
          </p>
          <button className={styles.button} onClick={() => void retry()}>
            Retry
          </button>
        </div>
      )}

      {!state.life.alive && (
        <div className={styles.section}>
          <h3>{ending ? ending.title : templatedEnding(state, settings.tone).title}</h3>
          <p>{ending ? ending.ending : templatedEnding(state, settings.tone).ending}</p>
          <p className={styles.lead}>
            “{ending ? ending.epitaph : templatedEnding(state, settings.tone).epitaph}”
          </p>
          {!ending && <p className={styles.note}>Templated ending.</p>}
        </div>
      )}

      <div className={styles.section}>
        <h3>Story ({passages.length && current ? passages.length : 0} passages, newest first)</h3>
        {(!current || passages.length === 0) && (
          <p className={styles.note}>No passages yet. They are written at turning points.</p>
        )}
        <ol className={styles.log} reversed>
          {current &&
            passages
              .slice()
              .reverse()
              .map((p) => (
                <li key={p.id}>
                  <span className={styles.logMeta}>{formatDate(p.at, cal)}</span>
                  {p.data.text}
                </li>
              ))}
        </ol>
      </div>

      <details className={styles.section}>
        <summary>World Bible{current && storedBible ? '' : ' (templated)'}</summary>
        <p>{bible.premise}</p>
        {bible.history && <p className={styles.note}>{bible.history}</p>}
        <ul className={styles.list}>
          {state.world.regions.map((r) => (
            <li key={r.id}>
              <strong>{r.name}</strong>: {bible.regions[r.id] ?? r.description}
            </li>
          ))}
          {state.world.factions.map((f) => (
            <li key={f.id}>
              <strong>{f.name}</strong>: {bible.factions[f.id] ?? f.description}
            </li>
          ))}
        </ul>
        {bible.voice && <p className={styles.note}>Voice: {bible.voice}</p>}
      </details>

      {current && summary && (
        <details className={styles.section}>
          <summary>Rolling summary (sent with each request)</summary>
          <p className={styles.note}>{summary}</p>
        </details>
      )}
    </SystemWindow>
  )
}
