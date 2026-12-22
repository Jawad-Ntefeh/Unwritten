import { useState } from 'react'
import {
  canTalkDown,
  combatSkills,
  derivedStats,
  enemyDef,
  fleeChance,
  hasPassive,
  itemDef,
  talkDownChance,
  type GameState,
} from '../engine'
import { useGame } from '../ui/gameStore'
import { RarityText } from '../ui/system/RarityText'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

/** [COMBAT] window for testing Phase 4 on the live site. Shown only during a fight. */
export function CombatWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const combat = state.combat!
  const standing = combat.enemies.filter((e) => e.hp > 0)
  const [picked, setPicked] = useState<string>('')
  const target = standing.find((e) => e.uid === picked)?.uid ?? standing[0]?.uid ?? ''
  const pools = state.character.pools
  const max = derivedStats(state)
  const recent = state.log.filter((e) => e.kind === 'combat' || e.kind === 'injury').slice(-8)
  const talkable = canTalkDown(state)
  const keenEye = hasPassive(state, 'keenEye')

  return (
    <SystemWindow title={`COMBAT · ROUND ${combat.round}`}>
      <p className={styles.lead}>
        HP {pools.hp}/{max.maxHp} · Stamina {pools.stamina}/{max.maxStamina} · Focus {pools.focus}/
        {max.maxFocus}
        {combat.defending ? ' · guarding' : ''}
      </p>
      <ul className={styles.list}>
        {combat.enemies.map((e) => {
          const def = enemyDef(state, e.defId)
          return (
            <li key={e.uid}>
              <label>
                <input
                  type="radio"
                  name="target"
                  disabled={e.hp <= 0}
                  checked={e.uid === target}
                  onChange={() => setPicked(e.uid)}
                />{' '}
                <strong>{e.name}</strong> {e.hp}/{e.maxHp} HP
                {e.hp <= 0 ? ' (down)' : ''}
              </label>
              {combat.observed && (
                <span className={styles.note}>
                  {' '}
                  · weak: {def.weak.join(', ') || 'none'} · resists:{' '}
                  {def.resist.join(', ') || 'none'}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      <div className={styles.section}>
        <h3>Attack</h3>
        <div className={styles.buttons}>
          <button
            className={styles.button}
            disabled={busy || !target}
            onClick={() => void dispatch({ type: 'combat/attack', skillId: null, target })}
          >
            Strike (blunt)
          </button>
          {combatSkills(state).map((def) => {
            if (def.combat?.kind !== 'attack') return null
            const c = def.combat
            const cost = [c.stamina ? `${c.stamina} St` : '', c.focus ? `${c.focus} Fo` : '']
              .filter(Boolean)
              .join(', ')
            const affordable = pools.stamina >= c.stamina && pools.focus >= c.focus
            return (
              <button
                key={def.id}
                className={styles.button}
                disabled={busy || !target || !affordable}
                onClick={() => void dispatch({ type: 'combat/attack', skillId: def.id, target })}
              >
                {def.name} ({c.tags.join('+')}
                {cost ? `, ${cost}` : ''})
              </button>
            )
          })}
        </div>
      </div>

      <div className={styles.section}>
        <h3>Other</h3>
        <div className={styles.buttons}>
          <button
            className={styles.button}
            disabled={busy}
            onClick={() => void dispatch({ type: 'combat/defend' })}
          >
            Defend
          </button>
          <button
            className={styles.button}
            disabled={busy}
            onClick={() => void dispatch({ type: 'combat/observe' })}
          >
            Observe{keenEye ? ' (free)' : ''}
          </button>
          <button
            className={styles.button}
            disabled={busy || !talkable}
            onClick={() => void dispatch({ type: 'combat/talk' })}
          >
            Talk{talkable ? ` (${talkDownChance(state)}%)` : ' (they will not listen)'}
          </button>
          <button
            className={styles.button}
            disabled={busy}
            onClick={() => void dispatch({ type: 'combat/flee' })}
          >
            Flee ({fleeChance(state)}%)
          </button>
        </div>
        <p className={styles.note}>Use items from the [INVENTORY] window; it costs your turn.</p>
      </div>

      <div className={styles.section}>
        <h3>Fight log</h3>
        <ul className={styles.list}>
          {recent.map((e) => (
            <li key={e.seq}>{e.text}</li>
          ))}
        </ul>
      </div>
    </SystemWindow>
  )
}

/** [INVENTORY] window with debug combat tools. */
export function InventoryWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const inFight = state.combat !== null
  const [enemyId, setEnemyId] = useState(state.world.enemies[0]?.id ?? '')
  const [itemId, setItemId] = useState(state.world.items[0]?.id ?? '')
  const [qty, setQty] = useState('1')
  const [hp, setHp] = useState('1')

  return (
    <SystemWindow title="INVENTORY">
      {state.inventory.length === 0 ? (
        <p className={styles.note}>Empty.</p>
      ) : (
        <ul className={styles.list}>
          {state.inventory.map((stack) => {
            const def = itemDef(state, stack.itemId)
            const e = def.effect
            const usable =
              def.kind === 'consumable' && e && !!(e.heal || e.stamina || e.focus || e.cureInjuries)
            return (
              <li key={stack.itemId} title={def.description}>
                <RarityText rarity={def.rarity}>{def.name}</RarityText> ×{stack.qty}{' '}
                <span className={styles.note}>[{def.rarity}]</span>
                {e?.revivePercent ? (
                  <span className={styles.note}> · saves you from death</span>
                ) : null}{' '}
                {usable && (
                  <button
                    className={styles.button}
                    disabled={busy}
                    onClick={() =>
                      void dispatch(
                        inFight
                          ? { type: 'combat/item', itemId: stack.itemId }
                          : { type: 'useItem', itemId: stack.itemId },
                      )
                    }
                  >
                    Use
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className={styles.section}>
        <h3>Debug: combat tools</h3>
        <div className={styles.row}>
          <label className={styles.field}>
            Enemy
            <select value={enemyId} onChange={(e) => setEnemyId(e.target.value)}>
              {state.world.enemies.map((e) => (
                <option key={e.id} value={e.id}>
                  T{e.tier} {e.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className={styles.button}
            disabled={busy || inFight}
            onClick={() => void dispatch({ type: 'debug/fight', enemyId })}
          >
            Start fight
          </button>
        </div>
        <div className={styles.row}>
          <label className={styles.field}>
            Item
            <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
              {state.world.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} [{i.rarity}]
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            Qty
            <input
              className={styles.small}
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <button
            className={styles.button}
            disabled={busy}
            onClick={() => void dispatch({ type: 'debug/give', itemId, qty: Number(qty) })}
          >
            Give
          </button>
        </div>
        <div className={styles.row}>
          <label className={styles.field}>
            HP
            <input
              className={styles.small}
              inputMode="numeric"
              value={hp}
              onChange={(e) => setHp(e.target.value)}
            />
          </label>
          <button
            className={styles.button}
            disabled={busy}
            onClick={() => void dispatch({ type: 'debug/setHp', hp: Number(hp) })}
          >
            Set HP
          </button>
        </div>
      </div>
    </SystemWindow>
  )
}
