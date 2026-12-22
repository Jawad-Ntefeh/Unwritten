import { useState } from 'react'
import {
  breakChance,
  craftFailChance,
  gatherKindsHere,
  gearBonus,
  gearLabel,
  itemDef,
  knowledgeLevel,
  knowledgeXpToNext,
  knownRecipes,
  locationById,
  REFINE_SAFE_LEVEL,
  refineChance,
  slotCandidates,
  type GameState,
  type RecipeDef,
} from '../../engine'
import { ChoiceList } from '../system/ChoiceList'
import { RarityFrame, RarityText } from '../system/RarityText'
import c from '../system/controls.module.css'
import { useAct } from './useAct'

/** Study, gather, craft and look after your gear. */
export function CraftActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const here = locationById(state.world, state.location.current)
  const canStudy = here.settlement || state.world.studyBonusKinds.includes(here.kind)
  const kinds = gatherKindsHere(state, here)
  const recipes = knownRecipes(state)

  return (
    <>
      <div className={c.section}>
        <h3 className={c.heading}>Study</h3>
        {!canStudy && (
          <p className={c.note}>There is no one to learn from here. Study in a settlement.</p>
        )}
        <ul className={c.plain}>
          {state.world.knowledge.map((k) => {
            const level = knowledgeLevel(state, k.id)
            const xp = state.knowledge[k.id]?.xp ?? 0
            return (
              <li key={k.id} title={k.description}>
                <strong>{k.name}</strong> <span className={c.num}>{level}</span>
                <span className={c.note}>
                  {level < 10 ? ` · ${xp}/${knowledgeXpToNext(level)}` : ' (mastered)'}
                </span>
                {canStudy && level < 10 && (
                  <ChoiceList
                    choices={[4, 8].map((hours) => ({
                      key: String(hours),
                      label: `Study ${k.name}`,
                      meta: `${hours} h`,
                      disabled: busy,
                      onSelect: () => act({ type: 'study', fieldId: k.id, hours }),
                    }))}
                  />
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Gather</h3>
        {kinds.length === 0 && <p className={c.note}>You know of nothing to gather here.</p>}
        <ChoiceList
          choices={kinds.flatMap((kind) =>
            [2, 8].map((hours) => ({
              key: `${kind}-${hours}`,
              label: `Gather ${kind}`,
              meta: `${hours} h`,
              disabled: busy,
              onSelect: () => act({ type: 'gather', kind, hours }),
            })),
          )}
        />
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Craft</h3>
        {recipes.length === 0 && <p className={c.note}>You know no recipes yet.</p>}
        {recipes.map((r) => (
          <RecipeRow key={r.id} state={state} recipe={r} />
        ))}
      </div>

      <GearSection state={state} />
    </>
  )
}

function RecipeRow({ state, recipe }: { state: GameState; recipe: RecipeDef }) {
  const { act, busy } = useAct()
  const [picked, setPicked] = useState<Record<number, string>>({})
  const here = locationById(state.world, state.location.current)
  const inputs = recipe.slots.map((_, i) => {
    const options = slotCandidates(state, recipe, i)
    return options.find((o) => o.id === picked[i])?.id ?? options[0]?.id ?? ''
  })
  const ready = inputs.every(Boolean) && (!recipe.needsSettlement || here.settlement)
  return (
    <div className={c.section}>
      <strong>{recipe.name}</strong>{' '}
      <span className={c.note}>
        {recipe.hours}h{recipe.needsSettlement ? ', needs a workshop' : ''} · fails{' '}
        {craftFailChance(state, recipe)}% of the time
      </span>
      <div className={c.row}>
        {recipe.slots.map((slot, i) => {
          const options = slotCandidates(state, recipe, i)
          return (
            <label key={i} className={c.field}>
              {slot.qty} × {slot.kinds.join(' or ')}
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
          className={c.button}
          disabled={busy || !ready}
          onClick={() => act({ type: 'craft', recipeId: recipe.id, inputs })}
        >
          Craft
        </button>
      </div>
      <p className={c.note}>{recipe.description} The commonest material caps what you can make.</p>
    </div>
  )
}

function GearSection({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const here = locationById(state.world, state.location.current)
  const ores = state.inventory
    .map((s) => itemDef(state, s.itemId))
    .filter((d) => d.materialKind === 'ore')
  const [ore, setOre] = useState('')
  const oreId = ores.find((o) => o.id === ore)?.id ?? ores[0]?.id ?? ''
  const bonus = gearBonus(state)
  return (
    <div className={c.section}>
      <h3 className={c.heading}>Gear</h3>
      <p className={c.lead}>
        Attack +{bonus.attack} · Defence +{bonus.defense}
      </p>
      {state.gear.length === 0 && <p className={c.note}>You carry no gear. Forge some.</p>}
      {state.gear.length > 0 && (
        <label className={c.field}>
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
      )}
      <ul className={c.plain}>
        {state.gear.map((g) => {
          const def = itemDef(state, g.itemId)
          const slot = def.gear!.slot
          const worn = state.equipped[slot] === g.uid
          return (
            <li key={g.uid}>
              <RarityFrame rarity={def.rarity} title={def.description}>
                <RarityText rarity={def.rarity}>{gearLabel(state, g.uid)}</RarityText>{' '}
                <span className={c.note}>
                  {slot}
                  {worn ? ' · equipped' : ''}
                </span>
                <div className={c.buttons}>
                  <button
                    className={c.button}
                    disabled={busy}
                    onClick={() =>
                      act(worn ? { type: 'unequip', slot } : { type: 'equip', gearUid: g.uid })
                    }
                  >
                    {worn ? 'Take off' : 'Equip'}
                  </button>
                  {here.settlement && oreId && g.refine < 10 && (
                    <button
                      className={c.button}
                      disabled={busy}
                      onClick={() => act({ type: 'refine', gearUid: g.uid, oreId })}
                    >
                      Refine ({refineChance(state, g.uid, oreId)}%
                      {g.refine >= REFINE_SAFE_LEVEL ? `, may break: ${breakChance(state)}%` : ''})
                    </button>
                  )}
                </div>
              </RarityFrame>
            </li>
          )
        })}
      </ul>
      {state.gear.length > 0 && !here.settlement && (
        <p className={c.note}>Refining needs a forge in a settlement.</p>
      )}
    </div>
  )
}
