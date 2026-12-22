import { itemDef, type GameState } from '../../engine'
import { Corrupted } from '../system/fate/Corrupted'
import { RarityFrame, RarityText } from '../system/RarityText'
import c from '../system/controls.module.css'
import styles from './game.module.css'
import { useAct } from './useAct'

/**
 * Carried items, each a slot in its rarity frame with its pips. Usable ones
 * get a Use button (in a fight it costs the turn).
 */
export function InventoryList({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const inFight = state.combat !== null
  if (state.inventory.length === 0) return <p className={c.note}>You carry nothing.</p>
  return (
    <ul className={styles.slots}>
      {state.inventory.map((stack) => {
        const def = itemDef(state, stack.itemId)
        const e = def.effect
        const usable =
          def.kind === 'consumable' && e && !!(e.heal || e.stamina || e.focus || e.cureInjuries)
        return (
          <li key={stack.itemId}>
            <RarityFrame rarity={def.rarity} title={def.description}>
              <div className={styles.slotHead}>
                <span>
                  <RarityText rarity={def.rarity}>{def.name}</RarityText>
                  <span className={`${c.num} ${styles.qty}`}>×{stack.qty}</span>
                </span>
                {usable && (
                  <button
                    className={c.button}
                    disabled={busy}
                    onClick={() =>
                      act(
                        inFight
                          ? { type: 'combat/item', itemId: stack.itemId }
                          : { type: 'useItem', itemId: stack.itemId },
                      )
                    }
                  >
                    Use
                  </button>
                )}
              </div>
              <div className={c.note}>
                <Corrupted rarity={def.rarity} text={def.description} />
                {e?.revivePercent ? ' Saves you from death.' : ''}
              </div>
            </RarityFrame>
          </li>
        )
      })}
    </ul>
  )
}
