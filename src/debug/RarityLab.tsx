import { useState } from 'react'
import {
  BASE_ODDS,
  formatOdds,
  ODDS_SCALE,
  RARITIES,
  rarityAtLeast,
  rarityTable,
  Rng,
  rollRarity,
  ROLL_CATEGORIES,
  type Rarity,
  type RarityRollOptions,
  type RollCategory,
} from '../engine'
import { RarityText } from '../ui/system/RarityText'
import styles from './DebugPanel.module.css'

const SIM_ROLLS = 100_000

interface SimResult {
  counts: Record<Rarity, number>
  epicPlusRate: number
  longestDrought: number
  withPity: boolean
}

/**
 * Shows the exact odds for any roll and simulates many rolls on a scratch
 * generator. Never touches the game's random streams.
 */
export function RarityLab({ defaultLuck }: { defaultLuck: number }) {
  const [category, setCategory] = useState<RollCategory>('skill')
  const [luck, setLuck] = useState(String(defaultLuck))
  const [pity, setPity] = useState('0')
  const [floor, setFloor] = useState<Rarity>('Common')
  const [ceiling, setCeiling] = useState<Rarity>('Unwritten')
  const [unwritten, setUnwritten] = useState('0')
  const [sim, setSim] = useState<SimResult | null>(null)
  const [runs, setRuns] = useState(0)

  const opts: RarityRollOptions = {
    category,
    luck: Number(luck) || 0,
    pity: Math.max(0, Math.floor(Number(pity) || 0)),
    floor,
    ceiling,
    unwrittenWeight: Math.max(0, Math.floor(Number(unwritten) || 0)),
  }
  let table: Record<Rarity, number> | null = null
  let error: string | null = null
  try {
    table = rarityTable(opts)
  } catch (err) {
    error = (err as Error).message
  }

  function simulate(withPity: boolean) {
    const rng = Rng.fromSeed(`rarity-lab/${runs}`)
    setRuns(runs + 1)
    const counts = Object.fromEntries(RARITIES.map((r) => [r, 0])) as Record<Rarity, number>
    let current = opts.pity ?? 0
    let drought = 0
    let longest = 0
    for (let i = 0; i < SIM_ROLLS; i++) {
      const res = rollRarity(rng, { ...opts, pity: withPity ? current : opts.pity })
      counts[res.rarity] += 1
      if (withPity) current = res.pity
      drought = rarityAtLeast(res.rarity, 'Epic') ? 0 : drought + 1
      longest = Math.max(longest, drought)
    }
    const epicPlus = counts.Epic + counts.Legendary + counts.Mythic + counts.Unwritten
    setSim({ counts, epicPlusRate: epicPlus / SIM_ROLLS, longestDrought: longest, withPity })
  }

  const select = (value: Rarity, set: (r: Rarity) => void) => (
    <select value={value} onChange={(e) => set(e.target.value as Rarity)}>
      {RARITIES.map((r) => (
        <option key={r}>{r}</option>
      ))}
    </select>
  )

  return (
    <div className={styles.section}>
      <div className={styles.row}>
        <label className={styles.field}>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value as RollCategory)}>
            {ROLL_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          Luck
          <input className={styles.small} value={luck} onChange={(e) => setLuck(e.target.value)} />
        </label>
        <label className={styles.field}>
          Pity
          <input className={styles.small} value={pity} onChange={(e) => setPity(e.target.value)} />
        </label>
        <label className={styles.field}>
          Floor
          {select(floor, setFloor)}
        </label>
        <label className={styles.field}>
          Ceiling
          {select(ceiling, setCeiling)}
        </label>
        <label className={styles.field}>
          Unwritten wt
          <input
            className={styles.small}
            value={unwritten}
            onChange={(e) => setUnwritten(e.target.value)}
          />
        </label>
      </div>
      {error && <p className={styles.error}>{error}</p>}
      {table && (
        <table className={styles.oddsTable}>
          <thead>
            <tr>
              <th>Rarity</th>
              <th>Base</th>
              <th>Now</th>
              {sim && <th>Simulated</th>}
            </tr>
          </thead>
          <tbody>
            {RARITIES.map((r) => (
              <tr key={r}>
                <td>
                  <RarityText rarity={r} />
                </td>
                <td>{formatOdds(BASE_ODDS[r])}</td>
                <td>{formatOdds(table![r])}</td>
                {sim && <td>{formatOdds((sim.counts[r] * ODDS_SCALE) / SIM_ROLLS)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className={styles.buttons}>
        <button className={styles.button} disabled={!table} onClick={() => simulate(false)}>
          Simulate 100,000 (fixed odds)
        </button>
        <button className={styles.button} disabled={!table} onClick={() => simulate(true)}>
          Simulate 100,000 (with soft pity)
        </button>
      </div>
      {sim && (
        <p className={styles.note}>
          {sim.withPity ? 'With soft pity' : 'Fixed odds'}: Epic or better{' '}
          {(sim.epicPlusRate * 100).toFixed(2)}%, longest run without Epic+: {sim.longestDrought}{' '}
          rolls.
        </p>
      )}
    </div>
  )
}
