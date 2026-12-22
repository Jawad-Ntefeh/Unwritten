import {
  destinyOutcome,
  fallbackEnding,
  formatDate,
  journal,
  minutesPerYear,
  threadDef,
  type GameState,
} from '../engine'
import { useGame } from '../ui/gameStore'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

const STATE_LABEL = {
  Pending: 'unfolding',
  Fulfilled: 'fulfilled',
  Bent: 'bent',
  Severed: 'severed',
  Faded: 'faded',
} as const

/**
 * [JOURNAL] window: the destiny page. Shows only discovered threads and their
 * choices; defiance and fate pressure never appear here.
 */
export function JournalWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const page = journal(state)

  return (
    <SystemWindow title="JOURNAL · DESTINY">
      {state.destiny.unwritten && (
        <p className={styles.lead}>No fate holds you now. You are Unwritten.</p>
      )}
      {page.length === 0 && (
        <p className={styles.note}>The pages are blank. Your fate has not shown itself yet.</p>
      )}
      <ul className={styles.list}>
        {page.map((t) => (
          <li key={t.id}>
            <strong>{t.title}</strong> <span className={styles.note}>({STATE_LABEL[t.state]})</span>
            <br />
            <span className={styles.note}>{t.text}</span>
            {t.answered && (
              <>
                <br />
                <span className={styles.note}>You chose: {t.answered}</span>
              </>
            )}
            {t.choice && (
              <div className={styles.section}>
                <p>{t.choice.prompt}</p>
                <div className={styles.buttons}>
                  {t.choice.options.map((o) => (
                    <button
                      key={o.id}
                      className={styles.button}
                      disabled={busy || !state.life.alive}
                      onClick={() =>
                        void dispatch({ type: 'fate/choose', threadId: t.id, optionId: o.id })
                      }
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
    </SystemWindow>
  )
}

/** Developer view of the hidden destiny. Only in the #debug panel, never in the game UI. */
export function FateInspector({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const d = state.destiny
  const cal = state.world.calendar
  const ageAt = (t: number) => Math.floor((t - state.life.birthTime) / minutesPerYear(cal))
  const outcome = destinyOutcome(state)

  return (
    <details className={styles.section}>
      <summary>Hidden fate (debug only, never shown in the game)</summary>
      <p className={styles.mono}>
        defiance {d.defiance} · stage {d.stage}
        {d.unwritten ? ' · UNWRITTEN' : ''} · pattern{' '}
        {Object.entries(d.pattern)
          .map(([k, v]) => `${k}×${v}`)
          .join(', ') || 'none'}
      </p>
      <div className={styles.buttons}>
        {[-10, 10, 25].map((n) => (
          <button
            key={n}
            className={styles.button}
            disabled={busy || !state.life.alive}
            onClick={() => void dispatch({ type: 'debug/defiance', amount: n })}
          >
            Defiance {n > 0 ? `+${n}` : n}
          </button>
        ))}
      </div>
      <ul className={styles.list}>
        {d.threads.map((t) => (
          <li key={t.defId}>
            {threadDef(state, t.defId).title}: {t.state}
            {t.discovered ? '' : ' (hidden)'}
            {t.choice ? ` · choice ${t.choice}` : ''}
            <br />
            <span className={styles.note}>
              ages {ageAt(t.opensAt)}-{ageAt(t.closesAt)} (opens {formatDate(t.opensAt, cal)}) ·{' '}
              {JSON.stringify(t.condition)}
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        Ending so far: {outcome.type}. {fallbackEnding(state, 'This soul')}
      </p>
    </details>
  )
}
