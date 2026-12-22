import { seasonsPerYear, type Action, type GameState } from '../../engine'
import { ChoiceList } from '../system/ChoiceList'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

/** The three speeds of time: scene, daily, and the time skip. */
export function TimeActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const year = seasonsPerYear(state.world.calendar)
  const groups: { title: string; note: string; rows: [string, string, Action][] }[] = [
    {
      title: 'Scene',
      note: 'Minutes pass.',
      rows: [
        ['Wait 10 minutes', '10 min', { type: 'scene', minutes: 10 }],
        ['Wait an hour', '1 h', { type: 'scene', minutes: 60 }],
      ],
    },
    {
      title: 'Days',
      note: 'Rest and recover. Fate can interrupt.',
      rows: [
        ['Rest 8 hours', '8 h', { type: 'daily', hours: 8 }],
        ['Spend a day', '1 day', { type: 'daily', hours: 24 }],
        ['Spend a week', '7 days', { type: 'daily', hours: 168 }],
      ],
    },
    {
      title: 'Years',
      note: 'Let life pass. Events happen along the way; fated moments stop the skip.',
      rows: [
        ['A season', '1 season', { type: 'skip', seasons: 1 }],
        ['A year', `${year} seasons`, { type: 'skip', seasons: year }],
        ['5 years', 'skip', { type: 'skip', seasons: 5 * year }],
        ['10 years', 'skip', { type: 'skip', seasons: 10 * year }],
      ],
    },
  ]
  let index = 1
  return (
    <>
      {groups.map((g) => {
        const start = index
        index += g.rows.length
        return (
          <div key={g.title} className={c.section}>
            <h3 className={c.heading}>{g.title}</h3>
            <ChoiceList
              start={start}
              choices={g.rows.map(([label, meta, action]) => ({
                key: label,
                label,
                meta,
                disabled: busy,
                onSelect: () => act(action),
              }))}
            />
            <p className={c.note}>{g.note}</p>
          </div>
        )
      })}
    </>
  )
}
