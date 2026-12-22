import {
  combatSkills,
  derivedStats,
  exitsFrom,
  fleeChance,
  gatherKindsHere,
  itemDef,
  journal,
  knownRecipes,
  locationById,
  npcsHere,
  RECRUIT_MIN_DISPOSITION,
  seasonsPerYear,
  slotCandidates,
  type Action,
  type GameState,
  type Rng,
} from '../engine'

/**
 * Bots that play a life for the balance tools. A bot only picks actions; the
 * engine still checks every one, exactly as for a player. Bots draw from
 * their own generator, never from the game's streams, so a life with a bot
 * replays like any other.
 */

export const POLICIES = ['drifter', 'adventurer', 'scholar'] as const
export type Policy = (typeof POLICIES)[number]

export const STANCES = ['follow', 'defy', 'random'] as const
/** How a bot answers fate's choices: keep to it, refuse it, or either. */
export type FateStance = (typeof STANCES)[number]

export const POLICY_INFO: Readonly<Record<Policy, string>> = {
  drifter: 'Lets the years pass, a year at a time. Fights only what finds them.',
  adventurer:
    'Each season: explores, travels, trains, practises, talks and recruits, then lets the season pass.',
  scholar: 'Each season: studies, gathers and crafts at settlements, trains Mind, then rests.',
}

export interface BotContext {
  policy: Policy
  stance: FateStance
  rng: Rng
  /** Seasons in which the bot already did its activity (it then lets time pass). */
  busySeasons: Set<number>
}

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

function adventurerActivity(state: GameState, bot: BotContext): Action[] {
  const here = locationById(state.world, state.location.current)
  const options: Action[] = []
  const exits = exitsFrom(state, here.id)
  if (exits.length > 0) {
    const fresh = exits.filter((e) => !state.location.visited.includes(e.to.id))
    const exit = bot.rng.pick(fresh.length > 0 ? fresh : exits)
    options.push({ type: 'travel', to: exit.to.id })
  }
  if (state.life.chapter !== 'Childhood') options.push({ type: 'explore', hours: 8 })
  const target = bot.rng.pick(['Body', 'Agility', 'Spirit', 'Presence', 'Mind'])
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

/** The next action for this bot. The engine may still refuse it (see `fallbackAction`). */
export function nextAction(state: GameState, bot: BotContext): Action {
  if (state.combat) return combatAction(state)
  const fate = fateAction(state, bot)
  if (fate) return fate
  if (bot.policy === 'drifter') {
    return { type: 'skip', seasons: seasonsPerYear(state.world.calendar) }
  }
  if (hpFraction(state) < 0.5) return { type: 'daily', hours: 24 }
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
