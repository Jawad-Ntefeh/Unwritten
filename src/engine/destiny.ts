import { unwrittenBreakthrough } from './growth'
import { derivedStats, RuleError, type StepContext } from './character'
import { rarityIndex } from './rarity'
import type { Rng } from './rng'
import {
  FATE_STAGES,
  type FateCondition,
  type FateStage,
  type GameState,
  type ThreadDef,
  type ThreadState,
} from './state'
import { minutesPerYear } from './time'

/**
 * Destiny. Each life gets 4 to 7 Fate Threads with age windows. A thread is
 * Fulfilled when its condition is met inside its window, Bent when met
 * early, Severed when the player refuses it, and Faded when its window closes
 * unmet (time ran out; it does not count as turning away).
 *
 * Everything here is hidden from the player except discovered threads:
 * defiance, the defiance pattern and fate pressure are never shown.
 */

export const THREADS_PER_LIFE: [number, number] = [4, 7]
/** Defiance at which each pressure stage begins. */
export const STAGE_THRESHOLDS: Readonly<Record<FateStage, number>> = {
  None: 0,
  Omens: 12,
  Correction: 28,
  Fracture: 45,
  Severance: 65,
}
export const DEFIANCE_FULFILLED = -10
export const DEFIANCE_BENT = 4
export const DEFIANCE_LAPSED = 3
/** Luck lost to fate's correction. Gone once the player is Unwritten. */
export const STAGE_LUCK_PENALTY: Readonly<Record<FateStage, number>> = {
  None: 0,
  Omens: 0,
  Correction: -2,
  Fracture: -4,
  Severance: 0,
}
/** Unwritten weight (out of 100,000) for rarity rolls. */
export const UNWRITTEN_WEIGHT_FRACTURE = 30
export const UNWRITTEN_WEIGHT_SEVERED = 200
/** Per-season chances of omen lines and of a correction (a sudden misfortune). */
export const OMEN_CHANCE_PERCENT = 25
export const CORRECTION_CHANCE_PERCENT: Readonly<Record<FateStage, number>> = {
  None: 0,
  Omens: 0,
  Correction: 10,
  Fracture: 15,
  Severance: 0,
}
export const CORRECTION_HP_PERCENT = 20

const STAGE_TEXT: Readonly<Record<FateStage, string>> = {
  None: '',
  Omens: 'The world feels watchful, as if something has noticed you.',
  Correction: 'Fate tightens its grip. Small things begin to go wrong.',
  Fracture: 'Something in the world cracks around you. The future no longer fits.',
  Severance: '[SEVERANCE] The threads snap. No fate holds you now. You are Unwritten.',
}

export function threadDef(state: GameState, id: string): ThreadDef {
  const def = state.world.threads.find((t) => t.id === id)
  if (!def) throw new RuleError(`Unknown thread: ${id}`)
  return def
}

/** Whether a thread could ever be fulfilled in this world. */
function achievable(state: GameState, def: ThreadDef): boolean {
  const c = def.condition
  const w = state.world
  switch (c.kind) {
    case 'visitKind':
      return w.locations.some((l) => l.kind === c.locationKind)
    case 'reputation':
      return c.factionId === '*' || w.factions.some((f) => f.id === c.factionId)
    case 'defeatTier': {
      const tiers = new Set(w.regions.flatMap((r) => r.enemies))
      return w.enemies.some((e) => tiers.has(e.id) && e.tier >= c.tier)
    }
    case 'knowledge':
      return c.fieldId === '*'
        ? w.knowledge.length > 0
        : w.knowledge.some((k) => k.id === c.fieldId)
    case 'companions':
      return w.allowCompanions
    case 'craftRarity':
      return w.recipes.length > 0
    case 'skillLevel':
      return true
  }
}

function resolve(state: GameState, c: FateCondition, rng: Rng): FateCondition {
  if (c.kind === 'reputation' && c.factionId === '*') {
    return { ...c, factionId: rng.pick(state.world.factions).id }
  }
  return c
}

/** Weaves 4 to 7 threads at birth and schedules when each window opens */
export function weaveDestiny(state: GameState, rng: Rng): void {
  const pool = state.world.threads.filter((t) => achievable(state, t))
  const count = Math.min(pool.length, rng.int(THREADS_PER_LIFE[0], THREADS_PER_LIFE[1]))
  const lifeMinutes = state.world.lifespanYears * minutesPerYear(state.world.calendar)
  const chosen: ThreadDef[] = []
  let left = [...pool]
  for (let i = 0; i < count; i++) {
    const pick = rng.weighted(left.map((t) => ({ value: t, weight: t.weight })))
    chosen.push(pick)
    left = left.filter((t) => t !== pick)
  }
  const threads = chosen.map((def) => {
    // A little jitter so the same thread opens at a different age each life.
    const jitter = rng.int(0, 3) / 100
    const start = Math.min(def.window[0] + jitter, def.window[1])
    return {
      defId: def.id,
      state: 'Pending' as const,
      discovered: false,
      opensAt: state.life.birthTime + Math.floor(start * lifeMinutes),
      closesAt: state.life.birthTime + Math.floor(def.window[1] * lifeMinutes),
      condition: resolve(state, def.condition, rng),
      choice: null,
      resolvedAt: null,
    }
  })
  threads.sort((a, b) => a.opensAt - b.opensAt)
  state.destiny.threads = threads
  for (const t of threads) {
    state.scheduled.push({
      id: state.nextEventId++,
      at: t.opensAt,
      kind: 'fated',
      title: threadDef(state, t.defId).omen,
      interrupts: true,
      threadId: t.defId,
    })
  }
  state.scheduled.sort((a, b) => a.at - b.at || a.id - b.id)
}

function findThread(state: GameState, id: string) {
  const t = state.destiny.threads.find((x) => x.defId === id)
  if (!t) throw new RuleError('That thread is not part of this life.')
  return t
}

/** A thread's window opens: it is discovered, and a choice may wait for an answer. */
export function openThread(ctx: StepContext, id: string): void {
  const t = ctx.state.destiny.threads.find((x) => x.defId === id)
  if (!t || t.state !== 'Pending') return
  const def = threadDef(ctx.state, id)
  t.discovered = true
  ctx.log('destiny', `[DESTINY] A thread of your fate is revealed: ${def.title}.`)
  if (def.choice && t.choice === null) {
    t.choice = 'pending'
    ctx.log('destiny', `[A CHOICE] ${def.choice.prompt}`)
  }
}

export function requireChoice(state: GameState, threadId: string, optionId: string) {
  const t = findThread(state, threadId)
  const def = threadDef(state, threadId)
  if (t.choice !== 'pending' || t.state !== 'Pending') throw new RuleError('No choice waits here.')
  const option = def.choice?.options.find((o) => o.id === optionId)
  if (!option) throw new RuleError('That is not one of the choices.')
  return { t, def, option }
}

export function chooseFate(ctx: StepContext, threadId: string, optionId: string): void {
  const { state } = ctx
  const { t, def, option } = requireChoice(state, threadId, optionId)
  t.choice = option.id
  ctx.log('destiny', `${option.text} ${option.response}`)
  addDefiance(state, option.defiance, option.tags)
  if (option.outcome === 'embrace') addDefiance(state, -5, [])
  if (option.outcome === 'refuse') {
    t.state = 'Severed'
    t.resolvedAt = state.clock
    ctx.log('destiny', `[DESTINY] You cut the thread: ${def.title}.`)
  }
}

/** Hidden bookkeeping: defiance and the pattern of tags. */
export function addDefiance(state: GameState, amount: number, tags: readonly string[]): void {
  state.destiny.defiance = Math.max(0, state.destiny.defiance + amount)
  for (const tag of tags) state.destiny.pattern[tag] = (state.destiny.pattern[tag] ?? 0) + 1
}

export function conditionMet(state: GameState, c: FateCondition): boolean {
  switch (c.kind) {
    case 'visitKind':
      return state.location.visited.some(
        (id) => state.world.locations.find((l) => l.id === id)?.kind === c.locationKind,
      )
    case 'skillLevel':
      return state.character.skills.some((s) => {
        if (s.level < c.level) return false
        if (!c.category) return true
        return state.world.skills.find((d) => d.id === s.defId)?.category === c.category
      })
    case 'reputation':
      return (state.reputation[c.factionId] ?? -100) >= c.min
    case 'defeatTier':
      return state.deeds.maxTierDefeated >= c.tier
    case 'knowledge':
      return c.fieldId === '*'
        ? Object.values(state.knowledge).some((k) => k.level >= c.level)
        : (state.knowledge[c.fieldId]?.level ?? 0) >= c.level
    case 'companions':
      return state.companions.length >= c.count
    case 'craftRarity':
      return (
        state.deeds.bestCraft !== null &&
        rarityIndex(state.deeds.bestCraft) >= rarityIndex(c.rarity)
      )
  }
}

export function stageFor(defiance: number): FateStage {
  let stage: FateStage = 'None'
  for (const s of FATE_STAGES) if (defiance >= STAGE_THRESHOLDS[s]) stage = s
  return stage
}

/** Resolves threads and updates fate pressure. Runs at the end of every step. */
export function evaluateDestiny(ctx: StepContext): void {
  const { state } = ctx
  const d = state.destiny
  for (const t of d.threads) {
    if (t.state !== 'Pending') continue
    const def = threadDef(state, t.defId)
    if (conditionMet(state, t.condition)) {
      t.discovered = true
      t.resolvedAt = state.clock
      if (state.clock < t.opensAt) {
        t.state = 'Bent'
        addDefiance(state, DEFIANCE_BENT, ['haste'])
        ctx.log('destiny', `[DESTINY] A thread bends, met before its time: ${def.title}.`)
      } else {
        t.state = 'Fulfilled'
        addDefiance(state, DEFIANCE_FULFILLED, [])
        ctx.log('destiny', `[DESTINY] A thread is fulfilled: ${def.title}.`)
      }
      if (t.choice === 'pending') t.choice = null
    } else if (state.clock > t.closesAt) {
      t.state = 'Faded'
      t.discovered = true
      t.resolvedAt = state.clock
      if (t.choice === 'pending') t.choice = null
      addDefiance(state, DEFIANCE_LAPSED, ['neglect'])
      ctx.log('destiny', `[DESTINY] A thread frays and snaps, its time passed: ${def.title}.`)
    }
  }
  updateStage(ctx)
}

function updateStage(ctx: StepContext): void {
  const d = ctx.state.destiny
  if (d.unwritten) return
  const next = stageFor(d.defiance)
  if (next === d.stage) return
  const rising = FATE_STAGES.indexOf(next) > FATE_STAGES.indexOf(d.stage)
  d.stage = next
  if (rising && next !== 'None') ctx.log('destiny', STAGE_TEXT[next])
  if (next === 'Severance') sever(ctx)
}

/** The player becomes Unwritten: every open thread is cut, for good. */
function sever(ctx: StepContext): void {
  const d = ctx.state.destiny
  d.unwritten = true
  unwrittenBreakthrough(ctx.state)
  for (const t of d.threads) {
    if (t.state !== 'Pending') continue
    t.state = 'Severed'
    t.discovered = true
    t.resolvedAt = ctx.state.clock
    if (t.choice === 'pending') t.choice = null
  }
}

/** Once per season: omens, and fate's corrections when pressure is high. */
export function fateSeasonTick(ctx: StepContext): void {
  const { state } = ctx
  const d = state.destiny
  if (!state.life.alive || d.unwritten || d.stage === 'None') return
  const rng = ctx.streams.get('destiny')
  if (rng.int(1, 100) <= OMEN_CHANCE_PERCENT) {
    const lines = state.world.omens.filter((o) => o.stage === d.stage)
    if (lines.length > 0) ctx.log('destiny', rng.pick(lines).text)
  }
  if (!state.combat && rng.int(1, 100) <= CORRECTION_CHANCE_PERCENT[d.stage]) {
    const max = derivedStats(state).maxHp
    const loss = Math.floor((max * CORRECTION_HP_PERCENT) / 100)
    state.character.pools.hp = Math.max(1, state.character.pools.hp - loss)
    ctx.log('destiny', 'Misfortune finds you: a fall, a fever, a blow from nowhere.')
  }
}

export function fateLuckPenalty(state: GameState): number {
  return state.destiny.unwritten ? 0 : STAGE_LUCK_PENALTY[state.destiny.stage]
}

/** Weight of the Unwritten tier in rarity rolls: 0 unless fate is breaking or broken. */
export function unwrittenWeight(state: GameState): number {
  if (state.destiny.unwritten) return UNWRITTEN_WEIGHT_SEVERED
  return state.destiny.stage === 'Fracture' ? UNWRITTEN_WEIGHT_FRACTURE : 0
}

// ---------------------------------------------------------------------------
// Endings

export type EndingType = 'Fulfilled' | 'Bent' | 'Broken' | 'Unwritten' | 'Unfinished'

export interface DestinyOutcome {
  type: EndingType
  fulfilled: number
  bent: number
  /** Refused, or cut by becoming Unwritten. */
  severed: number
  /** Windows that closed unmet. */
  faded: number
  pending: number
  /** Most common defiance tags, most frequent first. */
  pattern: string[]
}

export function destinyOutcome(state: GameState): DestinyOutcome {
  const threads = state.destiny.threads
  const count = (s: string) => threads.filter((t) => t.state === s).length
  const fulfilled = count('Fulfilled')
  const bent = count('Bent')
  const severed = count('Severed')
  const faded = count('Faded')
  const pending = count('Pending')
  const half = Math.ceil(threads.length / 2)
  const pattern = Object.entries(state.destiny.pattern)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag)
  let type: EndingType
  if (state.destiny.unwritten) type = 'Unwritten'
  else if (fulfilled >= half && severed === 0) type = 'Fulfilled'
  // Broken is for a life that turned fate away, not one that ran out of time.
  else if (severed >= half) type = 'Broken'
  else if (pending + faded >= half && fulfilled + bent < half) type = 'Unfinished'
  else type = 'Bent'
  return { type, fulfilled, bent, severed, faded, pending, pattern }
}

const ENDING_TEXT: Readonly<Record<EndingType, string>> = {
  Fulfilled: 'walked the road fate laid down, and walked it well',
  Bent: 'followed fate only part of the way, bending what could not be broken',
  Broken: 'turned from fate again and again, and fate let them go',
  Unwritten: 'broke every thread that held them, and wrote the rest alone',
  Unfinished: 'left most of their fate untaken, still waiting or slipped away',
}

/** Templated ending, used when no Story AI is available. */
export function fallbackEnding(state: GameState, name = 'This soul'): string {
  const o = destinyOutcome(state)
  const known = state.destiny.threads
    .filter((t) => t.discovered)
    .map((t) => `${threadDef(state, t.defId).title} (${t.state.toLowerCase()})`)
  const threads = known.length > 0 ? ` Their threads: ${known.join(', ')}.` : ''
  return `${name} ${ENDING_TEXT[o.type]}.${threads}`
}

export interface JournalThread {
  id: string
  title: string
  text: string
  state: ThreadState
  /** The waiting choice, without its hidden defiance values. */
  choice: { prompt: string; options: { id: string; text: string }[] } | null
  /** The answer given, if any. */
  answered: string | null
}

/** The journal's destiny page: discovered threads only, nothing hidden. */
export function journal(state: GameState): JournalThread[] {
  return state.destiny.threads
    .filter((t) => t.discovered)
    .map((t) => {
      const def = threadDef(state, t.defId)
      const pending = t.choice === 'pending' && t.state === 'Pending' && def.choice
      const answered =
        t.choice && t.choice !== 'pending'
          ? (def.choice?.options.find((o) => o.id === t.choice)?.text ?? null)
          : null
      return {
        id: t.defId,
        title: def.title,
        text: def.journal,
        state: t.state,
        choice: pending
          ? {
              prompt: def.choice!.prompt,
              options: def.choice!.options.map((o) => ({ id: o.id, text: o.text })),
            }
          : null,
        answered,
      }
    })
}
