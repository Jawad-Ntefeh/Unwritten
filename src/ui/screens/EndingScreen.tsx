import { useState } from 'react'
import { aiEnabled, templatedEnding } from '../../ai'
import { lifeRecord, type GameState } from '../../engine'
import { useGame } from '../gameStore'
import { useStory } from '../storyStore'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { LifeFacts } from './BookScreen'
import { Portrait } from '../art/Portrait'
import { useLifeArt } from '../art/useLifeArt'
import { ReadAloud } from '../game/ReadAloud'
import { endingItem } from '../../audio'
import styles from './Screens.module.css'

/**
 * The end of a life. With the Story AI on, waits for the forged ending (the
 * player can take the plain one instead); then the life goes into the Book.
 */
export function EndingScreen({ state, onClosed }: { state: GameState; onClosed: () => void }) {
  const settings = useStory((s) => s.settings)
  const storyRun = useStory((s) => s.runId)
  const forged = useStory((s) => s.ending)
  const status = useStory((s) => s.status)
  const storyError = useStory((s) => s.error)
  const retry = useStory((s) => s.retry)
  const closeLife = useGame((s) => s.closeLife)
  const busy = useGame((s) => s.busy)
  const error = useGame((s) => s.error)
  const [plain, setPlain] = useState(false)
  const [skipArt, setSkipArt] = useState(false)
  const art = useLifeArt(state.runId)
  const waitingArt = art.status === 'painting' && !art.hasFinal && !skipArt

  const aiEnding = storyRun === state.runId ? forged : null
  const waiting = aiEnabled(settings) && !aiEnding && !plain
  const ending = aiEnding && !plain ? aiEnding : templatedEnding(state, settings.tone)
  const record = lifeRecord(state)

  const close = async () => {
    const ok = await closeLife(
      {
        title: ending.title,
        text: ending.ending,
        epitaph: ending.epitaph,
        source: aiEnding && !plain ? 'story-ai' : 'templated',
      },
      art.portrait,
    )
    if (ok) onClosed()
  }

  return (
    <main className={styles.page}>
      <SystemWindow title="LIFE'S END">
        <div className={styles.endingHead}>
          <Portrait
            url={art.portrait}
            painting={art.paintingFinal}
            failed={art.failed}
            size="large"
          />
        </div>
        {waiting ? (
          <>
            <p className={c.lead}>
              {status === 'error'
                ? 'The ending could not be written.'
                : 'Your ending is being written…'}
            </p>
            {storyError && <p className={c.error}>{storyError}</p>}
            <div className={c.buttons}>
              {status === 'error' && (
                <button className={c.button} onClick={() => void retry()}>
                  Try again
                </button>
              )}
              <button className={c.button} onClick={() => setPlain(true)}>
                Use the plain ending
              </button>
            </div>
          </>
        ) : (
          <article className={styles.ending}>
            <h2 className={styles.endingTitle}>
              {ending.title}
              <ReadAloud item={endingItem(state.runId, ending.title, ending.ending)} />
            </h2>
            <p className={styles.endingText}>{ending.ending}</p>
            <p className={styles.epitaph}>“{ending.epitaph}”</p>
          </article>
        )}
        <div className={c.section}>
          <LifeFacts record={record} />
        </div>
        <div className={c.section}>
          <p className={c.note}>
            Closing the book records this life in the Book of Lives and ends it for good. Nothing
            carries over to the next life.
          </p>
          {error && <p className={c.error}>{error}</p>}
          <div className={c.buttons}>
            <button
              className={`${c.button} ${c.primary}`}
              disabled={busy || waiting || waitingArt}
              onClick={() => void close()}
            >
              {waitingArt ? 'Painting the last portrait…' : 'Close the book'}
            </button>
            {waitingArt && (
              <button className={c.button} onClick={() => setSkipArt(true)}>
                Close without it
              </button>
            )}
          </div>
        </div>
      </SystemWindow>
    </main>
  )
}
