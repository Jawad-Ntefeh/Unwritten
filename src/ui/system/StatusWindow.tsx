import {
  CORE_STATS,
  derivedStats,
  effectiveStat,
  effectiveWorldStat,
  injuryDef,
  originDef,
  PHYSICAL_STATS,
  skillDef,
  skillXpToNext,
  statPointCost,
  talentDef,
  titleDef,
  type GameState,
} from '../../engine'
import { RarityText } from './RarityText'
import styles from './StatusWindow.module.css'
import { SystemWindow } from './SystemWindow'

/**
 * [STATUS] window. Shows only what the player is allowed to know: no pity
 * counters, no evolution requirements.
 */
export function StatusWindow({ state }: { state: GameState }) {
  const { world, character } = state
  const talent = talentDef(world, character.talentId)
  const origin = originDef(world, character.originId)
  const derived = derivedStats(state)

  return (
    <SystemWindow title="STATUS">
      <p className={styles.talent}>
        <span className={styles.label}>Innate Talent</span>
        <RarityText rarity={talent.rarity}>{talent.name}</RarityText>{' '}
        <span className={styles.dim}>[{talent.rarity}]</span>
        <span className={styles.desc}>{talent.description}</span>
      </p>
      <p className={styles.talent}>
        <span className={styles.label}>Born as</span>
        {origin.name}
        <span className={styles.desc}>{origin.description}</span>
      </p>

      <div className={styles.grid}>
        <table className={styles.table}>
          <tbody>
            {CORE_STATS.map((stat) => {
              const p = character.stats[stat]
              return (
                <tr key={stat}>
                  <th>{stat}</th>
                  <td className={styles.value}>{effectiveStat(state, stat)}</td>
                  <td className={styles.dim}>
                    {p.base}+{p.trained}
                    {PHYSICAL_STATS.includes(stat) ? ' · age' : ''}
                  </td>
                  <td className={styles.dim}>
                    {p.xp}/{statPointCost(p.trained)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <table className={styles.table}>
          <tbody>
            <tr>
              <th>HP</th>
              <td className={styles.value}>
                {character.pools.hp}/{derived.maxHp}
              </td>
            </tr>
            <tr>
              <th>Stamina</th>
              <td className={styles.value}>
                {character.pools.stamina}/{derived.maxStamina}
              </td>
            </tr>
            <tr>
              <th>Focus</th>
              <td className={styles.value}>
                {character.pools.focus}/{derived.maxFocus}
              </td>
            </tr>
            {world.worldStats.map((ws) => (
              <tr key={ws.id} title={ws.description}>
                <th>{ws.name}</th>
                <td className={styles.value}>{effectiveWorldStat(state, ws.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {character.injuries.length > 0 && (
        <>
          <h3 className={styles.heading}>Injuries</h3>
          <ul className={styles.list}>
            {character.injuries.map((i) => {
              const def = injuryDef(i.id)
              const effects = Object.entries(def.stats)
                .map(([stat, n]) => `${stat} ${n}`)
                .join(', ')
              return (
                <li key={i.id}>
                  {def.name}{' '}
                  <span className={styles.dim}>
                    {effects} · {i.healsAt === null ? 'permanent' : 'healing'}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <h3 className={styles.heading}>Skills</h3>
      {character.skills.length === 0 ? (
        <p className={styles.dim}>None yet.</p>
      ) : (
        <ul className={styles.list}>
          {character.skills.map((s) => {
            const def = skillDef(world, s.defId)
            const maxed = s.level >= def.maxLevel
            return (
              <li key={s.defId}>
                <RarityText rarity={def.rarity}>{def.name}</RarityText>{' '}
                <span className={styles.dim}>
                  Lv {s.level}
                  {maxed ? ' (max)' : ` · ${s.xp}/${skillXpToNext(s.level)}`} · {def.category}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <h3 className={styles.heading}>Titles</h3>
      {character.titles.length === 0 ? (
        <p className={styles.dim}>None yet.</p>
      ) : (
        <ul className={styles.list}>
          {character.titles.map((t) => {
            const def = titleDef(world, t.defId)
            return (
              <li key={t.defId} title={def.description}>
                <RarityText rarity={def.rarity}>{def.name}</RarityText>
              </li>
            )
          })}
        </ul>
      )}
    </SystemWindow>
  )
}
