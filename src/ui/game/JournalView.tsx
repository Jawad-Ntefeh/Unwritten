import { journal, type GameState } from '../../engine'
import c from '../system/controls.module.css'
import { useAct } from './useAct'
import { feeling } from './words'

const STATE_LABEL = {
  Pending: 'unfolding',
  Fulfilled: 'fulfilled',
  Bent: 'bent',
  Severed: 'severed',
  Faded: 'faded',
} as const

/**
 * The destiny page: only threads the player has discovered. Defiance and
 * fate pressure never appear here.
 */
export function DestinyPage({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const page = journal(state)
  return (
    <>
      {state.destiny.unwritten && (
        <p className={c.callout}>No fate holds you now. You are Unwritten.</p>
      )}
      {page.length === 0 && (
        <p className={c.note}>The pages are blank. Your fate has not shown itself yet.</p>
      )}
      <ul className={c.plain}>
        {page.map((t) => (
          <li key={t.id}>
            <strong>{t.title}</strong> <span className={c.note}>({STATE_LABEL[t.state]})</span>
            <div className={c.note}>{t.text}</div>
            {t.answered && <div className={c.note}>You chose: {t.answered}</div>}
            {t.choice && (
              <div className={c.callout}>
                <p className={c.lead}>{t.choice.prompt}</p>
                <div className={c.buttons}>
                  {t.choice.options.map((o) => (
                    <button
                      key={o.id}
                      className={c.button}
                      disabled={busy || !state.life.alive}
                      onClick={() => act({ type: 'fate/choose', threadId: t.id, optionId: o.id })}
                    >
                      {o.text}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/** People the player has met, and the factions they know of. */
export function PeoplePage({ state }: { state: GameState }) {
  const { world } = state
  const met = state.npcs.filter((n) => n.metAt !== null)
  const place = (id: string) => world.locations.find((l) => l.id === id)?.name ?? id
  return (
    <>
      <h3 className={c.heading}>Factions</h3>
      <ul className={c.plain}>
        {world.factions.map((f) => {
          const rep = state.reputation[f.id] ?? 0
          return (
            <li key={f.id} title={f.description}>
              <strong>{f.name}</strong>{' '}
              <span className={c.note}>
                {rep >= 50
                  ? 'honoured'
                  : rep >= 15
                    ? 'well regarded'
                    : rep > -15
                      ? 'unknown to them'
                      : rep > -50
                        ? 'distrusted'
                        : 'hated'}
              </span>
            </li>
          )
        })}
      </ul>
      <div className={c.section}>
        <h3 className={c.heading}>People you know</h3>
        {met.length === 0 && <p className={c.note}>You have met no one yet.</p>}
        <ul className={c.plain}>
          {met.map((n) => (
            <li key={n.id}>
              <strong>{n.name}</strong>, {n.role}
              {state.companions.includes(n.id) && <span className={c.badge}>companion</span>}
              <div className={c.note}>
                {n.alive
                  ? `${feeling(n.disposition)} · last seen in ${place(n.locationId)}`
                  : 'dead'}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
