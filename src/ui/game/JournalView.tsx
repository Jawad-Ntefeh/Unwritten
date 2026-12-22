import { useState } from 'react'
import {
  journal,
  knowledgeLevel,
  knowledgeXpToNext,
  knownRecipes,
  locationById,
  type GameState,
} from '../../engine'
import { BookEntries } from '../screens/BookScreen'
import { ChoiceList } from '../system/ChoiceList'
import { offFateOptions, useFate } from '../system/fate/fate'
import { StatBar } from '../system/StatBar'
import c from '../system/controls.module.css'
import { useAct } from './useAct'
import { feeling } from './words'

const PAGES = ['Destiny', 'People', 'Knowledge', 'Book of Lives'] as const
type Page = (typeof PAGES)[number]

/** The journal (docs/ART_BIBLE.md, Components): Destiny, People, Knowledge, Book of Lives. */
export function Journal({ state, waiting }: { state: GameState; waiting: boolean }) {
  const [page, setPage] = useState<Page>('Destiny')
  return (
    <>
      <nav className={c.tabs} aria-label="Journal pages">
        {PAGES.map((p) => (
          <button
            key={p}
            className={`${c.tab} ${p === page ? c.tabActive : ''}`}
            aria-pressed={p === page}
            onClick={() => setPage(p)}
          >
            {p}
            {p === 'Destiny' && waiting ? ' •' : ''}
          </button>
        ))}
      </nav>
      {page === 'Destiny' && <DestinyPage state={state} />}
      {page === 'People' && <PeoplePage state={state} />}
      {page === 'Knowledge' && <KnowledgePage state={state} />}
      {page === 'Book of Lives' && <BookEntries />}
    </>
  )
}

/** What the player has learned: fields of knowledge, recipes, places. */
export function KnowledgePage({ state }: { state: GameState }) {
  const { world } = state
  const recipes = knownRecipes(state)
  const places = state.location.known.map((id) => locationById(world, id))
  return (
    <>
      <h3 className={c.heading}>Fields</h3>
      <ul className={c.plain}>
        {world.knowledge.map((k) => {
          const level = knowledgeLevel(state, k.id)
          const xp = state.knowledge[k.id]?.xp ?? 0
          return (
            <li key={k.id} title={k.description}>
              <strong>{k.name}</strong> <span className={c.num}>{level}</span>
              <span className={c.note}>{level >= 10 ? ' (mastered)' : ''}</span>
              {level < 10 && <StatBar value={xp} max={knowledgeXpToNext(level)} tone="quiet" />}
              <div className={c.note}>{k.description}</div>
            </li>
          )
        })}
      </ul>
      <div className={c.section}>
        <h3 className={c.heading}>Recipes</h3>
        {recipes.length === 0 && <p className={c.note}>You know no recipes yet.</p>}
        <ul className={c.list}>
          {recipes.map((r) => (
            <li key={r.id}>{r.name}</li>
          ))}
        </ul>
      </div>
      <div className={c.section}>
        <h3 className={c.heading}>Places</h3>
        <ul className={c.list}>
          {places.map((l) => (
            <li key={l.id}>
              {l.name}{' '}
              <span className={c.note}>
                {l.kind}
                {state.location.visited.includes(l.id) ? '' : ' · not yet visited'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

const STATE_LABEL = {
  Pending: 'unfolding',
  Fulfilled: 'fulfilled',
  Bent: 'bent',
  Severed: 'severed',
  Faded: 'faded',
} as const

/**
 * The destiny page: only threads the player has discovered. Defiance and
 * fate pressure never appear here.
 */
export function DestinyPage({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const { level } = useFate()
  const page = journal(state)
  return (
    <>
      {state.destiny.unwritten && (
        <p className={c.callout}>No fate holds you now. You are Unwritten.</p>
      )}
      {page.length === 0 && (
        <p className={c.note}>The pages are blank. Your fate has not shown itself yet.</p>
      )}
      <ul className={c.plain}>
        {page.map((t) => (
          <li key={t.id}>
            <strong>{t.title}</strong> <span className={c.note}>({STATE_LABEL[t.state]})</span>
            <div className={c.note}>{t.text}</div>
            {t.answered && <div className={c.note}>You chose: {t.answered}</div>}
            {t.choice && (
              <FateChoice
                prompt={t.choice.prompt}
                choices={t.choice.options.map((o) => ({
                  key: o.id,
                  label: o.text,
                  disabled: busy || !state.life.alive,
                  // Fracture: a faint shimmer on the choices that turn from fate.
                  offFate: level === 3 && offFateOptions(state, t.id).has(o.id),
                  onSelect: () => act({ type: 'fate/choose', threadId: t.id, optionId: o.id }),
                }))}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function FateChoice({
  prompt,
  choices,
}: {
  prompt: string
  choices: Parameters<typeof ChoiceList>[0]['choices']
}) {
  return (
    <div className={`${c.callout} ${c.fate}`} data-choice>
      <p className={c.lead}>{prompt}</p>
      <ChoiceList choices={choices} />
    </div>
  )
}

/** People the player has met, and the factions they know of. */
export function PeoplePage({ state }: { state: GameState }) {
  const { world } = state
  const met = state.npcs.filter((n) => n.metAt !== null)
  const place = (id: string) => world.locations.find((l) => l.id === id)?.name ?? id
  return (
    <>
      <h3 className={c.heading}>Factions</h3>
      <ul className={c.plain}>
        {world.factions.map((f) => {
          const rep = state.reputation[f.id] ?? 0
          return (
            <li key={f.id} title={f.description}>
              <strong>{f.name}</strong>{' '}
              <span className={c.note}>
                {rep >= 50
                  ? 'honoured'
                  : rep >= 15
                    ? 'well regarded'
                    : rep > -15
                      ? 'unknown to them'
                      : rep > -50
                        ? 'distrusted'
                        : 'hated'}
              </span>
            </li>
          )
        })}
      </ul>
      <div className={c.section}>
        <h3 className={c.heading}>People you know</h3>
        {met.length === 0 && <p className={c.note}>You have met no one yet.</p>}
        <ul className={c.plain}>
          {met.map((n) => (
            <li key={n.id}>
              <strong>{n.name}</strong>, {n.role}
              {state.companions.includes(n.id) && <span className={c.badge}>companion</span>}
              <div className={c.note}>
                {n.alive
                  ? `${feeling(n.disposition)} · last seen in ${place(n.locationId)}`
                  : 'dead'}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
