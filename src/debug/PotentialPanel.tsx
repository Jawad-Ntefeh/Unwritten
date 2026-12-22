import {
  AGE_CAP_PERCENT,
  ageCapUnits,
  CORE_STATS,
  currentUnits,
  effectivePotential,
  LIFE_CHAPTERS,
  potentialPercent,
  STAT_UNIT,
  statHint,
  trainingHourUnits,
  type GameState,
  type GrowthTarget,
} from '../engine'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

const points = (units: number) => (units / STAT_UNIT).toFixed(2)

/**
 * [POTENTIAL] window (debug only): every stat against its hidden potential
 * and the cap its age allows. Players only ever see the hint.
 */
export function PotentialWindow({ state }: { state: GameState | null }) {
  if (!state) {
    return (
      <SystemWindow title="POTENTIAL">
        <p className={styles.note}>
          No life in progress. Begin a life (then come back to #debug) to see each stat against its
          hidden potential and age cap.
        </p>
      </SystemWindow>
    )
  }
  const chapter = state.life.chapter
  const rows: { label: string; target: GrowthTarget }[] = [
    ...CORE_STATS.map((stat) => ({ label: stat, target: { kind: 'core' as const, stat } })),
    ...state.world.worldStats.map((w) => ({
      label: w.name,
      target: { kind: 'world' as const, id: w.id },
    })),
  ]
  return (
    <SystemWindow title="POTENTIAL">
      <p className={styles.note}>
        Hidden from the player. Age cap now: {AGE_CAP_PERCENT[chapter]}% of potential ({chapter}).
        Caps by chapter: {LIFE_CHAPTERS.map((c) => `${c} ${AGE_CAP_PERCENT[c]}%`).join(' · ')}.
      </p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Stat</th>
            <th>Now</th>
            <th>Age cap</th>
            <th>Potential</th>
            <th>Of potential</th>
            <th>Rolled + breakthrough</th>
            <th>Next hour</th>
            <th>Fatigue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, target }) => {
            const p =
              target.kind === 'core'
                ? state.character.stats[target.stat]
                : state.character.worldStats[target.id]!
            const key = target.kind === 'core' ? target.stat : `world:${target.id}`
            return (
              <tr key={label}>
                <td>{label}</td>
                <td>{points(currentUnits(p))}</td>
                <td>{points(ageCapUnits(state, target))}</td>
                <td>{effectivePotential(state, target)}</td>
                <td>{potentialPercent(state, target)}%</td>
                <td>
                  {p.potential} + {p.breakthrough}
                </td>
                <td>+{points(trainingHourUnits(state, target))}</td>
                <td>{state.character.fatigue[key] ?? 0}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <ul className={styles.list}>
        {CORE_STATS.map((stat) => (
          <li key={stat}>
            {stat}: “{statHint(state, stat)}”
          </li>
        ))}
      </ul>
    </SystemWindow>
  )
}
