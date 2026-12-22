import { seasonsPerYear, type Action, type GameState } from '../../engine'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

/** The three speeds of time: scene, daily, and the time skip. */
export function TimeActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const year = seasonsPerYear(state.world.calendar)
  const groups: { title: string; note: string; buttons: [string, Action][] }[] = [
    {
      title: 'Scene',
      note: 'Minutes pass.',
      buttons: [
        ['Wait 10 minutes', { type: 'scene', minutes: 10 }],
        ['Wait an hour', { type: 'scene', minutes: 60 }],
      ],
    },
    {
      title: 'Days',
      note: 'Rest and recover. Fate can interrupt.',
      buttons: [
        ['Rest 8 hours', { type: 'daily', hours: 8 }],
        ['Spend a day', { type: 'daily', hours: 24 }],
        ['Spend a week', { type: 'daily', hours: 168 }],
      ],
    },
    {
      title: 'Years',
      note: 'Let life pass. Events happen along the way; fated moments stop the skip.',
      buttons: [
        ['A season', { type: 'skip', seasons: 1 }],
        ['A year', { type: 'skip', seasons: year }],
        ['5 years', { type: 'skip', seasons: 5 * year }],
        ['10 years', { type: 'skip', seasons: 10 * year }],
      ],
    },
  ]
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className={c.section}>
          <h3 className={c.heading}>{g.title}</h3>
          <div className={c.buttons}>
            {g.buttons.map(([label, action]) => (
              <button key={label} className={c.button} disabled={busy} onClick={() => act(action)}>
                {label}
              </button>
            ))}
          </div>
          <p className={c.note}>{g.note}</p>
        </div>
      ))}
    </>
  )
}
