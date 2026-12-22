import {
  exitsFrom,
  locationById,
  npcAgeYears,
  npcsHere,
  RECRUIT_MIN_DISPOSITION,
  type GameState,
} from '../../engine'
import { ChoiceList } from '../system/ChoiceList'
import { RarityText } from '../system/RarityText'
import c from '../system/controls.module.css'
import { useStory } from '../storyStore'
import { useAct } from './useAct'
import { feeling } from './words'

/** Where you are: explore, take a road, meet people. */
export function PlaceActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const storyRun = useStory((s) => s.runId)
  const bible = useStory((s) => s.bible)
  const { world } = state
  const here = locationById(world, state.location.current)
  const region = world.regions.find((r) => r.id === here.regionId)
  const controller = world.factions.find((f) => f.id === region?.factionId)
  const regionText =
    (storyRun === state.runId && region && bible?.regions[region.id]) || region?.description
  const exits = exitsFrom(state, here.id)
  const people = npcsHere(state)
  const factionName = (id: string | null) =>
    id ? (world.factions.find((f) => f.id === id)?.name ?? id) : null

  return (
    <>
      <div className={c.section}>
        <p className={c.lead}>
          <strong>{here.name}</strong> <span className={c.note}>({here.kind})</span>
          <br />
          {region?.name}
          {controller ? ` · held by ${controller.name}` : ''}
        </p>
        <p className={c.note}>
          {here.description} {regionText}
        </p>
        {here.resources.length > 0 && (
          <p className={c.note}>
            Found here:{' '}
            {here.resources.map((id, i) => {
              const res = world.resources.find((r) => r.id === id)
              return (
                <span key={id}>
                  {i > 0 && ', '}
                  {res ? <RarityText rarity={res.rarity}>{res.name}</RarityText> : id}
                </span>
              )
            })}
          </p>
        )}
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Explore</h3>
        <ChoiceList
          choices={[4, 8, 24].map((hours) => ({
            key: String(hours),
            label: `Explore ${hours} hours`,
            meta: `${hours} h`,
            disabled: busy,
            onSelect: () => act({ type: 'explore', hours }),
          }))}
        />
        {here.danger > 0 && (
          <p className={c.note}>
            {here.danger >= 6 ? 'This is a deadly place.' : 'Something may find you here.'}
          </p>
        )}
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>Roads</h3>
        {exits.length === 0 && <p className={c.note}>No road leads on from here.</p>}
        <ChoiceList
          start={4}
          choices={exits.map(({ route, to }) => ({
            key: route.id,
            label: `Travel to ${to.name}`,
            meta: [
              `${route.hours} h`,
              route.danger >= 5 && 'dangerous',
              !state.location.visited.includes(to.id) && 'new',
            ]
              .filter(Boolean)
              .join(' · '),
            disabled: busy,
            onSelect: () => act({ type: 'travel', to: to.id }),
          }))}
        />
      </div>

      <div className={c.section}>
        <h3 className={c.heading}>People here</h3>
        {people.length === 0 && <p className={c.note}>No one is here.</p>}
        <ul className={c.plain}>
          {people.map((npc) => {
            const companion = state.companions.includes(npc.id)
            return (
              <li key={npc.id}>
                <strong>{npc.name}</strong>, {npc.role}, {npcAgeYears(state, npc)}
                {companion && <span className={c.badge}>companion</span>}
                <div className={c.note}>
                  {factionName(npc.factionId) ?? 'no faction'} ·{' '}
                  {npc.metAt === null ? 'a stranger' : feeling(npc.disposition)}
                </div>
                <div className={c.buttons}>
                  <button
                    className={c.button}
                    disabled={busy}
                    onClick={() => act({ type: 'talk', npcId: npc.id })}
                  >
                    Talk
                  </button>
                  {world.allowCompanions &&
                    (companion ? (
                      <button
                        className={c.button}
                        disabled={busy}
                        onClick={() => act({ type: 'dismiss', npcId: npc.id })}
                      >
                        Send home
                      </button>
                    ) : (
                      npc.disposition >= RECRUIT_MIN_DISPOSITION && (
                        <button
                          className={c.button}
                          disabled={busy}
                          onClick={() => act({ type: 'recruit', npcId: npc.id })}
                        >
                          Ask to travel with you
                        </button>
                      )
                    ))}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
