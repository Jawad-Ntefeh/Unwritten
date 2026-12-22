import {
  CORE_STATS,
  derivedStats,
  effectiveStat,
  effectiveWorldStat,
  injuryDef,
  originDef,
  PHYSICAL_AGE_PERCENT,
  PHYSICAL_STATS,
  skillDef,
  skillXpToNext,
  STAT_HARD_MAX,
  statHint,
  talentDef,
  titleDef,
  type GameState,
} from '../../engine'
import { Corrupted } from './fate/Corrupted'
import { RarityFrame, RarityText } from './RarityText'
import { StatBar } from './StatBar'
import styles from './StatusWindow.module.css'
import { SystemWindow } from './SystemWindow'

/**
 * [STATUS] window (docs/ART_BIBLE.md, Components): core stats on the left,
 * derived stats on the right, world stats below a divider, small bars.
 * Talent, skills and titles are cards in their rarity frames. Shows only
 * what the player is allowed to know: no pity counters, no evolution
 * requirements.
 */
export function StatusWindow({ state }: { state: GameState }) {
  const { world, character } = state
  const talent = talentDef(world, character.talentId)
  const origin = originDef(world, character.originId)
  const derived = derivedStats(state)
  const pools = [
    ['HP', character.pools.hp, derived.maxHp, 'danger'],
    ['Stamina', character.pools.stamina, derived.maxStamina, 'success'],
    ['Focus', character.pools.focus, derived.maxFocus, 'accent'],
  ] as const

  return (
    <SystemWindow title="STATUS">
      <div className={styles.cards}>
        <RarityFrame rarity={talent.rarity} title={talent.description}>
          <span className={styles.label}>Innate Talent</span>
          <RarityText rarity={talent.rarity}>{talent.name}</RarityText>
          <span className={styles.desc}>
            <Corrupted rarity={talent.rarity} text={talent.description} />
          </span>
        </RarityFrame>
        <div className={styles.origin}>
          <span className={styles.label}>Born as</span>
          {origin.name}
          <span className={styles.desc}>{origin.description}</span>
        </div>
      </div>

      <div className={styles.columns}>
        <dl className={styles.stats} aria-label="Core stats">
          {CORE_STATS.map((stat) => {
            const value = effectiveStat(state, stat)
            const aging =
              PHYSICAL_STATS.includes(stat) && PHYSICAL_AGE_PERCENT[state.life.chapter] < 100
            return (
              <div key={stat} className={styles.stat} title={statHint(state, stat)}>
                <dt>{stat}</dt>
                <dd className={styles.num}>{value}</dd>
                <StatBar value={value} max={STAT_HARD_MAX} />
                <dd className={styles.hint}>
                  {statHint(state, stat)}
                  {aging && ' Age weighs on it.'}
                </dd>
              </div>
            )
          })}
        </dl>
        <dl className={styles.stats} aria-label="Derived stats">
          {pools.map(([label, value, max, tone]) => (
            <div key={label} className={styles.stat}>
              <dt>{label}</dt>
              <dd className={styles.num}>
                {value}
                <span className={styles.of}>/{max}</span>
              </dd>
              <StatBar value={value} max={max} tone={tone} />
            </div>
          ))}
        </dl>
      </div>

      {world.worldStats.length > 0 && (
        <>
          <hr className={styles.divider} />
          <dl className={`${styles.stats} ${styles.world}`} aria-label="World stats">
            {world.worldStats.map((ws) => {
              const value = effectiveWorldStat(state, ws.id)
              return (
                <div key={ws.id} className={styles.stat} title={ws.description}>
                  <dt>{ws.name}</dt>
                  <dd className={styles.num}>{value}</dd>
                  <StatBar value={value} max={STAT_HARD_MAX} tone="quiet" />
                </div>
              )
            })}
          </dl>
        </>
      )}

      {character.injuries.length > 0 && (
        <>
          <h3 className={styles.heading}>[INJURIES]</h3>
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

      <h3 className={styles.heading}>[SKILLS]</h3>
      {character.skills.length === 0 ? (
        <p className={styles.dim}>None yet.</p>
      ) : (
        <ul className={styles.cardList}>
          {character.skills.map((s) => {
            const def = skillDef(world, s.defId)
            const maxed = s.level >= def.maxLevel
            return (
              <li key={s.defId}>
                <RarityFrame rarity={def.rarity} title={def.description}>
                  <div className={styles.cardHead}>
                    <RarityText rarity={def.rarity}>{def.name}</RarityText>
                    <span className={styles.num}>Lv {s.level}</span>
                  </div>
                  <div className={styles.dim}>
                    <Corrupted
                      rarity={def.rarity}
                      text={`${def.category}${maxed ? ' · max level' : ` · ${s.xp}/${skillXpToNext(s.level)} xp`}`}
                    />
                  </div>
                  {!maxed && <StatBar value={s.xp} max={skillXpToNext(s.level)} tone="quiet" />}
                </RarityFrame>
              </li>
            )
          })}
        </ul>
      )}

      <h3 className={styles.heading}>[TITLES]</h3>
      {character.titles.length === 0 ? (
        <p className={styles.dim}>None yet.</p>
      ) : (
        <ul className={styles.cardList}>
          {character.titles.map((t) => {
            const def = titleDef(world, t.defId)
            return (
              <li key={t.defId}>
                <RarityFrame rarity={def.rarity} title={def.description}>
                  <RarityText rarity={def.rarity}>{def.name}</RarityText>
                  <div className={styles.dim}>
                    <Corrupted rarity={def.rarity} text={def.description} />
                  </div>
                </RarityFrame>
              </li>
            )
          })}
        </ul>
      )}
    </SystemWindow>
  )
}
