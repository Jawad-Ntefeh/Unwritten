import { useState } from 'react'
import { CORE_STATS, findSkill, skillDef, type GameState } from '../../engine'
import { ChoiceList } from '../system/ChoiceList'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

/** Body and Agility training costs Stamina; the rest costs Focus. */
const PHYSICAL = new Set(['Body', 'Agility'])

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
        </div>
        <ChoiceList
          choices={SPANS.map(([label, hours]) => ({
            key: String(hours),
            label: `Train ${targets.find((t) => t.id === target)?.label ?? target} for ${label}`,
            meta: PHYSICAL.has(target) ? 'Stamina' : 'Focus',
            disabled: busy,
            onSelect: () => act({ type: 'train', target, hours }),
          }))}
        />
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
        </div>
        <ChoiceList
          start={SPANS.length + 1}
          choices={SPANS.map(([label, hours]) => ({
            key: String(hours),
            label: `${skill && findSkill(state, skill.id) ? 'Practise' : 'Learn'} ${skill?.name ?? ''} for ${label}`,
            meta: `${hours} h`,
            disabled: busy || !skill,
            onSelect: () => act({ type: 'practice', skillId, hours }),
          }))}
        />
        {skill && <p className={c.note}>{skillDef(state.world, skill.id).description}</p>}
      </div>
    </>
  )
}
