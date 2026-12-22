import { useState } from 'react'
import { CORE_STATS, findSkill, skillDef, type GameState } from '../../engine'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

const SPANS: [string, number][] = [
  ['8 hours', 8],
  ['a day', 24],
  ['a week', 168],
]

/** Train a stat, or practise (and learn) a skill. */
export function GrowthActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const targets = [
    ...CORE_STATS.map((s) => ({ id: s as string, label: s as string })),
    ...state.world.worldStats.map((w) => ({ id: w.id, label: w.name })),
  ]
  const practicable = state.world.skills.filter((d) => findSkill(state, d.id) || d.learnable)
  const [target, setTarget] = useState('Body')
  const [skillId, setSkillId] = useState(practicable[0]?.id ?? '')
  const skill = practicable.find((d) => d.id === skillId)

  return (
    <>
      <div className={c.section}>
        <h3 className={c.heading}>Train</h3>
        <div className={c.row}>
          <label className={c.field}>
            Stat
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <div className={c.buttons}>
            {SPANS.map(([label, hours]) => (
              <button
                key={hours}
                className={c.button}
                disabled={busy}
                onClick={() => act({ type: 'train', target, hours })}
              >
                Train {label}
              </button>
            ))}
          </div>
        </div>
        <p className={c.note}>
          Training costs Stamina (Body, Agility) or Focus (the rest); when you run out, you rest.
          Training the same thing again and again gives less until you rest. Youth grows fastest,
          and a child can only grow so far.
        </p>
      </div>
      <div className={c.section}>
        <h3 className={c.heading}>Practise</h3>
        <div className={c.row}>
          <label className={c.field}>
            Skill
            <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
              {practicable.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {findSkill(state, d.id) ? '' : ' (learn)'}
                </option>
              ))}
            </select>
          </label>
          <div className={c.buttons}>
            {SPANS.map(([label, hours]) => (
              <button
                key={hours}
                className={c.button}
                disabled={busy || !skill}
                onClick={() => act({ type: 'practice', skillId, hours })}
              >
                Practise {label}
              </button>
            ))}
          </div>
        </div>
        {skill && <p className={c.note}>{skillDef(state.world, skill.id).description}</p>}
      </div>
    </>
  )
}
