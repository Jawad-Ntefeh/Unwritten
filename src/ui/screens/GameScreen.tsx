import { useState } from 'react'
import { ageInYears, derivedStats, formatDate, type GameState } from '../../engine'
import { useAudio } from '../audioStore'
import { useGame } from '../gameStore'
import { RarityText } from '../system/RarityText'
import { StatusWindow } from '../system/StatusWindow'
import { SystemWindow } from '../system/SystemWindow'
import c from '../system/controls.module.css'
import { CombatView } from '../game/CombatView'
import { CraftActions } from '../game/CraftActions'
import { GrowthActions } from '../game/GrowthActions'
import { InventoryList } from '../game/InventoryActions'
import { Journal } from '../game/JournalView'
import { pendingChoices } from '../game/words'
import { PlaceActions } from '../game/PlaceActions'
import { StoryFeed } from '../game/StoryFeed'
import { ChapterActions } from '../game/ChapterActions'
import { Illustration, Portrait, WorldBanner } from '../art/Portrait'
import { useLifeArt } from '../art/useLifeArt'
import { FateLayer } from '../system/fate/FateLayer'
import styles from './GameScreen.module.css'

/** People now live in the journal, beside Destiny, Knowledge and the Book of Lives. */
const TABS = ['Chapter', 'Place', 'Grow', 'Craft', 'Items', 'Journal'] as const
type Tab = (typeof TABS)[number]

/** On phones only one pane shows at a time. */
const PANES = ['Story', 'Act', 'Status'] as const
type Pane = (typeof PANES)[number]

function Bar({
  label,
  value,
  max,
  kind,
}: {
  label: string
  value: number
  max: number
  kind: string
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value * 100) / max))) : 0
  return (
    <div className={styles.bar} title={`${label} ${value}/${max}`}>
      <span className={styles.barLabel}>
        {label}{' '}
        <span className={c.num}>
          {value}/{max}
        </span>
      </span>
      <span className={`${styles.barFill} ${styles[kind]}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** The top bar's mute toggle (docs/ART_BIBLE.md, Audio, Controls). */
function MuteButton() {
  const muted = useAudio((s) => s.settings.muted)
  const toggle = useAudio((s) => s.toggleMute)
  return (
    <button
      className={c.icon}
      aria-pressed={muted}
      aria-label={muted ? 'Sound off. Turn sound on' : 'Sound on. Mute'}
      title={muted ? 'Sound off' : 'Mute'}
      onClick={toggle}
    >
      {muted ? 'SOUND OFF' : 'SOUND'}
    </button>
  )
}

function TopBar({ state, portrait }: { state: GameState; portrait: string | null }) {
  const max = derivedStats(state)
  const pools = state.character.pools
  return (
    <header className={styles.top}>
      <div className={styles.topPortrait}>
        <Portrait url={portrait} size="small" />
      </div>
      <div className={styles.where}>
        <strong>
          {state.world.name}
          {state.destiny.unwritten && (
            <>
              {' '}
              <RarityText rarity="Unwritten">UNWRITTEN</RarityText>
            </>
          )}
        </strong>
        <span className={c.note}>
          {formatDate(state.clock, state.world.calendar)} · age {Math.floor(ageInYears(state))} ·{' '}
          {state.life.chapter} arc ·{' '}
          {state.saga.episode > 0 ? `Chapter ${state.saga.episode}` : 'Prologue'}
        </span>
      </div>
      <div className={styles.bars}>
        <Bar label="HP" value={pools.hp} max={max.maxHp} kind="hp" />
        <Bar label="Stamina" value={pools.stamina} max={max.maxStamina} kind="stamina" />
        <Bar label="Focus" value={pools.focus} max={max.maxFocus} kind="focus" />
      </div>
      <MuteButton />
    </header>
  )
}

/** The life in progress: story in the middle, actions on the right, status on the left. */
export function GameScreen({ state, onEnd }: { state: GameState; onEnd: () => void }) {
  const [tab, setTab] = useState<Tab>('Chapter')
  const [pane, setPane] = useState<Pane>('Story')
  const interrupt = useGame((s) => s.lastInterrupt)
  const error = useGame((s) => s.error)
  const choices = pendingChoices(state)
  const dead = !state.life.alive
  const art = useLifeArt(state.runId)

  const actions = state.combat ? (
    <CombatView state={state} portrait={art.portrait} />
  ) : (
    <SystemWindow title="ACTIONS">
      <nav className={c.tabs}>
        {TABS.map((t) => (
          <button
            key={t}
            className={`${c.tab} ${t === tab ? c.tabActive : ''}`}
            onClick={() => setTab(t)}
          >
            {t}
            {t === 'Chapter' && choices.length > 0 && tab !== 'Chapter' ? ' •' : ''}
          </button>
        ))}
      </nav>
      {tab === 'Chapter' && <ChapterActions state={state} />}
      {tab === 'Place' && <PlaceActions state={state} />}
      {tab === 'Grow' && <GrowthActions state={state} />}
      {tab === 'Craft' && <CraftActions state={state} />}
      {tab === 'Items' && <InventoryList state={state} />}
      {tab === 'Journal' && <Journal state={state} waiting={choices.length > 0} />}
    </SystemWindow>
  )

  return (
    <FateLayer state={state}>
      <div className={`${styles.screen} ${styles[`show${pane}`]}`}>
        <TopBar state={state} portrait={art.portrait} />
        <div className={styles.columns}>
          <aside className={`${styles.pane} ${styles.status}`}>
            <div className={styles.portraitRow}>
              <Portrait
                url={art.portrait}
                painting={art.paintingPortrait}
                failed={art.failed}
                size="large"
              />
            </div>
            {(art.severance || art.paintingSeverance) && (
              <Illustration
                url={art.severance}
                state={art.paintingSeverance ? 'painting' : art.failed ? 'failed' : 'empty'}
                format="tall"
                label="The moment fate broke"
              />
            )}
            <StatusWindow state={state} />
          </aside>
          <main className={`${styles.pane} ${styles.story}`}>
            {dead && (
              <div className={c.callout}>
                <p className={c.lead}>
                  You died {state.life.causeOfDeath}, at {Math.floor(ageInYears(state))}.
                </p>
                <button className={`${c.button} ${c.primary}`} onClick={onEnd}>
                  Read how your life is remembered
                </button>
              </div>
            )}
            {!dead && interrupt && <p className={`${c.callout} ${c.fate}`}>{interrupt.title}</p>}
            {!dead && choices.length > 0 && tab !== 'Chapter' && !state.combat && (
              <div className={`${c.callout} ${c.fate}`}>
                <p className={c.lead}>Fate asks something of you.</p>
                <button className={c.button} onClick={() => (setTab('Chapter'), setPane('Act'))}>
                  Answer
                </button>
              </div>
            )}
            {error && <p className={c.error}>{error}</p>}
            <WorldBanner
              url={art.world}
              name={state.world.name}
              painting={art.paintingWorld}
              failed={art.failed || art.off}
            />
            <StoryFeed state={state} />
          </main>
          <section className={`${styles.pane} ${styles.act}`}>{!dead && actions}</section>
        </div>
        <nav className={styles.paneBar}>
          {PANES.map((p) => (
            <button
              key={p}
              className={`${c.tab} ${p === pane ? c.tabActive : ''}`}
              onClick={() => setPane(p)}
            >
              {p === 'Act' && state.combat ? 'Fight' : p}
            </button>
          ))}
        </nav>
      </div>
    </FateLayer>
  )
}
