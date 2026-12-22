import { useMemo, useState } from 'react'
import {
  ageInYears,
  destinyOutcome,
  effectiveStat,
  formatDate,
  generateWorld,
  hashValue,
  locationById,
  minutesPerYear,
  replay,
  Rng,
  seasonsPerYear,
  STREAM_NAMES,
  type Action,
  type GameState,
} from '../engine'
import { useGame } from '../ui/gameStore'
import { RarityText } from '../ui/system/RarityText'
import { StatusWindow } from '../ui/system/StatusWindow'
import { SystemWindow } from '../ui/system/SystemWindow'
import styles from './DebugPanel.module.css'
import { CombatWindow, InventoryWindow } from './CombatPanel'
import { CraftingPanel } from './CraftingPanel'
import { FateInspector, JournalWindow } from './DestinyPanel'
import { EffectsPanel } from './EffectsPanel'
import { SoundBoard } from './SoundBoard'
import { ChronicleWindow } from './ChroniclePanel'
import { StorySettingsWindow } from '../ui/StorySettings'
import { ArtSettingsWindow } from '../ui/ArtSettings'
import { ArtDebugWindow } from './ArtDebug'
import { GrowthControls } from './GrowthControls'
import { WorldPanel } from './WorldPanel'
import { GENRES } from '../content/genres'
import { TEST_WORLD } from '../content/testWorld'
import { RarityLab } from './RarityLab'
import { PotentialWindow } from './PotentialPanel'
import { BalanceWindow } from './BalancePanel'
import { clearHash } from './useHashFlag'

function timeButtons(seasonsInYear: number): { label: string; action: Action }[] {
  return [
    { label: 'Scene +10m', action: { type: 'scene', minutes: 10 } },
    { label: 'Scene +1h', action: { type: 'scene', minutes: 60 } },
    { label: 'Scene +4h', action: { type: 'scene', minutes: 240 } },
    { label: 'Daily +8h', action: { type: 'daily', hours: 8 } },
    { label: 'Daily +1d', action: { type: 'daily', hours: 24 } },
    { label: 'Daily +1w', action: { type: 'daily', hours: 168 } },
    { label: 'Skip 1 season', action: { type: 'skip', seasons: 1 } },
    { label: 'Skip 1 year', action: { type: 'skip', seasons: seasonsInYear } },
    { label: 'Skip 5 years', action: { type: 'skip', seasons: 5 * seasonsInYear } },
    { label: 'Skip 10 years', action: { type: 'skip', seasons: 10 * seasonsInYear } },
  ]
}

/** Developer panel. Opens only when the URL ends with #debug. */
export function DebugPanel() {
  const status = useGame((s) => s.status)
  const state = useGame((s) => s.state)
  const error = useGame((s) => s.error)

  return (
    <div className={styles.overlay} role="dialog" aria-label="Debug panel">
      {status === 'active' && state?.combat && <CombatWindow state={state} />}
      <SystemWindow
        title="DEBUG"
        actions={
          <button className={styles.button} onClick={clearHash}>
            Close
          </button>
        }
      >
        {error && <p className={styles.error}>{error}</p>}
        {status === 'loading' && <p>Loading save…</p>}
        {(status === 'error' || status === 'outdated') && <BrokenSave status={status} />}
        {status === 'none' && <NewRun />}
        {status === 'active' && state && <ActiveRun state={state} />}
      </SystemWindow>
      <BalanceWindow />
      {status === 'active' && state && <ChronicleWindow state={state} />}
      {status === 'active' && state && <JournalWindow state={state} />}
      {status === 'active' && state && <InventoryWindow state={state} />}
      {status === 'active' && state && <CraftingPanel state={state} />}
      {status === 'active' && state && <StatusWindow state={state} />}
      <PotentialWindow state={status === 'active' ? state : null} />
      {status === 'active' && state && <WorldPanel state={state} />}
      <StorySettingsWindow />
      <ArtSettingsWindow />
      <ArtDebugWindow />
      <SystemWindow title="RARITY LAB">
        <RarityLab
          key={state?.runId ?? 'none'}
          defaultLuck={state ? effectiveStat(state, 'Luck') : 10}
        />
      </SystemWindow>
    </div>
  )
}

function BrokenSave({ status }: { status: 'error' | 'outdated' }) {
  const abandonRun = useGame((s) => s.abandonRun)
  const busy = useGame((s) => s.busy)
  return (
    <div className={styles.section}>
      <p>
        {status === 'outdated'
          ? 'This life was saved by an older version of the game and cannot continue.'
          : 'The save could not be loaded.'}
      </p>
      <button
        className={`${styles.button} ${styles.danger}`}
        disabled={busy}
        onClick={() => {
          if (window.confirm('Abandon this life? It is deleted for good.')) void abandonRun()
        }}
      >
        Abandon life
      </button>
    </div>
  )
}

function NewRun() {
  const startRun = useGame((s) => s.startRun)
  const busy = useGame((s) => s.busy)
  const [seed, setSeed] = useState('')
  const [worldChoice, setWorldChoice] = useState('test')
  const start = () => {
    const genre = GENRES.find((g) => g.id === worldChoice)
    void startRun({ seed, world: genre ? (s: string) => generateWorld(genre, s) : TEST_WORLD })
  }
  return (
    <div className={styles.section}>
      <p>No life in progress.</p>
      <label className={styles.field}>
        Seed (blank = random)
        <input
          value={seed}
          onChange={(e) => setSeed(e.target.value)}
          placeholder="e.g. ashmere-1"
        />
      </label>
      <label className={styles.field}>
        World
        <select value={worldChoice} onChange={(e) => setWorldChoice(e.target.value)}>
          <option value="test">Handmade test world (fixed map)</option>
          {GENRES.map((g) => (
            <option key={g.id} value={g.id}>
              Generated: {g.genre} (from the seed)
            </option>
          ))}
        </select>
      </label>
      <button className={styles.button} disabled={busy} onClick={start}>
        Start test life
      </button>
    </div>
  )
}

function ActiveRun({ state }: { state: GameState }) {
  const dispatch = useGame((s) => s.dispatch)
  const abandonRun = useGame((s) => s.abandonRun)
  const busy = useGame((s) => s.busy)
  const history = useGame((s) => s.history)
  const lastInterrupt = useGame((s) => s.lastInterrupt)
  const cal = state.world.calendar
  const age = ageInYears(state)
  // Leaves out the random run id, so two lives from the same seed and actions match.
  const lifeHash = useMemo(() => hashValue({ ...state, runId: '' }), [state])

  return (
    <>
      <dl className={styles.facts}>
        <dt>Seed</dt>
        <dd>{state.seed}</dd>
        <dt>World</dt>
        <dd>
          {state.world.name} ({state.world.genre})
        </dd>
        <dt>Location</dt>
        <dd>{locationById(state.world, state.location.current).name}</dd>
        <dt>Date</dt>
        <dd>{formatDate(state.clock, cal)}</dd>
        <dt>Born</dt>
        <dd>{formatDate(state.life.birthTime, cal)}</dd>
        <dt>Age</dt>
        <dd>
          {Math.floor(age)} years ({age.toFixed(2)}) of ~{state.world.lifespanYears}
        </dd>
        <dt>Chapter</dt>
        <dd>{state.life.chapter}</dd>
        <dt>Rarest find</dt>
        <dd>
          {state.rarestFind ? (
            <RarityText rarity={state.rarestFind.rarity}>{state.rarestFind.label}</RarityText>
          ) : (
            'none'
          )}
        </dd>
        <dt>Actions</dt>
        <dd>{state.actionCount}</dd>
        <dt>Life hash</dt>
        <dd className={styles.mono}>{lifeHash}</dd>
      </dl>

      {!state.life.alive && (
        <p className={styles.error}>
          This life has ended: {state.life.causeOfDeath} (
          {formatDate(state.life.deathTime ?? state.clock, cal)}, age {Math.floor(age)}). Ending:{' '}
          {destinyOutcome(state).type} (see [CHRONICLE]). Nothing more can be done; abandon it to
          start again.
        </p>
      )}

      {lastInterrupt && (
        <p className={styles.interrupt}>Interrupted by fate: {lastInterrupt.title}</p>
      )}

      <div className={styles.section}>
        <h3>Time</h3>
        <div className={styles.buttons}>
          {timeButtons(seasonsPerYear(cal)).map((b) => (
            <button
              key={b.label}
              className={styles.button}
              disabled={busy}
              onClick={() => void dispatch(b.action)}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <GrowthControls state={state} />
      <FateControls />
      <FateInspector state={state} />
      <EffectsPanel />
      <SoundBoard />

      <div className={styles.section}>
        <h3>Pending events ({state.scheduled.length})</h3>
        <ul className={styles.list}>
          {state.scheduled.map((e) => (
            <li key={e.id}>
              {formatDate(e.at, cal)}: {e.title} ({e.kind})
            </li>
          ))}
        </ul>
      </div>

      <ReplayCheck state={state} history={history} />
      <RngInspector state={state} />

      <div className={styles.section}>
        <h3>Life log (newest first)</h3>
        <ol className={styles.log} reversed>
          {state.log
            .slice(-40)
            .reverse()
            .map((e) => (
              <li key={e.seq}>
                <span className={styles.logMeta}>
                  {formatDate(e.at, cal)} · {e.kind}
                </span>
                {e.text}
              </li>
            ))}
        </ol>
      </div>

      <details className={styles.section}>
        <summary>Raw state JSON</summary>
        <pre className={styles.pre}>{JSON.stringify(state, null, 2)}</pre>
      </details>

      <div className={styles.section}>
        <button
          className={`${styles.button} ${styles.danger}`}
          disabled={busy}
          onClick={() => {
            if (window.confirm('Abandon this life? It is deleted for good.')) void abandonRun()
          }}
        >
          Abandon life
        </button>
        <p className={styles.note}>Age per year: {minutesPerYear(cal).toLocaleString()} minutes.</p>
      </div>
    </>
  )
}

function FateControls() {
  const dispatch = useGame((s) => s.dispatch)
  const busy = useGame((s) => s.busy)
  const [days, setDays] = useState('100')
  const [title, setTitle] = useState('A stranger in grey returns')
  return (
    <div className={styles.section}>
      <h3>Schedule a fated event</h3>
      <div className={styles.row}>
        <label className={styles.field}>
          In days
          <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        <label className={styles.field}>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>
      <button
        className={styles.button}
        disabled={busy}
        onClick={() =>
          void dispatch({ type: 'debug/scheduleFated', inDays: Number(days), title: title.trim() })
        }
      >
        Schedule
      </button>
    </div>
  )
}

function ReplayCheck({ state, history }: { state: GameState; history: Action[] }) {
  const [result, setResult] = useState<string | null>(null)
  return (
    <div className={styles.section}>
      <h3>Determinism</h3>
      {state.migratedFrom !== null && (
        <p className={styles.note}>
          This life was migrated from save version {state.migratedFrom} to the new growth rules, so
          replaying its actions from the seed cannot rebuild it. Start a new life to check.
        </p>
      )}
      <button
        className={styles.button}
        onClick={() => {
          const rebuilt = replay(
            { runId: state.runId, seed: state.seed, world: state.world },
            history,
          )
          const ok = hashValue(rebuilt) === hashValue(state)
          setResult(
            ok
              ? `PASS: replaying ${history.length} actions from the seed rebuilds this exact state.`
              : 'FAIL: replay does not match the saved state.',
          )
        }}
      >
        Replay from seed
      </button>
      {result && <p className={result.startsWith('PASS') ? styles.pass : styles.error}>{result}</p>}
    </div>
  )
}

function RngInspector({ state }: { state: GameState }) {
  const [sample, setSample] = useState<number[] | null>(null)
  const used = STREAM_NAMES.filter((n) => state.rng[n])
  return (
    <div className={styles.section}>
      <h3>RNG streams</h3>
      <ul className={styles.list}>
        {used.length === 0 && <li>No stream used since birth.</li>}
        {used.map((n) => (
          <li key={n} className={styles.mono}>
            {n}: {state.rng[n]!.map((x) => x.toString(16).padStart(8, '0')).join(' ')}
          </li>
        ))}
      </ul>
      <button
        className={styles.button}
        onClick={() => {
          // Scratch generator: does not touch the game's streams.
          const rng = Rng.fromSeed(`${state.seed}/debug-sample`)
          const counts = [0, 0, 0, 0, 0, 0]
          for (let i = 0; i < 60000; i++) counts[rng.int(0, 5)]! += 1
          setSample(counts)
        }}
      >
        Roll 60,000 d6 (sample)
      </button>
      {sample && (
        <p className={styles.mono}>
          {sample.map((c, i) => `${i + 1}: ${c}`).join(' · ')} (expect ~10,000 each)
        </p>
      )}
    </div>
  )
}
