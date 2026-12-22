import { useState } from 'react'
import {
  canTalkDown,
  combatSkills,
  derivedStats,
  enemyDef,
  fleeChance,
  hasPassive,
  talkDownChance,
  type GameState,
} from '../../engine'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { InventoryList } from './InventoryActions'
import { useAct } from './useAct'

/** [COMBAT] window: replaces the action panel while a fight is on. */
export function CombatView({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const combat = state.combat!
  const standing = combat.enemies.filter((e) => e.hp > 0)
  const [picked, setPicked] = useState('')
  const target = standing.find((e) => e.uid === picked)?.uid ?? standing[0]?.uid ?? ''
  const pools = state.character.pools
  const max = derivedStats(state)
  const talkable = canTalkDown(state)
  const keenEye = hasPassive(state, 'keenEye')

  return (
    <SystemWindow title={`COMBAT · ROUND ${combat.round}`}>
      <p className={c.lead}>
        HP {pools.hp}/{max.maxHp} · Stamina {pools.stamina}/{max.maxStamina} · Focus {pools.focus}/
        {max.maxFocus}
        {combat.defending ? ' · guarding' : ''}
      </p>
      <h3 className={c.heading}>Enemies</h3>
      <ul className={c.plain}>
        {combat.enemies.map((e) => {
          const def = enemyDef(state, e.defId)
          return (
            <li key={e.uid}>
              <label className={c.check}>
                <input
                  type="radio"
                  name="target"
                  disabled={e.hp <= 0}
                  checked={e.uid === target}
                  onChange={() => setPicked(e.uid)}
                />
                <strong>{e.name}</strong> {e.hp}/{e.maxHp} HP{e.hp <= 0 ? ' (down)' : ''}
              </label>
              {combat.observed && (
                <span className={c.note}>
                  Weak to {def.weak.join(', ') || 'nothing'} · resists{' '}
                  {def.resist.join(', ') || 'nothing'}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      <div className={c.section}>
        <h3 className={c.heading}>Attack</h3>
        <div className={c.buttons}>
          <button
            className={`${c.button} ${c.primary}`}
            disabled={busy || !target}
            onClick={() => act({ type: 'combat/attack', skillId: null, target })}
          >
            Strike
          </button>
          {combatSkills(state).map((def) => {
            if (def.combat?.kind !== 'attack') return null
            const k = def.combat
            const cost = [k.stamina ? `${k.stamina} St` : '', k.focus ? `${k.focus} Fo` : '']
              .filter(Boolean)
              .join(', ')
            const affordable = pools.stamina >= k.stamina && pools.focus >= k.focus
            return (
              <button
                key={def.id}
                className={c.button}
                disabled={busy || !target || !affordable}
                onClick={() => act({ type: 'combat/attack', skillId: def.id, target })}
              >
                {def.name} ({k.tags.join('+')}
                {cost ? `, ${cost}` : ''})
              </button>
            )
          })}
        </div>
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Other</h3>
        <div className={c.buttons}>
          <button
            className={c.button}
            disabled={busy}
            onClick={() => act({ type: 'combat/defend' })}
          >
            Defend
          </button>
          <button
            className={c.button}
            disabled={busy}
            onClick={() => act({ type: 'combat/observe' })}
          >
            Observe{keenEye ? ' (free)' : ''}
          </button>
          <button
            className={c.button}
            disabled={busy || !talkable}
            onClick={() => act({ type: 'combat/talk' })}
          >
            Talk{talkable ? ` (${talkDownChance(state)}%)` : ' (they will not listen)'}
          </button>
          <button className={c.button} disabled={busy} onClick={() => act({ type: 'combat/flee' })}>
            Flee ({fleeChance(state)}%)
          </button>
        </div>
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Items (costs your turn)</h3>
        <InventoryList state={state} />
      </div>
    </SystemWindow>
  )
}
