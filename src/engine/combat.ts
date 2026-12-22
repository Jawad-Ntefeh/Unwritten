import { addItem, die, itemDef, maybeInjure, removeItem, requireUsable, consumeItem } from './body'
import {
  addSkillXp,
  derivedStats,
  effectiveStat,
  findSkill,
  hasPassive,
  noteFind,
  pickByRarity,
  RuleError,
  skillDef,
  type StepContext,
} from './character'
import { gearBonus } from './crafting'
import { addDefiance, unwrittenWeight } from './destiny'
import { INJURY_CHANCE, INJURY_HP_PERCENT } from './injuries'
import { rollRarity } from './rarity'
import type { CombatState, EnemyDef, GameState, SkillDef } from './state'
import type { Location, Region } from './worldTypes'

/**
 * Turn-based combat. Each round, everyone acts once in Agility order (ties go
 * to the player). The engine runs enemy turns up to the player's turn, then
 * waits for a combat action. Enemies are fixed per region, never scaled.
 */

/** Minutes each combat action takes. */
export const COMBAT_ACTION_MINUTES = 1
export const STRIKE = { name: 'Strike', tags: ['blunt'], power: 4, scaling: 'Body' } as const
/** Power bonus per skill level above 1, in percent. */
export const SKILL_LEVEL_POWER_PERCENT = 10
export const WEAK_BONUS_PERCENT = 50
export const RESIST_PENALTY_PERCENT = 50
export const COMBO_BONUS_PERCENT = 30
export const CRIT_BASE_PERCENT = 5
export const CRIT_DAMAGE_PERCENT = 150
export const DEFEND_DAMAGE_PERCENT = 50
export const DEFEND_STAMINA = 3
/** Skill XP gained each time a skill is used in combat. */
export const COMBAT_SKILL_XP = 20
/** Chance per point of danger of an ambush on arrival, and per 4h block while exploring. */
export const AMBUSH_PERCENT_PER_DANGER = 3
export const EXPLORE_PERCENT_PER_DANGER = 5
export const EXPLORE_BLOCK_HOURS = 4

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function enemyDef(state: GameState, id: string): EnemyDef {
  const def = state.world.enemies.find((e) => e.id === id)
  if (!def) throw new RuleError(`Unknown enemy: ${id}`)
  return def
}

/** Enemies of a region that can appear at a given danger. */
export function enemiesFor(state: GameState, region: Region, danger: number): EnemyDef[] {
  return region.enemies.map((id) => enemyDef(state, id)).filter((e) => e.tier <= danger + 1)
}

/** Rolls whether an encounter happens and, if so, starts the fight. */
export function rollEncounter(
  ctx: StepContext,
  location: Location,
  danger: number,
  percent: number,
  origin: CombatState['origin'],
): boolean {
  const { state } = ctx
  // Children are kept out of harm's way: no random fights in Childhood.
  if (danger <= 0 || state.life.chapter === 'Childhood') return false
  const rng = ctx.streams.get('combat')
  if (rng.int(1, 100) > percent) return false
  const region = state.world.regions.find((r) => r.id === location.regionId)
  if (!region) return false
  const pool = enemiesFor(state, region, danger)
  if (pool.length === 0) return false
  const first = rng.pick(pool)
  const group = [first]
  if (first.tier <= 3 && rng.chance(0.3)) group.push(first)
  startCombat(ctx, group, origin)
  return true
}

export function startCombat(
  ctx: StepContext,
  group: EnemyDef[],
  origin: CombatState['origin'],
): void {
  const { state } = ctx
  const counts = new Map<string, number>()
  state.combat = {
    enemies: group.map((def, i) => {
      const n = (counts.get(def.id) ?? 0) + 1
      counts.set(def.id, n)
      const dup = group.filter((g) => g.id === def.id).length > 1
      return {
        uid: `e${i}`,
        defId: def.id,
        name: dup ? `${def.name} ${'ABC'[n - 1]}` : def.name,
        hp: def.hp,
        maxHp: def.hp,
      }
    }),
    round: 1,
    lastTags: [],
    defending: false,
    observed: false,
    lastStandUsed: false,
    origin,
    locationId: state.location.current,
  }
  const names = state.combat.enemies.map((e) => e.name).join(' and ')
  ctx.log('combat', `[COMBAT] ${names} ${group.length > 1 ? 'attack' : 'attacks'}!`)
  // Enemies faster than you act before your first turn.
  enemyPhase(ctx, 'before')
}

function playerAgility(state: GameState): number {
  return effectiveStat(state, 'Agility')
}

/** Enemies acting before ('before') or after ('after') the player this round. */
function enemyPhase(ctx: StepContext, phase: 'before' | 'after'): void {
  const { state } = ctx
  const agility = playerAgility(state)
  const order = state
    .combat!.enemies.filter((e) => e.hp > 0)
    .map((e) => ({ e, def: enemyDef(state, e.defId) }))
    .filter(({ def }) => (phase === 'before' ? def.agility > agility : def.agility <= agility))
    .sort((a, b) => b.def.agility - a.def.agility)
  for (const { e, def } of order) {
    if (!state.combat || !state.life.alive) return
    enemyAttack(ctx, e.name, def)
  }
}

function enemyAttack(ctx: StepContext, name: string, def: EnemyDef): void {
  const { state } = ctx
  const rng = ctx.streams.get('combat')
  const combat = state.combat!
  const dodge = clamp(5 + (playerAgility(state) - def.agility) * 2, 0, 30)
  const special = def.special && rng.int(1, 100) <= def.special.chance ? def.special : null
  if (rng.int(1, 100) <= dodge) {
    ctx.log('combat', `You dodge ${name}'s ${special ? special.name : 'attack'}.`)
    return
  }
  const power = special ? special.power : def.attack
  const raw = power + rng.int(0, Math.floor(power / 2))
  const armor = gearBonus(state).defense
  let damage = Math.max(1, raw - Math.floor(effectiveStat(state, 'Body') / 2) - armor)
  if (combat.defending) damage = Math.max(1, Math.floor((damage * DEFEND_DAMAGE_PERCENT) / 100))
  const pools = state.character.pools
  pools.hp = Math.max(0, pools.hp - damage)
  const verb = special ? `uses ${special.name} and hits you` : 'hits you'
  ctx.log('combat', `${name} ${verb} for ${damage}.`)
  if (pools.hp <= 0) {
    survivalCheck(ctx, name)
    return
  }
  const maxHp = derivedStats(state).maxHp
  if (pools.hp * 100 <= maxHp * INJURY_HP_PERCENT) maybeInjure(ctx, INJURY_CHANCE)
}

/** At 0 HP: a last-stand skill, then a revive item, may save you. Otherwise death. */
function survivalCheck(ctx: StepContext, killer: string): void {
  const { state } = ctx
  const combat = state.combat!
  if (!combat.lastStandUsed && hasPassive(state, 'lastStand')) {
    combat.lastStandUsed = true
    state.character.pools.hp = 1
    ctx.log('combat', '[LAST STAND] You refuse to fall. You stand with 1 HP.')
    return
  }
  const revive = state.inventory
    .map((s) => itemDef(state, s.itemId))
    .filter((d) => d.effect?.revivePercent)
    .sort((a, b) => (b.effect!.revivePercent ?? 0) - (a.effect!.revivePercent ?? 0))[0]
  if (revive) {
    removeItem(state, revive.id)
    const maxHp = derivedStats(state).maxHp
    state.character.pools.hp = Math.max(
      1,
      Math.floor((maxHp * revive.effect!.revivePercent!) / 100),
    )
    ctx.log('combat', `[REVIVAL] ${revive.name} burns away. You rise again.`)
    return
  }
  const here = state.world.locations.find((l) => l.id === state.location.current)
  die(ctx, `killed by ${killer.replace(/ [ABC]$/, '')} near ${here?.name ?? 'the road'}`)
}

function requireCombat(state: GameState): CombatState {
  if (!state.combat) throw new RuleError('You are not in a fight.')
  return state.combat
}

/** Combat skills the player knows (attacks only). */
export function combatSkills(state: GameState): SkillDef[] {
  return state.character.skills
    .map((s) => skillDef(state.world, s.defId))
    .filter((d) => d.combat?.kind === 'attack')
}

export function comboName(
  state: GameState,
  prev: string[],
  next: readonly string[],
): string | null {
  for (const c of state.world.combos) {
    if ((prev.includes(c.a) && next.includes(c.b)) || (prev.includes(c.b) && next.includes(c.a))) {
      return c.name
    }
  }
  return null
}

/** Validates an attack before any time passes. */
export function requireAttack(state: GameState, skillId: string | null, target: string): void {
  const combat = requireCombat(state)
  const enemy = combat.enemies.find((e) => e.uid === target)
  if (!enemy || enemy.hp <= 0) throw new RuleError('That target is not standing.')
  if (skillId === null) return
  const skill = findSkill(state, skillId)
  const def = skill ? skillDef(state.world, skill.defId) : null
  if (!def || def.combat?.kind !== 'attack') throw new RuleError('You cannot fight with that.')
  const p = state.character.pools
  if (p.stamina < def.combat.stamina || p.focus < def.combat.focus) {
    throw new RuleError(
      `Not enough ${p.stamina < def.combat.stamina ? 'Stamina' : 'Focus'} for ${def.name}.`,
    )
  }
}

export function combatAttack(ctx: StepContext, skillId: string | null, target: string): void {
  const { state } = ctx
  requireAttack(state, skillId, target)
  const combat = state.combat!
  const rng = ctx.streams.get('combat')
  const enemy = combat.enemies.find((e) => e.uid === target)!
  const def = enemyDef(state, enemy.defId)

  let name: string = STRIKE.name
  let tags: readonly string[] = STRIKE.tags
  let power: number = STRIKE.power
  let scaling: Parameters<typeof effectiveStat>[1] = STRIKE.scaling
  if (skillId !== null) {
    const skill = findSkill(state, skillId)!
    const sd = skillDef(state.world, skill.defId)
    if (sd.combat?.kind !== 'attack') throw new RuleError('You cannot fight with that.')
    name = sd.name
    tags = sd.combat.tags
    scaling = sd.combat.scaling
    power = Math.floor(
      (sd.combat.power * (100 + SKILL_LEVEL_POWER_PERCENT * (skill.level - 1))) / 100,
    )
    state.character.pools.stamina -= sd.combat.stamina
    state.character.pools.focus -= sd.combat.focus
  }

  const raw = power + effectiveStat(state, scaling) + gearBonus(state).attack
  let percent = 100
  if (tags.some((t) => def.weak.includes(t))) percent += WEAK_BONUS_PERCENT
  if (tags.some((t) => def.resist.includes(t))) percent -= RESIST_PENALTY_PERCENT
  const combo = comboName(state, combat.lastTags, tags)
  if (combo) percent += COMBO_BONUS_PERCENT
  const critChance = clamp(
    CRIT_BASE_PERCENT + Math.trunc((effectiveStat(state, 'Luck') - 10) / 2),
    1,
    25,
  )
  const crit = rng.int(1, 100) <= critChance
  const variance = rng.int(85, 115)
  let damage = Math.floor((Math.max(1, raw - def.defense) * percent * variance) / 10_000)
  if (crit) damage = Math.floor((damage * CRIT_DAMAGE_PERCENT) / 100)
  damage = Math.max(1, damage)
  enemy.hp = Math.max(0, enemy.hp - damage)

  const notes = [combo ? `[COMBO: ${combo}]` : '', crit ? 'Critical!' : '']
    .filter(Boolean)
    .join(' ')
  ctx.log(
    'combat',
    `${notes ? `${notes} ` : ''}${name} hits ${enemy.name} for ${damage}.${enemy.hp === 0 ? ` ${enemy.name} falls.` : ''}`,
  )
  combat.lastTags = [...tags]
  combat.defending = false
  if (skillId !== null) addSkillXp(ctx, findSkill(state, skillId)!, COMBAT_SKILL_XP)
  endPlayerTurn(ctx)
}

export function combatDefend(ctx: StepContext): void {
  const combat = requireCombat(ctx.state)
  combat.defending = true
  combat.lastTags = ['guard']
  const max = derivedStats(ctx.state).maxStamina
  ctx.state.character.pools.stamina = Math.min(
    max,
    ctx.state.character.pools.stamina + DEFEND_STAMINA,
  )
  ctx.log('combat', 'You raise your guard.')
  endPlayerTurn(ctx, false)
}

export function requireCombatItem(state: GameState, itemId: string): void {
  requireCombat(state)
  requireUsable(state, itemId)
}

export function combatItem(ctx: StepContext, itemId: string): void {
  requireCombatItem(ctx.state, itemId)
  consumeItem(ctx, itemId)
  ctx.state.combat!.lastTags = []
  endPlayerTurn(ctx)
}

export function fleeChance(state: GameState): number {
  const fastest = Math.max(
    ...requireCombat(state)
      .enemies.filter((e) => e.hp > 0)
      .map((e) => enemyDef(state, e.defId).agility),
  )
  return clamp(40 + (playerAgility(state) - fastest) * 4, 10, 90)
}

export function combatFlee(ctx: StepContext): void {
  const { state } = ctx
  const rng = ctx.streams.get('combat')
  if (rng.int(1, 100) <= fleeChance(state)) {
    ctx.log('combat', 'You break away and escape.')
    addDefiance(state, 1, ['flight'])
    state.combat = null
    return
  }
  ctx.log('combat', 'You try to flee, but they cut you off.')
  state.combat!.lastTags = []
  endPlayerTurn(ctx)
}

/** Whether talking could end this fight (intelligent foes, or beasts with Beast Speech). */
export function canTalkDown(state: GameState): boolean {
  const beastSpeech = hasPassive(state, 'beastSpeech')
  return requireCombat(state)
    .enemies.filter((e) => e.hp > 0)
    .every((e) => {
      const d = enemyDef(state, e.defId)
      return d.talkable || (beastSpeech && d.tags.includes('beast'))
    })
}

export function talkDownChance(state: GameState): number {
  const combat = requireCombat(state)
  const resolve = Math.max(
    ...combat.enemies.filter((e) => e.hp > 0).map((e) => enemyDef(state, e.defId).resolve),
  )
  const social = state.character.skills
    .filter((s) => skillDef(state.world, s.defId).category === 'social')
    .reduce((sum, s) => sum + s.level, 0)
  return clamp(30 + (effectiveStat(state, 'Presence') - resolve) * 5 + Math.min(20, social), 5, 90)
}

export function requireTalkDown(state: GameState): void {
  if (!canTalkDown(state)) throw new RuleError('They will not listen.')
}

export function combatTalk(ctx: StepContext): void {
  const { state } = ctx
  requireTalkDown(state)
  const rng = ctx.streams.get('combat')
  if (rng.int(1, 100) <= talkDownChance(state)) {
    ctx.log('combat', 'Your words reach them. They lower their weapons and let you go.')
    addDefiance(state, 0, ['mercy'])
    state.combat = null
    return
  }
  ctx.log('combat', 'They are not in the mood to listen.')
  state.combat!.lastTags = []
  endPlayerTurn(ctx)
}

/** Studies the enemies. Free with a keen-eye skill; otherwise it costs your turn. */
export function combatObserve(ctx: StepContext): void {
  const { state } = ctx
  const combat = requireCombat(state)
  combat.observed = true
  for (const e of combat.enemies.filter((x) => x.hp > 0)) {
    const d = enemyDef(state, e.defId)
    const weak = d.weak.length ? `weak to ${d.weak.join(', ')}` : 'no clear weakness'
    const resist = d.resist.length ? `; resists ${d.resist.join(', ')}` : ''
    ctx.log('combat', `You study ${e.name}: ${e.hp}/${e.maxHp} HP, ${weak}${resist}.`)
  }
  if (hasPassive(state, 'keenEye')) return
  combat.lastTags = []
  endPlayerTurn(ctx)
}

/** Rest of the round, victory check, then the next round's fast enemies. */
function endPlayerTurn(ctx: StepContext, clearDefend = true): void {
  const { state } = ctx
  if (!state.combat) return
  if (victory(ctx)) return
  enemyPhase(ctx, 'after')
  if (!state.combat || !state.life.alive) return
  state.combat.round += 1
  if (clearDefend) state.combat.defending = false
  enemyPhase(ctx, 'before')
  if (state.combat && state.life.alive) state.combat.defending = false
}

function victory(ctx: StepContext): boolean {
  const { state } = ctx
  const combat = state.combat!
  if (combat.enemies.some((e) => e.hp > 0)) return false
  ctx.log('combat', '[VICTORY] The fight is over.')
  for (const e of combat.enemies) {
    state.deeds.maxTierDefeated = Math.max(
      state.deeds.maxTierDefeated,
      enemyDef(state, e.defId).tier,
    )
  }
  const rng = ctx.streams.get('loot')
  for (const e of combat.enemies) {
    const def = enemyDef(state, e.defId)
    if (def.drops.length === 0 || rng.int(1, 100) > def.dropChance) continue
    const roll = rollRarity(rng, {
      category: 'loot',
      luck: effectiveStat(state, 'Luck'),
      pity: state.pity.loot ?? 0,
      unwrittenWeight: unwrittenWeight(state),
    })
    state.pity.loot = roll.pity
    // Things beyond fate can drop from anything, but only for the Unwritten roll.
    const unwritten = state.world.items.filter((i) => i.rarity === 'Unwritten')
    const pool =
      roll.rarity === 'Unwritten' && unwritten.length > 0
        ? unwritten
        : def.drops.map((id) => itemDef(state, id))
    const item = pickByRarity(pool, roll.rarity, rng)
    if (!item) continue
    addItem(state, item.id)
    ctx.log('loot', `[LOOT] ${item.name} [${item.rarity}] from ${e.name}.`)
    noteFind(ctx, item.rarity, `Item: ${item.name}`)
  }
  state.combat = null
  return true
}
