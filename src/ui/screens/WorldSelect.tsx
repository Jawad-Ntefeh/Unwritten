import { useMemo, useState, type CSSProperties } from 'react'
import { genreLook } from '../../content/genreLooks'
import { getGameStore, newSeed, useGame } from '../gameStore'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { makeOffers } from '../worldOffers'
import styles from './Screens.module.css'

/** Choose 1 of 3 generated worlds. The choice is final: the life begins at once. */
export function WorldSelect({ onBack, onStarted }: { onBack: () => void; onStarted: () => void }) {
  const [base, setBase] = useState(newSeed)
  const offers = useMemo(() => makeOffers(base), [base])
  const startRun = useGame((s) => s.startRun)
  const busy = useGame((s) => s.busy)
  const error = useGame((s) => s.error)

  const choose = async (index: number) => {
    const offer = offers[index]!
    await startRun({ seed: offer.seed, world: offer.world })
    if (getGameStore().getState().status === 'active') onStarted()
  }

  return (
    <main className={styles.page}>
      <SystemWindow
        title="CHOOSE A WORLD"
        actions={
          <button className={c.button} onClick={onBack}>
            Back
          </button>
        }
      >
        <p className={c.lead}>
          Three worlds wait for a soul. Choose one and you are born there, at the very start of a
          life. There is no going back.
        </p>
        {error && <p className={c.error}>{error}</p>}
        <div className={styles.offers}>
          {offers.map((o, i) => (
            <article
              key={o.seed}
              className={styles.offer}
              // Each world shows in its own light (docs/ART_BIBLE.md, Genres).
              style={{ '--offer-accent': genreLook(o.world.genre).accent } as CSSProperties}
            >
              <h3 className={styles.offerTitle}>{o.world.name}</h3>
              <p className={c.note}>
                {genreLook(o.world.genre).name} ({o.genre.genre}) · {o.world.regions.length} regions
                · {o.world.factions.length} factions · people live about {o.world.lifespanYears}{' '}
                years
              </p>
              <dl className={c.facts}>
                <dt>Born as</dt>
                <dd>
                  {o.origin.name}
                  <div className={c.note}>{o.origin.description}</div>
                </dd>
                <dt>Born in</dt>
                <dd>{o.birthplace}</dd>
                <dt>Year</dt>
                <dd>
                  {o.world.calendar.yearLabel} {o.world.startYear}
                </dd>
                <dt>Powers</dt>
                <dd>{o.world.factions.map((f) => f.name).join(', ')}</dd>
              </dl>
              <button
                className={`${c.button} ${c.primary}`}
                disabled={busy}
                onClick={() => void choose(i)}
              >
                Be born here
              </button>
            </article>
          ))}
        </div>
        <div className={c.section}>
          <button className={c.button} disabled={busy} onClick={() => setBase(newSeed())}>
            Show three other worlds
          </button>
        </div>
      </SystemWindow>
    </main>
  )
}
