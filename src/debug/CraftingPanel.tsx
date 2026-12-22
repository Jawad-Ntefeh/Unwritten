import { useState } from 'react'
import {
  breakChance,
  craftFailChance,
  gatherKindsHere,
  gatherLimits,
  gearBonus,
  gearLabel,
  itemDef,
  knowledgeCeiling,
  knowledgeLevel,
  knowledgeXpToNext,
  knownRecipes,
  locationById,
  REFINE_SAFE_LEVEL,
  refineChance,
  slotCandidates,
  studyXpPerHour,
  type GameState,
  type RecipeDef,
} from '../engine'
import { useGame } from '../ui/gameStore'
import { RarityText } from '../ui/system/RarityText'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

/** [KNOWLEDGE], [CRAFTING] and [GEAR] windows for testing Phase 5 on the live site. */
export function CraftingPanel({ state }: { state: GameState }) {
  return (
    <>
      <KnowledgeWindow state={state} />
      <CraftingWindow state={state} />
      <GearWindow state={state} />
    </>
  )
}

function KnowledgeWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const here = locationById(state.world, state.location.current)
  const canStudy = here.settlement || state.world.studyBonusKinds.includes(here.kind)
  const locked = busy || !!state.combat
  const kinds = gatherKindsHere(state, here)

  return (
    <SystemWindow title="KNOWLEDGE">
      <p className={styles.note}>
        {canStudy
          ? `You can study here: ${studyXpPerHour(state, here)} XP an hour.`
          : 'No one to learn from here. Study in a settlement or library.'}
      </p>
      <ul className={styles.list}>
        {state.world.knowledge.map((k) => {
          const level = knowledgeLevel(state, k.id)
          const xp = state.knowledge[k.id]?.xp ?? 0
          return (
            <li key={k.id} title={k.description}>
              <strong>{k.name}</strong> {level}
              <span className={styles.note}>
                {level < 10 ? ` · ${xp}/${knowledgeXpToNext(level)}` : ' (max)'} · reach up to{' '}
                {knowledgeCeiling(level)}
              </span>{' '}
              {canStudy && (
                <>
                  {[4, 8].map((h) => (
                    <button
                      key={h}
                      className={styles.button}
                      disabled={locked}
                      onClick={() => void dispatch({ type: 'study', fieldId: k.id, hours: h })}
                    >
                      Study {h}h
                    </button>
                  ))}
                </>
              )}{' '}
              <button
                className={styles.button}
                disabled={busy}
                title="Debug: +1 level"
                onClick={() => void dispatch({ type: 'debug/knowledge', fieldId: k.id, levels: 1 })}
              >
                +1
              </button>
            </li>
          )
        })}
      </ul>

      <div className={styles.section}>
        <h3>Gather here</h3>
        {kinds.length === 0 && <p className={styles.note}>Nothing to gather here.</p>}
        <ul className={styles.list}>
          {kinds.map((kind) => {
            const { floor, ceiling } = gatherLimits(state, here, kind)
            return (
              <li key={kind}>
                {kind}{' '}
                <span className={styles.note}>
                  ({floor === ceiling ? floor : `${floor} to ${ceiling}`})
                </span>{' '}
                {[2, 8].map((h) => (
                  <button
                    key={h}
                    className={styles.button}
                    disabled={locked}
                    onClick={() => void dispatch({ type: 'gather', kind, hours: h })}
                  >
                    Gather {h}h
                  </button>
                ))}
              </li>
            )
          })}
        </ul>
      </div>
    </SystemWindow>
  )
}

function CraftingWindow({ state }: { state: GameState }) {
  const recipes = knownRecipes(state)
  return (
    <SystemWindow title="CRAFTING">
      {recipes.length === 0 && <p className={styles.note}>You know no recipes yet.</p>}
      {recipes.map((r) => (
        <RecipeRow key={r.id} state={state} recipe={r} />
      ))}
    </SystemWindow>
  )
}

function RecipeRow({ state, recipe }: { state: GameState; recipe: RecipeDef }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const [picked, setPicked] = useState<Record<number, string>>({})
  const here = locationById(state.world, state.location.current)
  const inputs = recipe.slots.map((_, i) => {
    const options = slotCandidates(state, recipe, i)
    return options.find((o) => o.id === picked[i])?.id ?? options[0]?.id ?? ''
  })
  const ready = inputs.every(Boolean) && (!recipe.needsSettlement || here.settlement)

  return (
    <div className={styles.section}>
      <h3>
        {recipe.name} ({recipe.hours}h{recipe.needsSettlement ? ', workshop' : ''})
      </h3>
      <p className={styles.note}>
        {recipe.description} Fail chance {craftFailChance(state, recipe)}%. The commonest material
        caps the result.
      </p>
      <div className={styles.row}>
        {recipe.slots.map((slot, i) => {
          const options = slotCandidates(state, recipe, i)
          return (
            <label key={i} className={styles.field}>
              {slot.qty} x {slot.kinds.join('/')}
              <select
                value={inputs[i]}
                onChange={(e) => setPicked({ ...picked, [i]: e.target.value })}
              >
                {options.length === 0 && <option value="">(none carried)</option>}
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} [{o.rarity}]
                  </option>
                ))}
              </select>
            </label>
          )
        })}
        <button
          className={styles.button}
          disabled={busy || !ready || !!state.combat}
          onClick={() => void dispatch({ type: 'craft', recipeId: recipe.id, inputs })}
        >
          Craft
        </button>
      </div>
      <p className={styles.note}>
        Can make:{' '}
        {recipe.outputs.map((id, i) => {
          const def = itemDef(state, id)
          return (
            <span key={id}>
              {i > 0 && ', '}
              <RarityText rarity={def.rarity}>{def.name}</RarityText>
            </span>
          )
        })}
      </p>
    </div>
  )
}

function GearWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const here = locationById(state.world, state.location.current)
  const ores = state.inventory
    .map((s) => itemDef(state, s.itemId))
    .filter((d) => d.materialKind === 'ore')
  const [ore, setOre] = useState('')
  const oreId = ores.find((o) => o.id === ore)?.id ?? ores[0]?.id ?? ''
  const bonus = gearBonus(state)
  const locked = busy || !!state.combat

  return (
    <SystemWindow title="GEAR">
      <p className={styles.lead}>
        Attack +{bonus.attack} · Defence +{bonus.defense}
      </p>
      {state.gear.length === 0 && <p className={styles.note}>No gear. Forge some.</p>}
      <label className={styles.field}>
        Refine with
        <select value={oreId} onChange={(e) => setOre(e.target.value)}>
          {ores.length === 0 && <option value="">(no ore carried)</option>}
          {ores.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} [{o.rarity}]
            </option>
          ))}
        </select>
      </label>
      <ul className={styles.list}>
        {state.gear.map((g) => {
          const def = itemDef(state, g.itemId)
          const slot = def.gear!.slot
          const worn = state.equipped[slot] === g.uid
          const stat =
            slot === 'weapon' ? `attack ${def.gear!.attack}` : `defence ${def.gear!.defense}`
          return (
            <li key={g.uid}>
              <RarityText rarity={def.rarity}>{gearLabel(state, g.uid)}</RarityText>{' '}
              <span className={styles.note}>
                {slot}, {stat}
                {g.refine > 0 ? ` +${g.refine}` : ''}
                {worn ? ' · equipped' : ''}
              </span>{' '}
              <button
                className={styles.button}
                disabled={locked}
                onClick={() =>
                  void dispatch(
                    worn ? { type: 'unequip', slot } : { type: 'equip', gearUid: g.uid },
                  )
                }
              >
                {worn ? 'Unequip' : 'Equip'}
              </button>{' '}
              <button
                className={styles.button}
                disabled={locked || !oreId || !here.settlement || g.refine >= 10}
                onClick={() => void dispatch({ type: 'refine', gearUid: g.uid, oreId })}
              >
                Refine ({oreId ? `${refineChance(state, g.uid, oreId)}%` : 'no ore'}
                {g.refine >= REFINE_SAFE_LEVEL ? `, ${breakChance(state)}% break on fail` : ''})
              </button>
            </li>
          )
        })}
      </ul>
      {!here.settlement && <p className={styles.note}>Refining needs a forge in a settlement.</p>}
    </SystemWindow>
  )
}
