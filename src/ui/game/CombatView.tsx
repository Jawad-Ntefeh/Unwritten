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
import { StatBar } from '../system/StatBar'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { InventoryList } from './InventoryActions'
import styles from './game.module.css'
import { monogram, turnOrder } from './turnOrder'
import { sfx } from '../useGameAudio'
import { useAct } from './useAct'

interface Move {
  key: string
  label: string
  meta?: string
  disabled: boolean
  primary?: boolean
  run: () => void
}

/**
 * [COMBAT] window (docs/ART_BIBLE.md, Components): enemies at the top, the
 * player at the bottom, the action grid between, and the turn order as a
 * row of small portraits. Replaces the action panel while a fight is on.
 */
export function CombatView({ state, portrait }: { state: GameState; portrait?: string | null }) {
  const { act, busy } = useAct()
  const combat = state.combat!
  const standing = combat.enemies.filter((e) => e.hp > 0)
  const [picked, setPicked] = useState('')
  const target = standing.find((e) => e.uid === picked)?.uid ?? standing[0]?.uid ?? ''
  const pools = state.character.pools
  const max = derivedStats(state)
  const talkable = canTalkDown(state)
  const keenEye = hasPassive(state, 'keenEye')
  const order = turnOrder(state)

  const moves: Move[] = [
    {
      key: 'strike',
      label: 'Strike',
      disabled: busy || !target,
      primary: true,
      run: () => act({ type: 'combat/attack', skillId: null, target }),
    },
    ...combatSkills(state).flatMap((def): Move[] => {
      if (def.combat?.kind !== 'attack') return []
      const k = def.combat
      const cost = [k.stamina ? `${k.stamina} St` : '', k.focus ? `${k.focus} Fo` : '']
        .filter(Boolean)
        .join(' · ')
      const affordable = pools.stamina >= k.stamina && pools.focus >= k.focus
      return [
        {
          key: def.id,
          label: def.name,
          meta: [k.tags.join('+'), cost].filter(Boolean).join(' · '),
          disabled: busy || !target || !affordable,
          run: () => act({ type: 'combat/attack', skillId: def.id, target }),
        },
      ]
    }),
    {
      key: 'defend',
      label: 'Defend',
      meta: 'halves damage',
      disabled: busy,
      run: () => act({ type: 'combat/defend' }),
    },
    {
      key: 'observe',
      label: 'Observe',
      meta: keenEye ? 'free' : undefined,
      disabled: busy,
      run: () => act({ type: 'combat/observe' }),
    },
    {
      key: 'talk',
      label: 'Talk',
      meta: talkable ? `${talkDownChance(state)}%` : 'they will not listen',
      disabled: busy || !talkable,
      run: () => act({ type: 'combat/talk' }),
    },
    {
      key: 'flee',
      label: 'Flee',
      meta: `${fleeChance(state)}%`,
      disabled: busy,
      run: () => act({ type: 'combat/flee' }),
    },
  ]

  return (
    <SystemWindow title={`COMBAT · ROUND ${combat.round}`}>
      <ol className={styles.turns} aria-label="Turn order">
        {order.map((t, i) => (
          <li
            key={t.id}
            className={`${styles.turn} ${t.player ? styles.turnYou : ''}`}
            title={`${i + 1}. ${t.name}`}
          >
            {t.player && portrait ? <img src={portrait} alt="" /> : monogram(t.name)}
          </li>
        ))}
      </ol>

      <ul className={styles.enemies} aria-label="Enemies">
        {combat.enemies.map((e) => {
          const def = enemyDef(state, e.defId)
          const down = e.hp <= 0
          return (
            <li key={e.uid}>
              <button
                className={`${styles.enemy} ${e.uid === target ? styles.targeted : ''}`}
                disabled={down}
                aria-pressed={e.uid === target}
                onClick={() => setPicked(e.uid)}
              >
                <span className={styles.enemyHead}>
                  <strong>{e.name}</strong>
                  <span className={c.num}>
                    {e.hp}/{e.maxHp}
                  </span>
                </span>
                <StatBar value={e.hp} max={e.maxHp} tone="danger" />
                {down && <span className={c.note}>down</span>}
                {combat.observed && !down && (
                  <span className={c.note}>
                    Weak to {def.weak.join(', ') || 'nothing'} · resists{' '}
                    {def.resist.join(', ') || 'nothing'}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      <div className={styles.grid} role="group" aria-label="Actions">
        {moves.map((m) => (
          <button
            key={m.key}
            className={`${c.button} ${m.primary ? c.primary : ''} ${styles.move}`}
            disabled={m.disabled}
            onClick={() => {
              sfx({ type: 'select' })
              m.run()
            }}
            onPointerEnter={() => !m.disabled && sfx({ type: 'hover' })}
          >
            {m.label}
            {m.meta && <span className={styles.moveMeta}>{m.meta}</span>}
          </button>
        ))}
      </div>

      <details className={styles.items}>
        <summary className={c.heading}>Items (costs your turn)</summary>
        <InventoryList state={state} />
      </details>

      <div className={styles.player} aria-label="You">
        <div className={styles.enemyHead}>
          <strong>You</strong>
          {combat.defending && <span className={c.badge}>guarding</span>}
        </div>
        {(
          [
            ['HP', pools.hp, max.maxHp, 'danger'],
            ['Stamina', pools.stamina, max.maxStamina, 'success'],
            ['Focus', pools.focus, max.maxFocus, 'accent'],
          ] as const
        ).map(([label, value, top, tone]) => (
          <div key={label} className={styles.pool}>
            <span>{label}</span>
            <span className={c.num}>
              {value}/{top}
            </span>
            <StatBar value={value} max={top} tone={tone} />
          </div>
        ))}
      </div>
    </SystemWindow>
  )
}
