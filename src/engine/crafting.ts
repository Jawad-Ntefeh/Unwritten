import { addItem, itemCount, itemDef, removeItem } from './body'
import {
  addSkillXp,
  effectiveStat,
  findSkill,
  noteFind,
  pickByRarity,
  RuleError,
  type StepContext,
} from './character'
import { CHAPTER_PROFILES } from './chapters'
import { rarityIndex, rollRarity, type Rarity } from './rarity'
import type { GameState, ItemDef, KnowledgeDef, RecipeDef } from './state'
import type { Location } from './worldTypes'

/**
 * Gathering, study, crafting, refining and gear.
 *
 * Knowledge (0-10 per field) raises the floor and ceiling of rarity rolls when
 * gathering and crafting. The rarest material in a recipe caps what it can
 * make. Refining gear past +3 can break it.
 */

export const KNOWLEDGE_MAX = 10
/** XP to go from `level` to `level + 1`. */
export const knowledgeXpToNext = (level: number) => 100 * (level + 1)
/** Study XP per hour before Mind, age and place. */
export const STUDY_BASE_XP_PER_HOUR = 4
/** Knowledge XP from doing: per gathering block and per craft. */
export const GATHER_KNOWLEDGE_XP = 5
export const CRAFT_KNOWLEDGE_XP = 15
export const GATHER_BLOCK_HOURS = 2
export const GATHER_SKILL_XP = 15
export const CRAFT_SKILL_XP = 30
/** Chance per point of danger, per gathering block, that something finds you. */
export const GATHER_AMBUSH_PERCENT_PER_DANGER = 3
export const REFINE_MAX = 10
export const REFINE_HOURS = 1
/** Below this refine level a failed refine only wastes the ore. */
export const REFINE_SAFE_LEVEL = 3

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const rarityMin = (a: Rarity, b: Rarity): Rarity => (rarityIndex(a) <= rarityIndex(b) ? a : b)

// ---------------------------------------------------------------------------
// Knowledge

export function knowledgeDef(state: GameState, id: string): KnowledgeDef {
  const def = state.world.knowledge.find((k) => k.id === id)
  if (!def) throw new RuleError(`Unknown field of knowledge: ${id}`)
  return def
}

export function knowledgeLevel(state: GameState, id: string): number {
  return state.knowledge[id]?.level ?? 0
}

/** Highest rarity knowledge lets you reach: Rare at 0, Epic at 2, Legendary at 5, Mythic at 8. */
export function knowledgeCeiling(level: number): Rarity {
  if (level >= 8) return 'Mythic'
  if (level >= 5) return 'Legendary'
  if (level >= 2) return 'Epic'
  return 'Rare'
}

/** Lowest rarity knowledge allows: Uncommon from 4, Rare from 7. Never higher. */
export function knowledgeFloor(level: number): Rarity {
  if (level >= 7) return 'Rare'
  if (level >= 4) return 'Uncommon'
  return 'Common'
}

export function addKnowledgeXp(ctx: StepContext, id: string, xp: number): void {
  const def = knowledgeDef(ctx.state, id)
  const k = (ctx.state.knowledge[id] ??= { level: 0, xp: 0 })
  if (k.level >= KNOWLEDGE_MAX || xp <= 0) return
  k.xp += xp
  while (k.level < KNOWLEDGE_MAX && k.xp >= knowledgeXpToNext(k.level)) {
    k.xp -= knowledgeXpToNext(k.level)
    k.level += 1
    ctx.log('study', `[KNOWLEDGE] ${def.name} rises to ${k.level}.`)
  }
  if (k.level >= KNOWLEDGE_MAX) k.xp = 0
}

/** The best skill you have that helps this field (level 0 if none). */
export function bestFieldSkill(state: GameState, field: KnowledgeDef) {
  let best: { defId: string; level: number } | null = null
  for (const id of field.skills) {
    const s = findSkill(state, id)
    if (s && (!best || s.level > best.level)) best = s
  }
  return best
}

function trainFieldSkill(ctx: StepContext, field: KnowledgeDef, xp: number): void {
  const best = bestFieldSkill(ctx.state, field)
  if (best) addSkillXp(ctx, findSkill(ctx.state, best.defId)!, xp)
}

/** Knowledge field that covers a material kind. */
export function fieldForKind(state: GameState, kind: string): KnowledgeDef | undefined {
  return state.world.knowledge.find((k) => k.kinds.includes(kind))
}

// ---------------------------------------------------------------------------
// Study

/** Study XP per hour here: 4 + Mind/2, scaled by age; doubled at libraries and cities. */
export function studyXpPerHour(state: GameState, location: Location): number {
  const base = STUDY_BASE_XP_PER_HOUR + Math.floor(effectiveStat(state, 'Mind') / 2)
  const growth = CHAPTER_PROFILES[state.life.chapter].growthRate
  const place = state.world.studyBonusKinds.includes(location.kind) ? 2 : 1
  return Math.floor(base * growth * place)
}

export function requireStudy(state: GameState, location: Location, fieldId: string): void {
  knowledgeDef(state, fieldId)
  const bonus = state.world.studyBonusKinds.includes(location.kind)
  if (!location.settlement && !bonus) throw new RuleError('There is no one here to learn from.')
}

export function study(ctx: StepContext, location: Location, fieldId: string, minutes: number) {
  const hours = Math.floor(minutes / 60)
  const def = knowledgeDef(ctx.state, fieldId)
  ctx.log('study', `You study ${def.name} for ${hours} hours.`)
  addKnowledgeXp(ctx, fieldId, hours * studyXpPerHour(ctx.state, location))
}

// ---------------------------------------------------------------------------
// Gathering

/** Material kinds you can gather here (from the location's resources). */
export function gatherKindsHere(state: GameState, location: Location): string[] {
  const kinds = new Set<string>()
  for (const id of location.resources) {
    const res = state.world.resources.find((r) => r.id === id)
    if (res) kinds.add(res.kind)
  }
  return [...kinds].sort()
}

export function requireGather(state: GameState, location: Location, kind: string): void {
  if (!gatherKindsHere(state, location).includes(kind)) {
    throw new RuleError(`There is nothing of that kind to gather here.`)
  }
}

/** The rarity limits for gathering a kind here. */
export function gatherLimits(state: GameState, location: Location, kind: string) {
  const here = location.resources
    .map((id) => state.world.resources.find((r) => r.id === id))
    .filter((r) => r?.kind === kind)
  const best = here.reduce<Rarity>(
    (top, r) => (rarityIndex(r!.rarity) > rarityIndex(top) ? r!.rarity : top),
    'Common',
  )
  const field = fieldForKind(state, kind)
  const level = field ? knowledgeLevel(state, field.id) : 0
  const ceiling = rarityMin(best, knowledgeCeiling(level))
  const floor = rarityMin(knowledgeFloor(level), ceiling)
  return { floor, ceiling }
}

/** Gathers one block: rolls a material rarity and picks a resource of that kind here. */
export function gatherBlock(ctx: StepContext, location: Location, kind: string): void {
  const { state } = ctx
  const rng = ctx.streams.get('gather')
  const { floor, ceiling } = gatherLimits(state, location, kind)
  const roll = rollRarity(rng, {
    category: 'material',
    luck: effectiveStat(state, 'Luck'),
    pity: state.pity.material ?? 0,
    floor,
    ceiling,
  })
  state.pity.material = roll.pity
  const pool = location.resources
    .map((id) => state.world.resources.find((r) => r.id === id)!)
    .filter((r) => r.kind === kind)
  // Resources rarer than your knowledge reaches stay out of the pool.
  const reachable = pool
    .filter((r) => rarityIndex(r.rarity) <= rarityIndex(ceiling))
    .sort((a, b) => rarityIndex(a.rarity) - rarityIndex(b.rarity))
  const field = fieldForKind(state, kind)
  if (reachable.length === 0) {
    ctx.log('gather', 'You search, but you do not know what to look for here.')
    if (field) addKnowledgeXp(ctx, field.id, GATHER_KNOWLEDGE_XP)
    return
  }
  const res = pickByRarity(reachable, roll.rarity, rng) ?? reachable[0]!
  const skill = field ? bestFieldSkill(state, field) : null
  const qty = 1 + Math.floor((skill?.level ?? 0) / 4)
  addItem(state, res.id, qty)
  const item = itemDef(state, res.id)
  ctx.log('gather', `You gather ${qty > 1 ? `${qty} x ` : ''}${item.name} [${item.rarity}].`)
  noteFind(ctx, item.rarity, `Material: ${item.name}`)
  if (field) {
    addKnowledgeXp(ctx, field.id, GATHER_KNOWLEDGE_XP)
    trainFieldSkill(ctx, field, GATHER_SKILL_XP)
  }
}

// ---------------------------------------------------------------------------
// Crafting

export function recipeDef(state: GameState, id: string): RecipeDef {
  const def = state.world.recipes.find((r) => r.id === id)
  if (!def) throw new RuleError(`Unknown recipe: ${id}`)
  return def
}

/** Recipes you know enough to attempt. Others stay hidden. */
export function knownRecipes(state: GameState): RecipeDef[] {
  return state.world.recipes.filter((r) => knowledgeLevel(state, r.discipline) >= r.minKnowledge)
}

/** Items you carry that fit a recipe slot. */
export function slotCandidates(state: GameState, recipe: RecipeDef, slot: number): ItemDef[] {
  const s = recipe.slots[slot]
  if (!s) return []
  return state.inventory
    .map((stack) => itemDef(state, stack.itemId))
    .filter((d) => d.materialKind !== undefined && s.kinds.includes(d.materialKind))
}

/** Checks a craft before any time passes; returns the rarity limits. */
export function requireCraft(
  state: GameState,
  location: Location,
  recipeId: string,
  inputs: readonly string[],
): { floor: Rarity; ceiling: Rarity } {
  const recipe = recipeDef(state, recipeId)
  if (!knownRecipes(state).includes(recipe)) throw new RuleError(`Unknown recipe: ${recipeId}`)
  if (recipe.needsSettlement && !location.settlement) {
    throw new RuleError(`${recipe.name} needs a workshop in a settlement.`)
  }
  if (inputs.length !== recipe.slots.length) {
    throw new RuleError(`${recipe.name} needs ${recipe.slots.length} materials.`)
  }
  const need = new Map<string, number>()
  let cap: Rarity = 'Mythic'
  recipe.slots.forEach((slot, i) => {
    const def = itemDef(state, inputs[i]!)
    if (!def.materialKind || !slot.kinds.includes(def.materialKind)) {
      throw new RuleError(`${def.name} does not fit (needs ${slot.kinds.join(' or ')}).`)
    }
    need.set(def.id, (need.get(def.id) ?? 0) + slot.qty)
    cap = rarityMin(cap, def.rarity)
  })
  for (const [id, qty] of need) {
    if (itemCount(state, id) < qty) {
      throw new RuleError(`Not enough ${itemDef(state, id).name} (need ${qty}).`)
    }
  }
  const level = knowledgeLevel(state, recipe.discipline)
  const ceiling = rarityMin(cap, knowledgeCeiling(level))
  return { floor: rarityMin(knowledgeFloor(level), ceiling), ceiling }
}

/** Chance (percent) a craft fails and the materials are lost. */
export function craftFailChance(state: GameState, recipe: RecipeDef): number {
  const field = knowledgeDef(state, recipe.discipline)
  const skill = bestFieldSkill(state, field)?.level ?? 0
  return clamp(35 - 6 * skill - 2 * knowledgeLevel(state, field.id), 0, 35)
}

export function craft(
  ctx: StepContext,
  location: Location,
  recipeId: string,
  inputs: readonly string[],
): void {
  const { state } = ctx
  const { floor, ceiling } = requireCraft(state, location, recipeId, inputs)
  const recipe = recipeDef(state, recipeId)
  const field = knowledgeDef(state, recipe.discipline)
  const rng = ctx.streams.get('craft')
  recipe.slots.forEach((slot, i) => removeItem(state, inputs[i]!, slot.qty))

  if (rng.int(1, 100) <= craftFailChance(state, recipe)) {
    ctx.log(
      'craft',
      `[CRAFT FAILED] Your ${recipe.name.toLowerCase()} is ruined. The materials are lost.`,
    )
    addKnowledgeXp(ctx, field.id, Math.floor(CRAFT_KNOWLEDGE_XP / 2))
    trainFieldSkill(ctx, field, Math.floor(CRAFT_SKILL_XP / 2))
    return
  }
  const roll = rollRarity(rng, {
    category: 'craft',
    luck: effectiveStat(state, 'Luck'),
    pity: state.pity.craft ?? 0,
    floor,
    ceiling,
  })
  state.pity.craft = roll.pity
  const outputs = recipe.outputs.map((id) => itemDef(state, id))
  const item = pickByRarity(outputs, roll.rarity, rng) ?? outputs[0]!
  addItem(state, item.id)
  ctx.log('craft', `[CRAFTED] ${item.name} [${item.rarity}].`)
  const best = state.deeds.bestCraft
  if (!best || rarityIndex(item.rarity) > rarityIndex(best)) state.deeds.bestCraft = item.rarity
  noteFind(ctx, item.rarity, `Crafted: ${item.name}`)
  addKnowledgeXp(ctx, field.id, CRAFT_KNOWLEDGE_XP)
  trainFieldSkill(ctx, field, CRAFT_SKILL_XP)
}

// ---------------------------------------------------------------------------
// Gear: equip and refine

export function gearPiece(state: GameState, uid: string) {
  const g = state.gear.find((x) => x.uid === uid)
  if (!g) throw new RuleError('You do not have that piece of gear.')
  return g
}

export function gearLabel(state: GameState, uid: string): string {
  const g = gearPiece(state, uid)
  const def = itemDef(state, g.itemId)
  return g.refine > 0 ? `${def.name} +${g.refine}` : def.name
}

export function equip(ctx: StepContext, uid: string): void {
  const { state } = ctx
  const g = gearPiece(state, uid)
  const slot = itemDef(state, g.itemId).gear!.slot
  state.equipped[slot] = uid
  ctx.log('system', `You equip ${gearLabel(state, uid)}.`)
}

export function unequip(ctx: StepContext, slot: 'weapon' | 'armor'): void {
  const uid = ctx.state.equipped[slot]
  if (!uid) throw new RuleError('Nothing is equipped there.')
  ctx.log('system', `You take off ${gearLabel(ctx.state, uid)}.`)
  ctx.state.equipped[slot] = null
}

/** Attack and defence from equipped gear, refine levels included. */
export function gearBonus(state: GameState): { attack: number; defense: number } {
  let attack = 0
  let defense = 0
  for (const uid of [state.equipped.weapon, state.equipped.armor]) {
    const g = uid ? state.gear.find((x) => x.uid === uid) : undefined
    if (!g) continue
    const stats = itemDef(state, g.itemId).gear
    if (!stats) continue
    if (stats.slot === 'weapon') attack += stats.attack + g.refine
    else defense += stats.defense + g.refine
  }
  return { attack, defense }
}

const SMITHING = 'smithing'

function smithingLevel(state: GameState): number {
  return state.world.knowledge.some((k) => k.id === SMITHING) ? knowledgeLevel(state, SMITHING) : 0
}

/** Success chance (percent) of refining a piece with an ore. */
export function refineChance(state: GameState, uid: string, oreId: string): number {
  const g = gearPiece(state, uid)
  const ore = itemDef(state, oreId)
  return clamp(95 - 12 * g.refine + 3 * smithingLevel(state) + 5 * rarityIndex(ore.rarity), 5, 95)
}

/** Chance (percent) that a failed refine at +3 or more destroys the piece. */
export function breakChance(state: GameState): number {
  return clamp(50 - 4 * smithingLevel(state), 10, 50)
}

export function requireRefine(state: GameState, location: Location, uid: string, oreId: string) {
  const g = gearPiece(state, uid)
  if (g.refine >= REFINE_MAX) throw new RuleError('It cannot be refined any further.')
  const ore = itemDef(state, oreId)
  if (ore.materialKind !== 'ore') throw new RuleError(`${ore.name} is not ore.`)
  if (itemCount(state, oreId) < 1) throw new RuleError(`You have no ${ore.name}.`)
  if (!location.settlement) throw new RuleError('Refining needs a forge in a settlement.')
}

export function refine(ctx: StepContext, location: Location, uid: string, oreId: string): void {
  const { state } = ctx
  requireRefine(state, location, uid, oreId)
  const rng = ctx.streams.get('craft')
  const chance = refineChance(state, uid, oreId)
  removeItem(state, oreId)
  const g = gearPiece(state, uid)
  const name = gearLabel(state, uid)
  if (rng.int(1, 100) <= chance) {
    g.refine += 1
    ctx.log('craft', `[REFINED] ${name} becomes +${g.refine}.`)
  } else if (g.refine < REFINE_SAFE_LEVEL) {
    ctx.log('craft', `The refining fails. ${name} is unchanged.`)
  } else if (rng.int(1, 100) <= breakChance(state)) {
    state.gear = state.gear.filter((x) => x !== g)
    if (state.equipped.weapon === uid) state.equipped.weapon = null
    if (state.equipped.armor === uid) state.equipped.armor = null
    ctx.log('craft', `[BROKEN] ${name} shatters in the forge.`)
  } else {
    g.refine -= 1
    ctx.log('craft', `The refining fails. ${name} weakens to +${g.refine}.`)
  }
  if (state.world.knowledge.some((k) => k.id === SMITHING)) addKnowledgeXp(ctx, SMITHING, 5)
}
