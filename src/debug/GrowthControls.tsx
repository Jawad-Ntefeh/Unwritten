import { useState } from 'react'
import { CORE_STATS, findSkill, type GameState } from '../engine'
import { useGame } from '../ui/gameStore'
import styles from './DebugPanel.module.css'

const HOURS = [8, 24, 168]
const hoursLabel = (h: number) => (h === 168 ? '1w' : h === 24 ? '1d' : `${h}h`)

/** Train stats, practise skills, extra Awakening. */
export function GrowthControls({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const trainTargets = [
    ...CORE_STATS.map((s) => ({ id: s as string, label: s as string })),
    ...state.world.worldStats.map((w) => ({ id: w.id, label: w.name })),
  ]
  const practicable = state.world.skills.filter((d) => findSkill(state, d.id) || d.learnable)
  const [target, setTarget] = useState('Body')
  const [skillId, setSkillId] = useState(practicable[0]?.id ?? '')
  const skillValid = practicable.some((d) => d.id === skillId)

  return (
    <div className={styles.section}>
      <h3>Growth</h3>
      <div className={styles.row}>
        <label className={styles.field}>
          Train
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {trainTargets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.buttons}>
          {HOURS.map((h) => (
            <button
              key={h}
              className={styles.button}
              disabled={busy}
              onClick={() => void dispatch({ type: 'train', target, hours: h })}
            >
              Train {hoursLabel(h)}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.row}>
        <label className={styles.field}>
          Practise
          <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
            {practicable.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {findSkill(state, d.id) ? '' : ' (learn)'}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.buttons}>
          {HOURS.map((h) => (
            <button
              key={h}
              className={styles.button}
              disabled={busy || !skillValid}
              onClick={() => void dispatch({ type: 'practice', skillId, hours: h })}
            >
              Practise {hoursLabel(h)}
            </button>
          ))}
        </div>
      </div>
      <button
        className={styles.button}
        disabled={busy}
        onClick={() => void dispatch({ type: 'debug/awaken' })}
      >
        Extra Awakening roll
      </button>
      <p className={styles.note}>
        Skill pity (hidden in the real game): {state.pity.skill ?? 0} rolls since Epic or better.
      </p>
    </div>
  )
}
