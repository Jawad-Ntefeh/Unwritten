import { naturalGrowthSeason, practicePool, trainingNote } from './growth'
import { PRACTICE_POOL_COST_PERCENT } from './growthConfig'
import { TIME_LIMITS, type Action } from './actions'
import { chapterForAge, chapterIndex, LIFE_CHAPTERS, type LifeChapter } from './chapters'
import {
  awaken,
  canPractice,
  createCharacter,
  evaluateTitles,
  noteTalentFind,
  originDef,
  practiceSkill,
  resolveTrainTarget,
  RuleError,
  payForHour,
  skillDef,
  trainHour,
  trainTargetName,
  type StepContext,
} from './character'
import { agingSeasonTick } from './aging'
import { addItem, clampPools, consumeItem, fillPools, hourlyRecovery, requireUsable } from './body'
import {
  AMBUSH_PERCENT_PER_DANGER,
  COMBAT_ACTION_MINUTES,
  combatAttack,
  combatDefend,
  combatFlee,
  combatItem,
  combatObserve,
  combatTalk,
  enemyDef,
  EXPLORE_BLOCK_HOURS,
  EXPLORE_PERCENT_PER_DANGER,
  requireAttack,
  requireCombatItem,
  requireTalkDown,
  rollEncounter,
  startCombat,
} from './combat'
import {
  craft,
  equip,
  gatherBlock,
  GATHER_AMBUSH_PERCENT_PER_DANGER,
  GATHER_BLOCK_HOURS,
  gearPiece,
  knowledgeDef,
  REFINE_HOURS,
  refine,
  requireCraft,
  requireGather,
  requireRefine,
  requireStudy,
  study,
  unequip,
} from './crafting'
import {
  addDefiance,
  chooseFate,
  evaluateDestiny,
  fateSeasonTick,
  openThread,
  requireChoice,
  weaveDestiny,
} from './destiny'
import { arrive, locationById, requireTravel, revealRoutes, visit } from './navigation'
import {
  dismiss,
  npcSeasonTick,
  populateWorld,
  recruit,
  RECRUIT_MINUTES,
  requireCanRecruit,
  requireCompanion,
  requireNpcHere,
  talk,
  TALK_MINUTES,
} from './npcs'
import { RngStreams } from './rng'
import {
  SAVE_SCHEMA_VERSION,
  type GameState,
  type LogEntry,
  type ScheduledEvent,
  type WorldRules,
} from './state'
import {
  formatDate,
  formatDuration,
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  minutesPerSeason,
  minutesPerYear,
  seasonsPerYear,
} from './time'

/** Chance that one season of a time skip produces a life event. */
export const SKIP_EVENT_CHANCE_PER_SEASON = 0.35

/** Thrown inside a step when the life ends mid-way (old age); the step stops there. */
class LifeEnded extends Error {}

export class InvalidActionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidActionError'
  }
}

export interface StepResult {
  state: GameState
  /** Log entries added by this step, oldest first. */
  entries: LogEntry[]
  /** Set when a fated event cut a daily action or time skip short. */
  interruptedBy?: ScheduledEvent
}

export interface NewRunOptions {
  runId: string
  seed: string
  world: WorldRules
}

/** Age in years (fractional) at the current clock. */
export function ageInYears(state: GameState): number {
  return (state.clock - state.life.birthTime) / minutesPerYear(state.world.calendar)
}

/** Starts a new life: the player is born at a seeded moment of the world's start year. */
export function createRun({ runId, seed, world }: NewRunOptions): GameState {
  const streams = new RngStreams(seed)
  const birthRng = streams.get('birth')
  const cal = world.calendar
  const birthTime =
    world.startYear * minutesPerYear(cal) +
    birthRng.int(0, seasonsPerYear(cal) - 1) * minutesPerSeason(cal) +
    birthRng.int(0, cal.daysPerSeason - 1) * MINUTES_PER_DAY +
    birthRng.int(0, 23) * MINUTES_PER_HOUR +
    birthRng.int(0, 59)

  const { character, talent } = createCharacter(world, streams)
  const state: GameState = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    runId,
    seed,
    migratedFrom: null,
    world: structuredClone(world),
    rng: {},
    clock: birthTime,
    life: { birthTime, chapter: 'Childhood', alive: true, deathTime: null, causeOfDeath: null },
    character,
    pity: {},
    rarestFind: null,
    location: { current: world.startLocationId, visited: [], known: [] },
    revealedRoutes: [],
    npcs: [],
    nextNpcId: 0,
    reputation: Object.fromEntries(world.factions.map((f) => [f.id, f.startingReputation])),
    companions: [],
    inventory: [],
    gear: [],
    equipped: { weapon: null, armor: null },
    nextGearId: 0,
    knowledge: Object.fromEntries(world.knowledge.map((k) => [k.id, { level: 0, xp: 0 }])),
    destiny: { threads: [], defiance: 0, pattern: {}, stage: 'None', unwritten: false },
    deeds: { maxTierDefeated: 0, bestCraft: null },
    combat: null,
    scheduled: [],
    nextEventId: 0,
    log: [],
    nextLogSeq: 0,
    actionCount: 0,
  }
  if (!world.locations.some((l) => l.id === world.startLocationId)) {
    throw new RangeError(`Start location ${world.startLocationId} does not exist`)
  }
  visit(state, world.startLocationId)
  populateWorld(state, streams.get('npc'))
  fillPools(state)
  const origin = originDef(world, character.originId)
  for (const { itemId, qty } of [...world.startingItems, ...origin.startingItems]) {
    addItem(state, itemId, qty)
  }
  weaveDestiny(state, streams.get('destiny'))
  const step = new Step(state, streams)
  step.log('birth', `You are born in ${world.name}. ${formatDate(birthTime, cal)}.`)
  step.log('birth', `[ORIGIN] ${origin.name}. ${origin.description}`)
  step.log('talent', `[INNATE TALENT] ${talent.name} [${talent.rarity}]. ${talent.description}`)
  noteTalentFind(step, talent)
  return step.finish().state
}

/** Applies one action. Pure: the input state is never modified. */
export function applyAction(state: GameState, action: Action): StepResult {
  if (!state.life.alive) throw new InvalidActionError('This life has ended.')
  try {
    return applyActionUnchecked(state, action)
  } catch (err) {
    if (err instanceof RuleError) throw new InvalidActionError(err.message)
    throw err
  }
}

function applyActionUnchecked(state: GameState, action: Action): StepResult {
  const isCombat = action.type.startsWith('combat/')
  const isDebug = action.type.startsWith('debug/')
  if (state.combat && !isCombat && !isDebug) {
    throw new InvalidActionError('You are in a fight.')
  }
  if (!state.combat && isCombat) throw new InvalidActionError('You are not in a fight.')
  // The world's rules never change during a life, so every step shares them;
  // only the life's own state is copied.
  const { world, ...rest } = state
  const copy: GameState = { ...structuredClone(rest), world }
  const step = new Step(copy, new RngStreams(state.seed, state.rng))
  try {
    runAction(step, state, action)
  } catch (err) {
    if (!(err instanceof LifeEnded)) throw err
  }
  step.state.actionCount += 1
  return step.finish()
}

function runAction(step: Step, state: GameState, action: Action): void {
  const cal = state.world.calendar
  switch (action.type) {
    case 'scene': {
      requireRange('Scene minutes', action.minutes, TIME_LIMITS.scene.min, TIME_LIMITS.scene.max)
      const target = step.state.clock + action.minutes
      step.advanceTo(target, false)
      step.log('scene', `${formatDuration(action.minutes, cal)} pass.`)
      break
    }
    case 'daily': {
      requireRange('Daily hours', action.hours, TIME_LIMITS.daily.min, TIME_LIMITS.daily.max)
      const minutes = action.hours * MINUTES_PER_HOUR
      const interrupt = step.advanceTo(step.state.clock + minutes, true)
      if (!interrupt) step.log('daily', `${formatDuration(minutes, cal)} pass.`)
      break
    }
    case 'skip': {
      const maxSeasons = TIME_LIMITS.skipMaxYears * seasonsPerYear(cal)
      requireRange('Skip seasons', action.seasons, 1, maxSeasons)
      step.timeSkip(action.seasons)
      break
    }
    case 'train': {
      requireRange('Training hours', action.hours, TIME_LIMITS.daily.min, TIME_LIMITS.daily.max)
      const target = resolveTrainTarget(state.world, action.target)
      const name = trainTargetName(state.world, target)
      // Hour by hour: each hour of work costs Stamina or Focus and tires; when
      // the pool runs dry, the time is spent resting instead.
      let gained = 0
      const worked = effortHours(step, action.hours, () => {
        const hour = trainHour(step.state, target)
        gained += hour.gained
        return hour.rest
      })
      const rest = worked < action.hours ? ' The rest of the time you spend recovering.' : ''
      const note = gained === 0 ? trainingNote(step.state, target) : null
      step.log(
        'train',
        worked === 0
          ? `You are too worn out to train ${name}, and rest instead.`
          : `You train ${name} for ${worked} hours.${rest}${gained > 0 ? ` ${name} +${gained}.` : ''}${note ? ` ${note}` : ''}`,
      )
      break
    }
    case 'practice': {
      requireRange('Practice hours', action.hours, TIME_LIMITS.daily.min, TIME_LIMITS.daily.max)
      if (!canPractice(state, action.skillId)) {
        throw new InvalidActionError(`You cannot practise "${action.skillId}".`)
      }
      // Practice costs Stamina or Focus too; out of it, the hours are rest.
      const def = skillDef(state.world, action.skillId)
      const pool = practicePool(def.category)
      const worked = effortHours(step, action.hours, () =>
        payForHour(step.state, pool, PRACTICE_POOL_COST_PERCENT),
      )
      if (worked > 0) practiceSkill(step, action.skillId, worked * MINUTES_PER_HOUR)
      else step.log('skill', `You are too worn out to practise ${def.name}, and rest instead.`)
      break
    }
    case 'travel': {
      const exit = requireTravel(state, action.to)
      step.advanceTo(step.state.clock + exit.route.hours * MINUTES_PER_HOUR, false)
      arrive(step, exit)
      const danger = exit.route.danger
      rollEncounter(step, exit.to, danger, danger * AMBUSH_PERCENT_PER_DANGER, 'travel')
      break
    }
    case 'explore': {
      requireRange('Explore hours', action.hours, 1, 24)
      const here = locationById(state.world, state.location.current)
      let left = action.hours
      let fought = false
      while (left > 0 && !fought) {
        const block = Math.min(EXPLORE_BLOCK_HOURS, left)
        left -= block
        if (step.advanceTo(step.state.clock + block * MINUTES_PER_HOUR, true)) break
        fought = rollEncounter(
          step,
          here,
          here.danger,
          here.danger * EXPLORE_PERCENT_PER_DANGER,
          'explore',
        )
      }
      if (!fought && !step.interruptedBy) {
        step.log(
          'travel',
          `You explore ${here.name} for ${action.hours} hours but find nothing of note.`,
        )
      }
      break
    }
    case 'gather': {
      requireRange('Gathering hours', action.hours, GATHER_BLOCK_HOURS, 24)
      const here = locationById(state.world, state.location.current)
      requireGather(state, here, action.kind)
      let left = action.hours
      while (left >= GATHER_BLOCK_HOURS) {
        left -= GATHER_BLOCK_HOURS
        if (step.advanceTo(step.state.clock + GATHER_BLOCK_HOURS * MINUTES_PER_HOUR, true)) break
        gatherBlock(step, here, action.kind)
        const percent = here.danger * GATHER_AMBUSH_PERCENT_PER_DANGER
        if (rollEncounter(step, here, here.danger, percent, 'gather')) break
      }
      break
    }
    case 'study': {
      requireRange('Study hours', action.hours, TIME_LIMITS.daily.min, TIME_LIMITS.daily.max)
      const here = locationById(state.world, state.location.current)
      requireStudy(state, here, action.fieldId)
      const start = step.state.clock
      step.advanceTo(start + action.hours * MINUTES_PER_HOUR, true)
      if (step.state.clock - start >= MINUTES_PER_HOUR) {
        study(step, here, action.fieldId, step.state.clock - start)
      }
      break
    }
    case 'craft': {
      const here = locationById(state.world, state.location.current)
      requireCraft(state, here, action.recipeId, action.inputs)
      const hours = state.world.recipes.find((r) => r.id === action.recipeId)!.hours
      if (step.advanceTo(step.state.clock + hours * MINUTES_PER_HOUR, true)) break
      craft(step, here, action.recipeId, action.inputs)
      break
    }
    case 'refine': {
      const here = locationById(state.world, state.location.current)
      requireRefine(state, here, action.gearUid, action.oreId)
      if (step.advanceTo(step.state.clock + REFINE_HOURS * MINUTES_PER_HOUR, true)) break
      refine(step, here, action.gearUid, action.oreId)
      break
    }
    case 'equip': {
      gearPiece(state, action.gearUid)
      step.advanceTo(step.state.clock + 1, false)
      equip(step, action.gearUid)
      break
    }
    case 'unequip': {
      if (!state.equipped[action.slot]) throw new InvalidActionError('Nothing is equipped there.')
      step.advanceTo(step.state.clock + 1, false)
      unequip(step, action.slot)
      break
    }
    case 'debug/knowledge': {
      const def = knowledgeDef(state, action.fieldId)
      const k = (step.state.knowledge[def.id] ??= { level: 0, xp: 0 })
      k.level = Math.min(10, Math.max(0, k.level + action.levels))
      k.xp = 0
      step.log('system', `[debug] ${def.name} set to ${k.level}.`)
      break
    }
    case 'fate/choose': {
      requireChoice(state, action.threadId, action.optionId)
      step.advanceTo(step.state.clock + 1, false)
      chooseFate(step, action.threadId, action.optionId)
      break
    }
    case 'debug/defiance': {
      addDefiance(step.state, action.amount, [])
      step.log('system', `[debug] Defiance ${action.amount >= 0 ? '+' : ''}${action.amount}.`)
      break
    }
    case 'useItem': {
      requireUsable(state, action.itemId)
      step.advanceTo(step.state.clock + 1, false)
      consumeItem(step, action.itemId)
      break
    }
    case 'combat/attack': {
      requireAttack(state, action.skillId, action.target)
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatAttack(step, action.skillId, action.target)
      break
    }
    case 'combat/item': {
      requireCombatItem(state, action.itemId)
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatItem(step, action.itemId)
      break
    }
    case 'combat/defend': {
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatDefend(step)
      break
    }
    case 'combat/flee': {
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatFlee(step)
      break
    }
    case 'combat/talk': {
      requireTalkDown(state)
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatTalk(step)
      break
    }
    case 'combat/observe': {
      step.advanceTo(step.state.clock + COMBAT_ACTION_MINUTES, false)
      combatObserve(step)
      break
    }
    case 'debug/fight': {
      if (state.combat) throw new InvalidActionError('Already in a fight.')
      startCombat(step, [enemyDef(state, action.enemyId)], 'debug')
      break
    }
    case 'debug/give': {
      addItem(step.state, action.itemId, action.qty)
      step.log('system', `[debug] Added ${action.qty} x ${action.itemId}.`)
      break
    }
    case 'debug/setHp': {
      step.state.character.pools.hp = action.hp
      clampPools(step.state)
      step.log('system', `[debug] HP set to ${step.state.character.pools.hp}.`)
      break
    }
    case 'talk': {
      requireNpcHere(state, action.npcId)
      step.advanceTo(step.state.clock + TALK_MINUTES, false)
      talk(step, action.npcId)
      break
    }
    case 'recruit': {
      requireCanRecruit(state, action.npcId)
      step.advanceTo(step.state.clock + RECRUIT_MINUTES, false)
      recruit(step, action.npcId)
      break
    }
    case 'dismiss': {
      requireCompanion(state, action.npcId)
      step.advanceTo(step.state.clock + RECRUIT_MINUTES, false)
      dismiss(step, action.npcId)
      break
    }
    case 'debug/reputation': {
      if (!(action.factionId in step.state.reputation)) {
        throw new InvalidActionError(`Unknown faction: ${action.factionId}`)
      }
      const next = (step.state.reputation[action.factionId] ?? 0) + action.delta
      step.state.reputation[action.factionId] = Math.max(-100, Math.min(100, next))
      step.log(
        'system',
        `[debug] Reputation with ${action.factionId} is now ${step.state.reputation[action.factionId]}.`,
      )
      break
    }
    case 'debug/awaken': {
      step.log('system', '[debug] Extra Awakening roll.')
      awaken(step)
      break
    }
    case 'debug/scheduleFated': {
      const at = step.state.clock + action.inDays * MINUTES_PER_DAY
      step.schedule({ at, kind: 'fated', title: action.title, interrupts: true })
      step.log('system', `[debug] Fated event "${action.title}" set for ${formatDate(at, cal)}.`)
      break
    }
    default: {
      const unknown: never = action
      throw new InvalidActionError(`Unknown action: ${JSON.stringify(unknown)}`)
    }
  }
}

/** Rebuilds a run from its seed and full action history. */
export function replay(options: NewRunOptions, actions: readonly Action[]): GameState {
  let state = createRun(options)
  for (const action of actions) state = applyAction(state, action).state
  return state
}

function requireRange(label: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new InvalidActionError(`${label} must be a whole number from ${min} to ${max}.`)
  }
}

/** Mutable working copy for one engine step. */
/**
 * Runs `hours` of effort hour by hour. `work` pays for one hour and returns 0,
 * or returns the hours of rest needed first (then that rest is taken).
 * Stops early when a fated event interrupts. Returns the hours worked.
 */
function effortHours(step: Step, hours: number, work: () => number): number {
  let worked = 0
  let spent = 0
  while (spent < hours) {
    const rest = work()
    const span = rest > 0 ? Math.min(hours - spent, rest) : 1
    if (rest === 0) worked += 1
    spent += span
    if (step.advanceTo(step.state.clock + span * MINUTES_PER_HOUR, true)) break
  }
  return worked
}

class Step implements StepContext {
  readonly entries: LogEntry[] = []
  interruptedBy: ScheduledEvent | undefined

  readonly state: GameState
  readonly streams: RngStreams

  constructor(state: GameState, streams: RngStreams) {
    this.state = state
    this.streams = streams
  }

  log(kind: LogEntry['kind'], text: string, at: number = this.state.clock): void {
    const entry: LogEntry = { seq: this.state.nextLogSeq++, at, kind, text }
    this.state.log.push(entry)
    this.entries.push(entry)
  }

  schedule(event: Omit<ScheduledEvent, 'id'>): void {
    this.state.scheduled.push({ ...event, id: this.state.nextEventId++ })
    this.state.scheduled.sort((a, b) => a.at - b.at || a.id - b.id)
  }

  /**
   * Moves the clock forward to `target`, firing scheduled events on the way.
   * If `interruptible` and an interrupting event fires, stops at its time and
   * returns it.
   */
  advanceTo(target: number, interruptible: boolean): ScheduledEvent | undefined {
    for (;;) {
      const next = this.state.scheduled[0]
      if (!next || next.at > target) break
      this.state.scheduled.shift()
      this.setClock(Math.max(this.state.clock, next.at))
      const prefix = next.kind === 'fated' ? 'Fate stirs' : 'Event'
      this.log(next.kind === 'fated' ? 'fated' : 'event', `${prefix}: ${next.title}`)
      if (next.threadId) openThread(this, next.threadId)
      if (next.interrupts && interruptible) {
        this.interruptedBy = next
        return next
      }
    }
    this.setClock(target)
    return undefined
  }

  /** Time skip, one season per step. Each season may roll a life event. */
  timeSkip(seasons: number): void {
    const cal = this.state.world.calendar
    const start = this.state.clock
    const seasonLength = minutesPerSeason(cal)
    const rng = this.streams.get('skip')
    for (let k = 1; k <= seasons; k++) {
      const interrupt = this.advanceTo(start + k * seasonLength, true)
      if (interrupt) {
        this.log(
          'skip',
          `The years slow. Skip interrupted after ${formatDuration(this.state.clock - start, cal)}.`,
        )
        return
      }
      if (rng.chance(SKIP_EVENT_CHANCE_PER_SEASON)) {
        const chapter = this.state.life.chapter
        const options = this.state.world.skipEvents
          .filter((e) => e.weight > 0 && (!e.chapters || e.chapters.includes(chapter)))
          .map((e) => ({ value: e, weight: e.weight }))
        if (options.length > 0) this.log('event', rng.weighted(options).text)
      }
    }
    this.log('skip', `${formatDuration(this.state.clock - start, cal)} pass.`)
  }

  private setClock(time: number): void {
    // NPCs age in season steps: one tick per season boundary crossed.
    const previous = this.state.clock
    const seasonLength = minutesPerSeason(this.state.world.calendar)
    const firstBoundary = (Math.floor(previous / seasonLength) + 1) * seasonLength
    for (let b = firstBoundary; b <= time; b += seasonLength) {
      this.state.clock = b
      npcSeasonTick(this)
      naturalGrowthSeason(this.state)
      fateSeasonTick(this)
      agingSeasonTick(this)
      // A life that ends here stops the clock and the rest of the action.
      if (!this.state.life.alive) throw new LifeEnded('life ended')
    }
    this.state.clock = time
    // Recovery: one step per whole hour boundary crossed.
    const hours = Math.floor(time / MINUTES_PER_HOUR) - Math.floor(previous / MINUTES_PER_HOUR)
    if (hours > 0) hourlyRecovery(this, hours)
    const age = ageInYears(this.state)
    const chapter = chapterForAge(age, this.state.world.lifespanYears)
    const from = chapterIndex(this.state.life.chapter)
    const to = chapterIndex(chapter)
    for (let i = from + 1; i <= to; i++) {
      const reached = LIFE_CHAPTERS[i] as LifeChapter
      this.state.life.chapter = reached
      this.log('chapter', `A new chapter of your life begins: ${reached}.`)
      if (reached === 'Youth' && !this.state.character.awakened) awaken(this)
    }
    this.state.life.chapter = chapter
  }

  finish(): StepResult {
    if (this.state.life.alive) {
      evaluateTitles(this)
      revealRoutes(this)
      evaluateDestiny(this)
      clampPools(this.state)
    }
    this.state.rng = this.streams.snapshot()
    const result: StepResult = { state: this.state, entries: this.entries }
    if (this.interruptedBy) result.interruptedBy = this.interruptedBy
    return result
  }
}
