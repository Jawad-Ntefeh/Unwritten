import { ageInYears, currentScene, journal, type GameState } from '../../engine'
import { useGame } from '../gameStore'
import { ChoiceList } from '../system/ChoiceList'
import { GlitchText } from '../system/fate/GlitchText'
import { offFateOptions, useFate } from '../system/fate/fate'
import c from '../system/controls.module.css'
import { useAct } from './useAct'
import styles from './game.module.css'

/** Log kinds worth retelling in the phone recap of the last chapter. */
const RECAP_KINDS = new Set([
  'episode',
  'event',
  'fated',
  'travel',
  'combat',
  'train',
  'skill',
  'npc',
])

/**
 * The chapter panel: the life told as a manga (src/engine/saga.ts). Each
 * chapter opens on a scene with a few big choices; Fate's questions come
 * first, right here, not in the journal.
 */
export function ChapterActions({ state }: { state: GameState }) {
  const { act, busy } = useAct()
  const { level } = useFate()
  const last = useGame((s) => s.lastEntries)
  const fate = journal(state).find((t) => t.choice)
  const scene = currentScene(state)
  const age = Math.floor(ageInYears(state))
  const recap = last
    .filter((e) => RECAP_KINDS.has(e.kind) && !e.text.startsWith('[debug]'))
    .slice(-6)

  return (
    <div className={styles.chapter}>
      {recap.length > 0 && (
        <div className={styles.recap} aria-label="What just happened">
          {recap.map((e) => (
            <p key={e.seq} className={e.kind === 'episode' ? styles.recapTitle : undefined}>
              {e.text}
            </p>
          ))}
        </div>
      )}
      {fate?.choice ? (
        <div className={`${c.callout} ${c.fate}`} data-choice>
          <h3 className={styles.chapterTitle}>
            <GlitchText text="[FATE]" ghost /> {fate.title}
          </h3>
          <p className={c.lead}>{fate.choice.prompt}</p>
          <ChoiceList
            choices={fate.choice.options.map((o) => ({
              key: o.id,
              label: o.text,
              disabled: busy,
              offFate: level === 3 && offFateOptions(state, fate.id).has(o.id),
              onSelect: () => act({ type: 'fate/choose', threadId: fate.id, optionId: o.id }),
            }))}
          />
        </div>
      ) : scene ? (
        <>
          <header className={styles.chapterHead}>
            <span className={styles.chapterNumber}>Chapter {scene.episode}</span>
            <span className={c.note}>
              {state.life.chapter} arc · age {age}
            </span>
          </header>
          <p className={c.note}>What happens next?</p>
          <ChoiceList
            choices={scene.options.map((o) => ({
              key: o.id,
              label: o.label,
              meta: o.detail,
              disabled: busy,
              onSelect: () => act({ type: 'saga/choose', optionId: o.id }),
            }))}
          />
          {busy && <p className={c.note}>The years turn…</p>}
        </>
      ) : null}
    </div>
  )
}
