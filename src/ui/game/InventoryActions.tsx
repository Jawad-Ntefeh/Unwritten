import { itemDef, type GameState } from '../../engine'
import { RarityText } from '../system/RarityText'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

/** Carried items. Usable ones get a Use button (in a fight it costs the turn). */
export function InventoryList({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const inFight = state.combat !== null
  if (state.inventory.length === 0) return <p className={c.note}>You carry nothing.</p>
  return (
    <ul className={c.plain}>
      {state.inventory.map((stack) => {
        const def = itemDef(state, stack.itemId)
        const e = def.effect
        const usable =
          def.kind === 'consumable' && e && !!(e.heal || e.stamina || e.focus || e.cureInjuries)
        return (
          <li key={stack.itemId} title={def.description}>
            <RarityText rarity={def.rarity}>{def.name}</RarityText> ×{stack.qty}{' '}
            <span className={c.note}>
              [{def.rarity}]{e?.revivePercent ? ' · saves you from death' : ''}
            </span>
            {usable && (
              <>
                {' '}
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
              </>
            )}
            <div className={c.note}>{def.description}</div>
          </li>
        )
      })}
    </ul>
  )
}
