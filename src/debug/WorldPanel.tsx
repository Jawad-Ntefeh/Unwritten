import {
  effectiveStat,
  exitsFrom,
  locationById,
  npcAgeYears,
  npcsHere,
  RECRUIT_MIN_DISPOSITION,
  type GameState,
} from '../engine'
import { useGame } from '../ui/gameStore'
import { RarityText } from '../ui/system/RarityText'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'

/** [MAP], [PEOPLE] and [FACTIONS] windows for testing Phase 3 on the live site. */
export function WorldPanel({ state }: { state: GameState }) {
  return (
    <>
      <MapWindow state={state} />
      <PeopleWindow state={state} />
      <FactionsWindow state={state} />
    </>
  )
}

function MapWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const { world } = state
  const here = locationById(world, state.location.current)
  const region = world.regions.find((r) => r.id === here.regionId)
  const controller = world.factions.find((f) => f.id === region?.factionId)
  const exits = exitsFrom(state, here.id)
  const lockedRoutes = world.routes.filter(
    (r) => r.condition && !state.revealedRoutes.includes(r.id),
  ).length

  return (
    <SystemWindow title="MAP">
      <p className={styles.lead}>
        <strong>{here.name}</strong> <span className={styles.note}>({here.kind})</span>
        <br />
        {region?.name}
        {controller ? ` · held by ${controller.name}` : ''} · danger {here.danger}
      </p>
      <p className={styles.note}>{here.description}</p>
      <p>
        Resources:{' '}
        {here.resources.length === 0
          ? 'none'
          : here.resources.map((id, i) => {
              const res = world.resources.find((r) => r.id === id)
              return (
                <span key={id}>
                  {i > 0 && ', '}
                  {res ? <RarityText rarity={res.rarity}>{res.name}</RarityText> : id}
                </span>
              )
            })}
      </p>
      <div className={styles.section}>
        <h3>Explore here</h3>
        <div className={styles.buttons}>
          {[4, 8, 24].map((hours) => (
            <button
              key={hours}
              className={styles.button}
              disabled={busy || !!state.combat}
              onClick={() => void dispatch({ type: 'explore', hours })}
            >
              Explore {hours}h
            </button>
          ))}
        </div>
        {here.danger > 0 && <p className={styles.note}>Danger here means you may be attacked.</p>}
      </div>
      <div className={styles.section}>
        <h3>Roads from here</h3>
        <div className={styles.buttons}>
          {exits.map(({ route, to }) => (
            <button
              key={route.id}
              className={styles.button}
              disabled={busy || !!state.combat}
              onClick={() => void dispatch({ type: 'travel', to: to.id })}
            >
              → {to.name} ({route.hours}h, danger {route.danger})
              {state.location.visited.includes(to.id) ? '' : ' · new'}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.section}>
        <h3>Known places</h3>
        <ul className={styles.list}>
          {world.regions.map((r) => {
            const known = world.locations.filter(
              (l) => l.regionId === r.id && state.location.known.includes(l.id),
            )
            if (known.length === 0) return null
            return (
              <li key={r.id}>
                {r.name}:{' '}
                {known
                  .map(
                    (l) =>
                      `${l.name}${state.location.visited.includes(l.id) ? '' : ' (unvisited)'}`,
                  )
                  .join(', ')}
              </li>
            )
          })}
        </ul>
        <p className={styles.note}>
          Debug only (hidden in the real game): {lockedRoutes} hidden route
          {lockedRoutes === 1 ? '' : 's'} not yet revealed.
        </p>
      </div>
    </SystemWindow>
  )
}

function PeopleWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const people = npcsHere(state)
  const factionName = (id: string | null) =>
    id ? (state.world.factions.find((f) => f.id === id)?.name ?? id) : null

  return (
    <SystemWindow title="PEOPLE">
      {people.length === 0 && <p className={styles.note}>No one is here.</p>}
      <ul className={styles.people}>
        {people.map((npc) => {
          const companion = state.companions.includes(npc.id)
          return (
            <li key={npc.id}>
              <div>
                <strong>{npc.name}</strong>, {npc.role}, age {npcAgeYears(state, npc)}
                {companion && <span className={styles.badge}>companion</span>}
                <div className={styles.note}>
                  {factionName(npc.factionId) ?? 'no faction'} · disposition {npc.disposition}
                  {npc.metAt === null ? ' · not met' : ''}
                </div>
              </div>
              <div className={styles.buttons}>
                <button
                  className={styles.button}
                  disabled={busy}
                  onClick={() => void dispatch({ type: 'talk', npcId: npc.id })}
                >
                  Talk
                </button>
                {state.world.allowCompanions &&
                  (companion ? (
                    <button
                      className={styles.button}
                      disabled={busy}
                      onClick={() => void dispatch({ type: 'dismiss', npcId: npc.id })}
                    >
                      Dismiss
                    </button>
                  ) : (
                    <button
                      className={styles.button}
                      disabled={busy || npc.disposition < RECRUIT_MIN_DISPOSITION}
                      title={`Needs disposition ${RECRUIT_MIN_DISPOSITION}+ and adulthood`}
                      onClick={() => void dispatch({ type: 'recruit', npcId: npc.id })}
                    >
                      Recruit
                    </button>
                  ))}
              </div>
              {npc.memories.length > 0 && (
                <details>
                  <summary className={styles.note}>Memories ({npc.memories.length})</summary>
                  <ul className={styles.list}>
                    {npc.memories.map((m, i) => (
                      <li key={i} className={styles.note}>
                        {m.kind}: {m.text}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          )
        })}
      </ul>
      <p className={styles.note}>
        Presence {effectiveStat(state, 'Presence')}. People alive in the world:{' '}
        {state.npcs.filter((n) => n.alive).length}; died since your birth:{' '}
        {state.npcs.filter((n) => !n.alive).length}.
      </p>
    </SystemWindow>
  )
}

function FactionsWindow({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  return (
    <SystemWindow title="FACTIONS">
      <table className={styles.oddsTable}>
        <tbody>
          {state.world.factions.map((f) => (
            <tr key={f.id} title={f.description}>
              <td>{f.name}</td>
              <td>{state.reputation[f.id] ?? 0}</td>
              <td>
                {[-10, 10].map((delta) => (
                  <button
                    key={delta}
                    className={styles.button}
                    disabled={busy}
                    onClick={() =>
                      void dispatch({ type: 'debug/reputation', factionId: f.id, delta })
                    }
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>The ±10 buttons are debug tools.</p>
    </SystemWindow>
  )
}
