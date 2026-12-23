import {
  combatSkills,
  currentScene,
  CORE_STATS,
  effectiveStat,
  derivedStats,
  exitsFrom,
  fleeChance,
  gatherKindsHere,
  itemDef,
  journal,
  knownRecipes,
  locationById,
  itemCount,
  knowledgeLevel,
  npcsHere,
  rarityIndex,
  RECRUIT_MIN_DISPOSITION,
  seasonsPerYear,
  slotCandidates,
  type Action,
  type CoreStat,
  type FateCondition,
  type GameState,
  type Location,
  type Rng,
} from '../engine'

/**
 * Bots that play a life for the balance tools. A bot only picks actions; the
 * engine still checks every one, exactly as for a player. Bots draw from
 * their own generator, never from the game's streams, so a life with a bot
 * replays like any other.
 */

export const POLICIES = ['saga', 'drifter', 'adventurer', 'scholar', 'greedy'] as const
export type Policy = (typeof POLICIES)[number]

export const STANCES = ['follow', 'defy', 'random'] as const
/** How a bot answers fate's choices: keep to it, refuse it, or either. */
export type FateStance = (typeof STANCES)[number]

export const POLICY_INFO: Readonly<Record<Policy, string>> = {
  saga: 'Plays the life as a player now does: one manga chapter at a time, picking among the scene choices (no hunts while hurt).',
  drifter: 'Lets the years pass, a year at a time. Fights only what finds them.',
  greedy:
    'Trains its best stat for a week every season from birth, then skips the rest of the season. Tests stat pacing.',
  adventurer:
    'Each season: explores, travels, trains, practises, talks and recruits, then lets the season pass.',
  scholar: 'Each season: studies, gathers and crafts at settlements, trains Mind, then rests.',
}

export const STANCE_INFO: Readonly<Record<FateStance, string>> = {
  follow:
    'Accepts what fate offers, and works toward each revealed thread as a player reading the journal would.',
  defy: 'Refuses what fate offers whenever it can, and never works toward a thread.',
  random: 'Answers fate at random, and never works toward a thread on purpose.',
}

export interface BotContext {
  policy: Policy
  stance: FateStance
  rng: Rng
  /** Seasons in which the bot already did its activity (it then lets time pass). */
  busySeasons: Set<number>
  /** Steps taken toward fate's goals in the current season (see `seekAction`). */
  seeking?: { season: number; steps: number }
  /** The greedy bot's chosen stat: its best at the first training, kept for life. */
  focus?: CoreStat
}

/** Steps a bot that follows fate may spend each season on a revealed thread's goal. */
export const SEEK_STEPS_PER_SEASON = 6

function hpFraction(state: GameState): number {
  const max = derivedStats(state).maxHp
  return max > 0 ? state.character.pools.hp / max : 0
}

function healingItem(state: GameState): string | null {
  const stack = state.inventory.find((s) => {
    const e = itemDef(state, s.itemId).effect
    return itemDef(state, s.itemId).kind === 'consumable' && !!e?.heal
  })
  return stack?.itemId ?? null
}

/** Fights: heal when low, flee when losing, otherwise the strongest affordable attack. */
export function combatAction(state: GameState): Action {
  const combat = state.combat!
  const hp = hpFraction(state)
  const heal = healingItem(state)
  if (hp < 0.35 && heal) return { type: 'combat/item', itemId: heal }
  if (hp < 0.25 && fleeChance(state) >= 30) return { type: 'combat/flee' }
  const target = combat.enemies.find((e) => e.hp > 0)!.uid
  const pools = state.character.pools
  let best: { id: string | null; power: number } = { id: null, power: 0 }
  for (const def of combatSkills(state)) {
    const c = def.combat
    if (c?.kind !== 'attack') continue
    if (pools.stamina < c.stamina || pools.focus < c.focus) continue
    if (c.power > best.power) best = { id: def.id, power: c.power }
  }
  return { type: 'combat/attack', skillId: best.id, target }
}

/** Answers a waiting fate choice, if any. */
export function fateAction(state: GameState, bot: BotContext): Action | null {
  const thread = journal(state).find((t) => t.choice)
  if (!thread?.choice) return null
  const options = state.world.threads.find((d) => d.id === thread.id)?.choice?.options
  if (!options || options.length === 0) return null
  const sorted = [...options].sort((a, b) => a.defiance - b.defiance)
  const pick =
    bot.stance === 'random'
      ? bot.rng.pick(options)
      : bot.stance === 'follow'
        ? sorted[0]!
        : sorted[sorted.length - 1]!
  return { type: 'fate/choose', threadId: thread.id, optionId: pick.id }
}

function seasonIndex(state: GameState): number {
  const cal = state.world.calendar
  return Math.floor(state.clock / (cal.daysPerSeason * 24 * 60))
}

const pass: Action = { type: 'skip', seasons: 1 }

/** Most dangerous road a bot takes before it is ready to fight. */
const SAFE_DANGER = 1

/** Body and Agility a sensible person wants before looking for fights (ordinary adult: 10). */
export const FIGHT_READY_STAT = 8

/** A sensible bot goes looking for danger only once grown enough to face it. */
export function readyToFight(state: GameState): boolean {
  return (
    state.life.chapter !== 'Childhood' &&
    effectiveStat(state, 'Body') >= FIGHT_READY_STAT &&
    effectiveStat(state, 'Agility') >= FIGHT_READY_STAT
  )
}

function adventurerActivity(state: GameState, bot: BotContext): Action[] {
  const here = locationById(state.world, state.location.current)
  const options: Action[] = []
  // Until grown enough to fight, keep to the safer roads.
  const ready = readyToFight(state)
  const exits = exitsFrom(state, here.id).filter((e) => ready || e.route.danger <= SAFE_DANGER)
  if (exits.length > 0) {
    const fresh = exits.filter((e) => !state.location.visited.includes(e.to.id))
    const exit = bot.rng.pick(fresh.length > 0 ? fresh : exits)
    options.push({ type: 'travel', to: exit.to.id })
  }
  if (readyToFight(state)) options.push({ type: 'explore', hours: 8 })
  // A fighter trains the weaker of its two fighting stats.
  const target =
    effectiveStat(state, 'Body') <= effectiveStat(state, 'Agility') ? 'Body' : 'Agility'
  options.push({ type: 'train', target, hours: 24 })
  const skills = state.world.skills.filter(
    (d) => state.character.skills.some((s) => s.defId === d.id) || d.learnable,
  )
  if (skills.length > 0) {
    options.push({ type: 'practice', skillId: bot.rng.pick(skills).id, hours: 24 })
  }
  for (const npc of npcsHere(state)) {
    if (
      state.world.allowCompanions &&
      npc.disposition >= RECRUIT_MIN_DISPOSITION &&
      !state.companions.includes(npc.id) &&
      state.companions.length < 2
    ) {
      options.push({ type: 'recruit', npcId: npc.id })
    } else {
      options.push({ type: 'talk', npcId: npc.id })
    }
  }
  return options
}

function scholarActivity(state: GameState, bot: BotContext): Action[] {
  const here = locationById(state.world, state.location.current)
  const options: Action[] = []
  const fields = state.world.knowledge
  if (fields.length > 0) options.push({ type: 'study', fieldId: bot.rng.pick(fields).id, hours: 8 })
  const kinds = gatherKindsHere(state, here)
  if (kinds.length > 0) options.push({ type: 'gather', kind: bot.rng.pick(kinds), hours: 8 })
  for (const recipe of knownRecipes(state)) {
    const inputs = recipe.slots.map((_, i) => slotCandidates(state, recipe, i)[0]?.id ?? '')
    if (inputs.every(Boolean)) options.push({ type: 'craft', recipeId: recipe.id, inputs })
  }
  options.push({ type: 'train', target: 'Mind', hours: 24 })
  const settlement = exitsFrom(state, here.id).find((e) => e.to.settlement)
  if (!here.settlement && settlement) options.push({ type: 'travel', to: settlement.to.id })
  else if (here.settlement && bot.rng.int(1, 4) === 1) {
    const exits = exitsFrom(state, here.id)
    if (exits.length > 0) options.push({ type: 'travel', to: bot.rng.pick(exits).to.id })
  }
  return options
}

/** First step on the shortest known road to a place that passes `goal`, or null. */
function stepToward(state: GameState, goal: (loc: Location) => boolean): Action | null {
  const start = state.location.current
  const firstHop = new Map<string, string>([[start, '']])
  const queue = [start]
  const ready = readyToFight(state)
  while (queue.length > 0) {
    const id = queue.shift()!
    for (const exit of exitsFrom(state, id)) {
      if (!ready && exit.route.danger > SAFE_DANGER) continue
      if (firstHop.has(exit.to.id)) continue
      const hop = id === start ? exit.to.id : firstHop.get(id)!
      if (goal(exit.to)) return { type: 'travel', to: hop }
      firstHop.set(exit.to.id, hop)
      queue.push(exit.to.id)
    }
  }
  return null
}

function stepFor(state: GameState, c: FateCondition, bot: BotContext): Action | null {
  const here = locationById(state.world, state.location.current)
  const npcs = npcsHere(state).filter((n) => !state.companions.includes(n.id))
  switch (c.kind) {
    case 'visitKind':
      return stepToward(state, (l) => l.kind === c.locationKind)
    case 'skillLevel': {
      const known = state.character.skills
        .filter(
          (s) =>
            !c.category ||
            state.world.skills.find((d) => d.id === s.defId)?.category === c.category,
        )
        .sort((a, b) => b.level - a.level)[0]
      return known ? { type: 'practice', skillId: known.defId, hours: 24 } : null
    }
    case 'reputation': {
      const member = npcs.find((n) => n.factionId === c.factionId)
      if (member) return { type: 'talk', npcId: member.id }
      const homes = new Set(
        state.npcs.filter((n) => n.alive && n.factionId === c.factionId).map((n) => n.locationId),
      )
      return stepToward(state, (l) => homes.has(l.id))
    }
    case 'defeatTier': {
      // Work up one tier at a time, and only when rested.
      if (!readyToFight(state) || hpFraction(state) < 0.8) return null
      // A sensible fighter: no deeper than their best attack skill can answer.
      const attack = Math.max(
        0,
        ...combatSkills(state)
          .filter((d) => d.combat?.kind === 'attack')
          .map((d) => state.character.skills.find((s) => s.defId === d.id)?.level ?? 0),
      )
      // ...and no deeper than its body can take (an ordinary adult: danger 3).
      const body = Math.min(effectiveStat(state, 'Body'), effectiveStat(state, 'Agility')) - 7
      const danger = Math.max(
        0,
        Math.min(c.tier - 1, state.deeds.maxTierDefeated + 1, attack + 1, body),
      )
      if (here.danger >= danger && here.danger <= danger + 1) return { type: 'explore', hours: 8 }
      return stepToward(state, (l) => l.danger >= danger && l.danger <= danger + 1)
    }
    case 'knowledge': {
      // 'any field': keep at the one furthest along.
      const field =
        c.fieldId === '*'
          ? [...state.world.knowledge].sort(
              (x, y) => knowledgeLevel(state, y.id) - knowledgeLevel(state, x.id),
            )[0]?.id
          : c.fieldId
      return field ? { type: 'study', fieldId: field, hours: 8 } : null
    }
    case 'companions': {
      if (!state.world.allowCompanions || state.life.chapter === 'Childhood') return null
      const friend = [...npcs].sort((a, b) => b.disposition - a.disposition)[0]
      if (!friend) return here.settlement ? null : stepToward(state, (l) => l.settlement)
      return friend.disposition >= RECRUIT_MIN_DISPOSITION
        ? { type: 'recruit', npcId: friend.id }
        : { type: 'talk', npcId: friend.id }
    }
    case 'craftRarity':
      return craftStep(state, here, rarityIndex(c.rarity), bot)
  }
}

/**
 * Crafting toward a rarity: a craft cannot come out rarer than its least rare
 * material, so craft only with good enough materials, and gather until then.
 */
function craftStep(state: GameState, here: Location, need: number, bot: BotContext): Action | null {
  const recipes = knownRecipes(state)
  for (const recipe of recipes) {
    const inputs = recipe.slots.map(
      (_, i) =>
        [...slotCandidates(state, recipe, i)].sort(
          (a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity),
        )[0],
    )
    if (!inputs.every((d) => d && rarityIndex(d.rarity) >= need)) continue
    const qty = new Map<string, number>()
    recipe.slots.forEach((slot, i) =>
      qty.set(inputs[i]!.id, (qty.get(inputs[i]!.id) ?? 0) + slot.qty),
    )
    if ([...qty].some(([id, n]) => itemCount(state, id) < n)) continue
    if (recipe.needsSettlement && !here.settlement) return stepToward(state, (l) => l.settlement)
    return { type: 'craft', recipeId: recipe.id, inputs: inputs.map((d) => d!.id) }
  }
  const wanted = new Set(recipes.flatMap((r) => r.slots.flatMap((s) => s.kinds)))
  const kinds = gatherKindsHere(state, here).filter((k) => wanted.has(k))
  if (kinds.length > 0) return { type: 'gather', kind: bot.rng.pick(kinds), hours: 8 }
  return stepToward(state, (l) => gatherKindsHere(state, l).some((k) => wanted.has(k)))
}

/**
 * A bot that follows fate works toward the earliest-closing revealed thread,
 * a few steps a season. It reads the thread's goal straight from the state,
 * standing in for a player who understands the journal's hint.
 */
export function seekAction(state: GameState, bot: BotContext): Action | null {
  if (bot.stance !== 'follow' || bot.policy === 'drifter') return null
  const season = seasonIndex(state)
  if (bot.seeking?.season !== season) bot.seeking = { season, steps: 0 }
  if (bot.seeking.steps >= SEEK_STEPS_PER_SEASON) return null
  const open = state.destiny.threads
    .filter((t) => t.discovered && t.state === 'Pending' && state.clock >= t.opensAt)
    .sort((a, b) => a.closesAt - b.closesAt)
  for (const thread of open) {
    const step = stepFor(state, thread.condition, bot)
    if (step) {
      bot.seeking.steps += 1
      return step
    }
  }
  return null
}

/** The stat this person is best at right now (ties: the first). */
export function bestStat(state: GameState): CoreStat {
  return [...CORE_STATS].sort((a, b) => effectiveStat(state, b) - effectiveStat(state, a))[0]!
}

/** Greedy: a week of training on the best stat each season, then skip the rest of it. */
function greedyAction(state: GameState, bot: BotContext): Action {
  const season = seasonIndex(state)
  if (bot.busySeasons.has(season)) return pass
  bot.busySeasons.add(season)
  bot.focus ??= bestStat(state)
  return { type: 'train', target: bot.focus, hours: 168 }
}

/** Saga: one of the chapter's choices at random; no hunting while hurt. */
function sagaAction(state: GameState, bot: BotContext): Action {
  const scene = currentScene(state)
  if (!scene) return pass
  const hurt = hpFraction(state) < 0.5
  const options = scene.options.filter((o) => !hurt || o.kind !== 'hunt')
  return { type: 'saga/choose', optionId: bot.rng.pick(options).id }
}

/** The next action for this bot. The engine may still refuse it (see `fallbackAction`). */
export function nextAction(state: GameState, bot: BotContext): Action {
  if (state.combat) return combatAction(state)
  const fate = fateAction(state, bot)
  if (fate) return fate
  if (bot.policy === 'saga') return sagaAction(state, bot)
  if (bot.policy === 'greedy') return greedyAction(state, bot)
  if (bot.policy === 'drifter') {
    return { type: 'skip', seasons: seasonsPerYear(state.world.calendar) }
  }
  if (hpFraction(state) < 0.5) return { type: 'daily', hours: 24 }
  const seek = seekAction(state, bot)
  if (seek) return seek
  const season = seasonIndex(state)
  if (bot.busySeasons.has(season)) return pass
  bot.busySeasons.add(season)
  const options =
    bot.policy === 'adventurer' ? adventurerActivity(state, bot) : scholarActivity(state, bot)
  return options.length > 0 ? bot.rng.pick(options) : pass
}

/** What the bot does when the engine refused its first choice. */
export function fallbackAction(state: GameState): Action {
  if (state.combat) return { type: 'combat/defend' }
  return { type: 'skip', seasons: 1 }
}
