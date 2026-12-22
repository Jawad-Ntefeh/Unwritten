import { useMemo, useState } from 'react'
import {
  checkPacing,
  checkTargets,
  fightWorld,
  POLICIES,
  POLICY_INFO,
  RARITY_ORDER,
  samplesToCsv,
  STANCE_INFO,
  STANCES,
  summarize,
  summarizeFights,
  summarizePacing,
  UPBRINGINGS,
  type FateStance,
  type Policy,
  type BatchSummary,
  type Spread,
  type Upbringing,
} from '../balance'
import { GENRES } from '../content/genres'
import { RarityText } from '../ui/system/RarityText'
import { SystemWindow } from '../ui/system/SystemWindow'
import { downloadText } from './download'
import styles from './DebugPanel.module.css'
import { useBalanceJob } from './useBalanceJob'

const fmt = (s: Spread) => `${s.median} (p10 ${s.p10}, p90 ${s.p90}, ${s.min}–${s.max})`

function Bars({
  data,
  order,
}: {
  data: Partial<Record<string, number>>
  order?: readonly string[]
}) {
  const keys = (order ?? Object.keys(data)).filter((k) => (data[k] ?? 0) > 0)
  const total = keys.reduce((s, k) => s + (data[k] ?? 0), 0)
  return (
    <ul className={styles.bars}>
      {keys.map((k) => {
        const pct = total ? Math.round(((data[k] ?? 0) * 1000) / total) / 10 : 0
        return (
          <li key={k}>
            <span className={styles.barKey}>
              {RARITY_ORDER.includes(k as never) && k !== 'none' ? (
                <RarityText rarity={k as never}>{k}</RarityText>
              ) : (
                k
              )}
            </span>
            <span className={styles.barTrack}>
              <span className={styles.barFill} style={{ width: `${pct}%` }} />
            </span>
            <span className={styles.barValue}>
              {data[k]} · {pct}%
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const THREAD_COLUMNS = ['Fulfilled', 'Bent', 'Severed', 'Faded', 'Pending'] as const

/** How each thread ended across the batch, as shares of the lives it was woven into. */
function ThreadTable({ rows }: { rows: BatchSummary['byThread'] }) {
  const ids = Object.keys(rows).sort()
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Thread</th>
          <th>Woven</th>
          {THREAD_COLUMNS.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ids.map((id) => {
          const row = rows[id]!
          return (
            <tr key={id}>
              <td>{id}</td>
              <td>{row.woven}</td>
              {THREAD_COLUMNS.map((c) => (
                <td key={c}>{Math.round(((row[c] ?? 0) * 100) / row.woven)}%</td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Progress({
  done,
  total,
  onCancel,
}: {
  done: number
  total: number
  onCancel: () => void
}) {
  return (
    <p className={styles.note}>
      Running… {done}/{total}{' '}
      <button className={styles.button} onClick={onCancel}>
        Stop
      </button>
    </p>
  )
}

/** Many lives played by bots, summed up and checked against the design targets. */
function LifeSimulator() {
  const [genreId, setGenreId] = useState(GENRES[0]!.id)
  const [lives, setLives] = useState('50')
  const [policy, setPolicy] = useState<Policy>('adventurer')
  const [stance, setStance] = useState<FateStance>('random')
  const [seed, setSeed] = useState('balance')
  const job = useBalanceJob()
  const samples = job.reply?.type === 'lives-done' ? job.reply.samples : null
  const summary = useMemo(() => (samples ? summarize(samples) : null), [samples])
  const targets = summary ? checkTargets(summary, policy, stance) : []
  const count = Math.min(1000, Math.max(1, Math.floor(Number(lives) || 1)))

  return (
    <div className={styles.section}>
      <h3>Life simulator</h3>
      <div className={styles.row}>
        <label className={styles.field}>
          Genre
          <select value={genreId} onChange={(e) => setGenreId(e.target.value)}>
            {GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.genre}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Bot
          <select value={policy} onChange={(e) => setPolicy(e.target.value as Policy)}>
            {POLICIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Fate choices
          <select value={stance} onChange={(e) => setStance(e.target.value as FateStance)}>
            {STANCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Lives
          <input value={lives} onChange={(e) => setLives(e.target.value)} size={5} />
        </label>
        <label className={styles.field}>
          Seed
          <input value={seed} onChange={(e) => setSeed(e.target.value)} size={10} />
        </label>
      </div>
      <p className={styles.note}>
        {POLICY_INFO[policy]} {policy !== 'drifter' && STANCE_INFO[stance]} Each life gets its own
        world.
      </p>
      <div className={styles.buttons}>
        <button
          className={styles.button}
          disabled={job.running}
          onClick={() =>
            job.start({
              type: 'lives',
              genreId,
              baseSeed: seed || 'balance',
              lives: count,
              policy,
              stance,
            })
          }
        >
          Simulate {count} lives
        </button>
      </div>
      {job.progress && <Progress {...job.progress} onCancel={job.cancel} />}
      {job.note && <p className={styles.note}>{job.note}</p>}
      {job.error && <p className={styles.error}>{job.error}</p>}
      {summary && samples && (
        <>
          <h3>Targets</h3>
          <ul className={styles.list}>
            {targets.map((t) => (
              <li key={t.id} className={t.ok ? styles.pass : styles.error}>
                {t.ok ? '✓' : '✗'} {t.label}: {t.detail}
              </li>
            ))}
          </ul>
          <h3>Results ({summary.lives} lives)</h3>
          <dl className={styles.facts}>
            <dt>Age at death</dt>
            <dd>{fmt(summary.age)}</dd>
            <dt>Died in combat</dt>
            <dd>{summary.combatDeathRate}%</dd>
            <dt>Threads</dt>
            <dd>
              {summary.threadsFulfilledRate}% fulfilled · {summary.threadsBentRate}% bent ·{' '}
              {summary.threadsSeveredRate}% severed · {summary.threadsFadedRate}% faded
            </dd>
            <dt>Unwritten</dt>
            <dd>{summary.unwrittenRate}%</dd>
            <dt>Skills</dt>
            <dd>
              {fmt(summary.skills)}; best level {fmt(summary.maxSkillLevel)}
            </dd>
            <dt>Titles</dt>
            <dd>{fmt(summary.titles)}</dd>
            <dt>Awakened</dt>
            <dd>{summary.awakenedRate}%</dd>
            <dt>Fights</dt>
            <dd>
              {fmt(summary.fights)}; won {summary.fightWinRate}%, fled {summary.fleeRate}%
            </dd>
            <dt>Actions</dt>
            <dd>
              {fmt(summary.actions)}; refused {summary.refusedRate}%
            </dd>
          </dl>
          <h3>Threads, one by one</h3>
          <ThreadTable rows={summary.byThread} />
          <h3>Endings</h3>
          <Bars data={summary.endings} />
          <h3>Causes of death</h3>
          <Bars data={summary.causes} />
          <h3>Rarest find</h3>
          <Bars data={summary.rarestFind} order={RARITY_ORDER} />
          <h3>Innate talent</h3>
          <Bars data={summary.talentRarity} order={RARITY_ORDER} />
          <div className={styles.buttons}>
            <button
              className={styles.button}
              onClick={() =>
                downloadText(
                  `unwritten-lives-${policy}-${stance}-${seed}.csv`,
                  samplesToCsv(samples),
                  'text/csv',
                )
              }
            >
              Download CSV
            </button>
            <button
              className={styles.button}
              onClick={() =>
                downloadText(
                  `unwritten-lives-${policy}-${stance}-${seed}.json`,
                  JSON.stringify(
                    { genreId, policy, stance, seed, summary, targets, samples },
                    null,
                    2,
                  ),
                  'application/json',
                )
              }
            >
              Download JSON
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** One enemy against many people of a chosen age. */
function FightSimulator() {
  const [genreId, setGenreId] = useState(GENRES[0]!.id)
  const [worldSeed, setWorldSeed] = useState('arena')
  const template = GENRES.find((g) => g.id === genreId) ?? GENRES[0]!
  const world = useMemo(() => fightWorld({ template, worldSeed }), [template, worldSeed])
  const enemies = [...world.enemies].sort((a, b) => a.tier - b.tier)
  const [enemyId, setEnemyId] = useState(enemies[0]?.id ?? '')
  const [age, setAge] = useState('20')
  const [fights, setFights] = useState('40')
  const [upbringing, setUpbringing] = useState<Upbringing>('idle')
  const job = useBalanceJob()
  const samples = job.reply?.type === 'fights-done' ? job.reply.samples : null
  const summary = useMemo(() => (samples ? summarizeFights(samples) : null), [samples])
  const enemy = enemies.find((e) => e.id === enemyId) ?? enemies[0]
  const n = Math.min(500, Math.max(1, Math.floor(Number(fights) || 1)))
  const years = Math.min(120, Math.max(1, Math.floor(Number(age) || 1)))

  return (
    <div className={styles.section}>
      <h3>Fight simulator</h3>
      <div className={styles.row}>
        <label className={styles.field}>
          Genre
          <select value={genreId} onChange={(e) => setGenreId(e.target.value)}>
            {GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.genre}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Enemy
          <select value={enemy?.id ?? ''} onChange={(e) => setEnemyId(e.target.value)}>
            {enemies.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} (tier {e.tier})
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Age
          <input value={age} onChange={(e) => setAge(e.target.value)} size={4} />
        </label>
        <label className={styles.field}>
          Raised
          <select value={upbringing} onChange={(e) => setUpbringing(e.target.value as Upbringing)}>
            {UPBRINGINGS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Fights
          <input value={fights} onChange={(e) => setFights(e.target.value)} size={4} />
        </label>
        <label className={styles.field}>
          World seed
          <input value={worldSeed} onChange={(e) => setWorldSeed(e.target.value)} size={8} />
        </label>
      </div>
      {enemy && (
        <p className={styles.note}>
          {enemy.name}: HP {enemy.hp}, attack {enemy.attack}, defence {enemy.defense}, agility{' '}
          {enemy.agility}. Each fight is a new person of that age, rested, with the bot's tactics
          (heal when low, flee when losing, strongest attack otherwise).
        </p>
      )}
      <button
        className={styles.button}
        disabled={job.running || !enemy}
        onClick={() =>
          job.start({
            type: 'fights',
            genreId,
            worldSeed,
            enemyId: enemy!.id,
            age: years,
            fights: n,
            upbringing,
          })
        }
      >
        Simulate {n} fights
      </button>
      {job.progress && <Progress {...job.progress} onCancel={job.cancel} />}
      {job.note && <p className={styles.note}>{job.note}</p>}
      {job.error && <p className={styles.error}>{job.error}</p>}
      {summary && (
        <dl className={styles.facts}>
          <dt>Won</dt>
          <dd>{summary.wonRate}%</dd>
          <dt>Fled</dt>
          <dd>{summary.fledRate}%</dd>
          <dt>Died</dt>
          <dd>{summary.diedRate}%</dd>
          <dt>Rounds</dt>
          <dd>{fmt(summary.rounds)}</dd>
          <dt>HP left</dt>
          <dd>{fmt(summary.hpLeft)}%</dd>
          {summary.diedBefore > 0 && (
            <>
              <dt>Died young</dt>
              <dd>{summary.diedBefore} never reached that age</dd>
            </>
          )}
        </dl>
      )}
    </div>
  )
}

/** Stat pacing: a greedy trainer's lives, measured against hidden potential. */
function PacingSimulator() {
  const [genreId, setGenreId] = useState(GENRES[0]!.id)
  const [lives, setLives] = useState('100')
  const [seed, setSeed] = useState('pace')
  const job = useBalanceJob()
  const samples = job.reply?.type === 'pacing-done' ? job.reply.samples : null
  const summary = useMemo(() => (samples ? summarizePacing(samples) : null), [samples])
  const count = Math.min(1000, Math.max(1, Math.floor(Number(lives) || 1)))

  return (
    <div className={styles.section}>
      <h3>Stat pacing</h3>
      <div className={styles.row}>
        <label className={styles.field}>
          Genre
          <select value={genreId} onChange={(e) => setGenreId(e.target.value)}>
            {GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.genre}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Lives
          <input value={lives} onChange={(e) => setLives(e.target.value)} inputMode="numeric" />
        </label>
        <label className={styles.field}>
          Seed
          <input value={seed} onChange={(e) => setSeed(e.target.value)} />
        </label>
      </div>
      <p className={styles.note}>
        {POLICY_INFO.greedy} Shares are of each stat&apos;s hidden potential. No Fate Threads.
      </p>
      <div className={styles.buttons}>
        <button
          className={styles.button}
          disabled={job.running}
          onClick={() =>
            job.start({ type: 'pacing', genreId, baseSeed: seed || 'pace', lives: count })
          }
        >
          Simulate {count} lives
        </button>
      </div>
      {job.progress && <Progress {...job.progress} onCancel={job.cancel} />}
      {job.note && <p className={styles.note}>{job.note}</p>}
      {job.error && <p className={styles.error}>{job.error}</p>}
      {summary && samples && (
        <>
          <ul className={styles.list}>
            {checkPacing(summary).map((t) => (
              <li key={t.id} className={t.ok ? styles.pass : styles.error}>
                {t.ok ? '✓' : '✗'} {t.label}: {t.detail}
              </li>
            ))}
          </ul>
          <dl className={styles.facts}>
            <dt>Childhood, highest stat</dt>
            <dd>{fmt(summary.childhoodMax)}</dd>
            <dt>Trained stat, end of Youth</dt>
            <dd>{fmt(summary.youthEnd)}</dd>
            <dt>Trained stat, Prime peak</dt>
            <dd>{fmt(summary.primePeak)}</dd>
            <dt>Peak 85–95%</dt>
            <dd>{summary.peakInBandRate}%</dd>
            <dt>Reached 100%</dt>
            <dd>{summary.reachedFullRate}%</dd>
            <dt>Past birth potential</dt>
            <dd>{summary.exceededRate}%</dd>
          </dl>
        </>
      )}
    </div>
  )
}

/** [BALANCE] window: simulators for tuning. Never touches the life in progress. */
export function BalanceWindow() {
  return (
    <SystemWindow title="BALANCE">
      <p className={styles.note}>
        Simulations run in the background on their own seeds; the life in progress is never touched.
        The same settings always give the same numbers.
      </p>
      <LifeSimulator />
      <PacingSimulator />
      <FightSimulator />
    </SystemWindow>
  )
}
