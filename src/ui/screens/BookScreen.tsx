import { useEffect } from 'react'
import type { LifeRecord } from '../../engine'
import { useGame } from '../gameStore'
import { RarityText } from '../system/RarityText'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { Portrait } from '../art/Portrait'
import styles from './Screens.module.css'

const THREAD_WORD = {
  Pending: 'never came to pass',
  Fulfilled: 'fulfilled',
  Bent: 'bent',
  Severed: 'severed',
  Faded: 'slipped past',
} as const

/** The facts of one life, as the Book of Lives keeps them. */
export function LifeFacts({ record }: { record: LifeRecord }) {
  return (
    <dl className={c.facts}>
      <dt>World</dt>
      <dd>
        {record.world.name} <span className={c.note}>({record.world.genre})</span>
      </dd>
      <dt>Born as</dt>
      <dd>{record.role}</dd>
      <dt>Talent</dt>
      <dd>
        <RarityText rarity={record.talent.rarity}>{record.talent.name}</RarityText>
      </dd>
      <dt>Lived</dt>
      <dd>
        {record.born} to {record.died}
      </dd>
      <dt>Died</dt>
      <dd>
        at {record.ageAtDeath}, {record.causeOfDeath}
      </dd>
      <dt>Destiny</dt>
      <dd>{record.endingType}</dd>
      <dt>Threads</dt>
      <dd>
        {record.threads.length === 0
          ? 'none found'
          : record.threads.map((t) => `${t.title} (${THREAD_WORD[t.state]})`).join(' · ')}
        {record.unfoundThreads > 0 && (
          <span className={c.note}> · {record.unfoundThreads} never found</span>
        )}
      </dd>
      <dt>Rarest find</dt>
      <dd>
        {record.rarestFind ? (
          <RarityText rarity={record.rarestFind.rarity}>{record.rarestFind.label}</RarityText>
        ) : (
          'nothing of note'
        )}
      </dd>
      {record.titles.length > 0 && (
        <>
          <dt>Titles</dt>
          <dd>{record.titles.join(', ')}</dd>
        </>
      )}
    </dl>
  )
}

/** Every finished life, newest first: on its own screen and in the journal. */
export function BookEntries() {
  const book = useGame((s) => s.book)
  const loadBook = useGame((s) => s.loadBook)
  useEffect(() => {
    void loadBook()
  }, [loadBook])

  return (
    <>
      {book.length === 0 && <p className={c.note}>No life has been written here yet.</p>}
      <ol className={styles.book}>
        {book.map((e) => (
          <li key={e.id ?? e.runId} className={styles.entry}>
            <div className={styles.entryHead}>
              <Portrait url={e.portrait} size="medium" label={`Portrait: ${e.ending.title}`} />
              <div>
                <h3 className={styles.entryTitle}>{e.ending.title}</h3>
                <p className={styles.epitaph}>“{e.ending.epitaph}”</p>
              </div>
            </div>
            <details>
              <summary className={c.note}>The ending</summary>
              <p className={styles.endingText}>{e.ending.text}</p>
            </details>
            <LifeFacts record={e} />
            <p className={c.note}>Closed {new Date(e.endedAt).toLocaleDateString()}</p>
          </li>
        ))}
      </ol>
    </>
  )
}

/** Read-only memorial of every finished life. */
export function BookScreen({ onBack }: { onBack: () => void }) {
  return (
    <main className={styles.page}>
      <SystemWindow
        title="BOOK OF LIVES"
        actions={
          <button className={c.button} onClick={onBack}>
            Back
          </button>
        }
      >
        <BookEntries />
      </SystemWindow>
    </main>
  )
}
