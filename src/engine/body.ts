import { recoverFatigue } from './growth'
import { derivedStats, RuleError, type StepContext } from './character'
import { INJURIES, injuryDef } from './injuries'
import type { GameState, ItemDef } from './state'
import { MINUTES_PER_DAY } from './time'

/**
 * HP, Stamina and Focus pools, recovery over time, injuries, inventory and
 * death. Pools never exceed the maximums derived from stats.
 */

/** Hours for a full recovery from empty, per pool. */
export const FULL_RECOVERY_HOURS = { hp: 24, stamina: 8, focus: 8 } as const

export function fillPools(state: GameState): void {
  const max = derivedStats(state)
  state.character.pools = { hp: max.maxHp, stamina: max.maxStamina, focus: max.maxFocus }
}

/** Keeps pools within their maximums (stats can drop, e.g. with an injury). */
export function clampPools(state: GameState): void {
  const max = derivedStats(state)
  const p = state.character.pools
  p.hp = Math.min(p.hp, max.maxHp)
  p.stamina = Math.min(p.stamina, max.maxStamina)
  p.focus = Math.min(p.focus, max.maxFocus)
}

/**
 * Recovery for `hours` whole hours (not during combat). Each hour restores
 * 1/24 of max HP and 1/8 of max Stamina and Focus (rounded up). Also heals
 * injuries whose time has come.
 */
export function hourlyRecovery(ctx: StepContext, hours: number): void {
  const { state } = ctx
  if (!state.life.alive || state.combat) return
  const max = derivedStats(state)
  const p = state.character.pools
  const gain = (m: number, full: number) => Math.ceil(m / full) * hours
  p.hp = Math.min(max.maxHp, p.hp + gain(max.maxHp, FULL_RECOVERY_HOURS.hp))
  p.stamina = Math.min(
    max.maxStamina,
    p.stamina + gain(max.maxStamina, FULL_RECOVERY_HOURS.stamina),
  )
  p.focus = Math.min(max.maxFocus, p.focus + gain(max.maxFocus, FULL_RECOVERY_HOURS.focus))
  recoverFatigue(state, hours)
  const healed = state.character.injuries.filter(
    (i) => i.healsAt !== null && i.healsAt <= state.clock,
  )
  if (healed.length > 0) {
    state.character.injuries = state.character.injuries.filter((i) => !healed.includes(i))
    for (const i of healed)
      ctx.log('injury', `Your ${injuryDef(i.id).name.toLowerCase()} has healed.`)
  }
}

/** Rolls a lasting injury after a heavy hit. */
export function maybeInjure(ctx: StepContext, chancePercent: number): void {
  const rng = ctx.streams.get('combat')
  if (rng.int(1, 100) > chancePercent) return
  const def = rng.weighted(INJURIES.map((i) => ({ value: i, weight: i.weight })))
  const { state } = ctx
  const healsAt = def.days === null ? null : state.clock + def.days * MINUTES_PER_DAY
  const existing = state.character.injuries.find((i) => i.id === def.id)
  if (existing) {
    if (existing.healsAt !== null && healsAt !== null)
      existing.healsAt = Math.max(existing.healsAt, healsAt)
  } else {
    state.character.injuries.push({ id: def.id, at: state.clock, healsAt })
  }
  ctx.log(
    'injury',
    `[INJURY] ${def.name}${def.days === null ? ' (permanent)' : ` (about ${def.days} days to heal)`}.`,
  )
  clampPools(state)
}

// ---------------------------------------------------------------------------
// Inventory

export function itemDef(state: GameState, id: string): ItemDef {
  const def = state.world.items.find((i) => i.id === id)
  if (!def) throw new RuleError(`Unknown item: ${id}`)
  return def
}

export function itemCount(state: GameState, id: string): number {
  if (itemDef(state, id).kind === 'gear') return state.gear.filter((g) => g.itemId === id).length
  return state.inventory.find((s) => s.itemId === id)?.qty ?? 0
}

/** Adds items. Gear is not stacked: each piece is its own entry with a refine level. */
export function addItem(state: GameState, id: string, qty = 1): void {
  if (itemDef(state, id).kind === 'gear') {
    for (let i = 0; i < qty; i++) {
      state.gear.push({ uid: `g${state.nextGearId}`, itemId: id, refine: 0 })
      state.nextGearId += 1
    }
    return
  }
  const stack = state.inventory.find((s) => s.itemId === id)
  if (stack) stack.qty += qty
  else state.inventory.push({ itemId: id, qty })
}

export function removeItem(state: GameState, id: string, qty = 1): void {
  const stack = state.inventory.find((s) => s.itemId === id)
  if (!stack || stack.qty < qty) throw new RuleError(`You have no ${itemDef(state, id).name}.`)
  stack.qty -= qty
  if (stack.qty === 0) state.inventory = state.inventory.filter((s) => s !== stack)
}

/** Throws unless the item is a usable consumable you carry. */
export function requireUsable(state: GameState, id: string): ItemDef {
  const def = itemDef(state, id)
  if (def.kind !== 'consumable' || !def.effect) throw new RuleError(`${def.name} cannot be used.`)
  if (itemCount(state, id) < 1) throw new RuleError(`You have no ${def.name}.`)
  if (def.effect.revivePercent && !def.effect.heal && !def.effect.stamina && !def.effect.focus) {
    throw new RuleError(`${def.name} works on its own when you are about to die.`)
  }
  return def
}

/** Uses a consumable: restores pools and may cure injuries. */
export function consumeItem(ctx: StepContext, id: string): void {
  const { state } = ctx
  const def = requireUsable(state, id)
  removeItem(state, id)
  const max = derivedStats(state)
  const p = state.character.pools
  const e = def.effect!
  p.hp = Math.min(max.maxHp, p.hp + (e.heal ?? 0))
  p.stamina = Math.min(max.maxStamina, p.stamina + (e.stamina ?? 0))
  p.focus = Math.min(max.maxFocus, p.focus + (e.focus ?? 0))
  if (e.cureInjuries) {
    const before = state.character.injuries.length
    state.character.injuries = state.character.injuries.filter((i) => i.healsAt === null)
    if (state.character.injuries.length < before) ctx.log('injury', 'Your wounds knit closed.')
  }
  ctx.log('system', `You use ${def.name}.`)
}

/** Ends the life. */
export function die(ctx: StepContext, cause: string): void {
  const { state } = ctx
  state.character.pools.hp = 0
  state.life.alive = false
  state.life.deathTime = state.clock
  state.life.causeOfDeath = cause
  state.combat = null
  ctx.log('death', `[DEATH] You die, ${cause}.`)
}
