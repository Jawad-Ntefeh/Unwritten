import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import { itemCount } from './body'
import { derivedStats, effectiveStat } from './character'
import {
  breakChance,
  craftFailChance,
  gatherKindsHere,
  gatherLimits,
  gearBonus,
  knowledgeCeiling,
  knowledgeFloor,
  knowledgeXpToNext,
  knownRecipes,
  recipeDef,
  refineChance,
  studyXpPerHour,
} from './crafting'
import { applyAction, createRun, replay } from './engine'
import { locationById } from './navigation'
import { rarityIndex } from './rarity'
import { parseGameState, type GameState } from './state'

function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}

const primeCache = new Map<string, GameState>()
/** A grown adult (Prime) with flat stats of 10, no skills, at `at`. */
function adult(seed = 'craft', at = 'ashmere'): GameState {
  let base = primeCache.get(seed)
  if (!base) {
    base = act(
      createRun({ runId: 'r', seed, world: TEST_WORLD_UNFATED }),
      { type: 'skip', seasons: 40 },
      { type: 'skip', seasons: 40 },
      { type: 'skip', seasons: 20 },
    )
    primeCache.set(seed, base)
  }
  const s = structuredClone(base)
  for (const p of Object.values(s.character.stats)) {
    p.base = 10
    p.trained = 0
  }
  s.character.skills = []
  s.character.titles = []
  s.inventory = []
  s.location.current = at
  const max = derivedStats(s)
  s.character.pools = { hp: max.maxHp, stamina: max.maxStamina, focus: max.maxFocus }
  return s
}

const withSkill = (s: GameState, defId: string, level: number) => {
  s.character.skills.push({ defId, level, xp: 0, acquiredAt: s.clock })
  return s
}
const withKnowledge = (s: GameState, id: string, level: number) => {
  s.knowledge[id] = { level, xp: 0 }
  return s
}
const give = (s: GameState, itemId: string, qty = 1) => act(s, { type: 'debug/give', itemId, qty })
const here = (s: GameState) => locationById(s.world, s.location.current)
const rarityOf = (s: GameState, id: string) => s.world.items.find((i) => i.id === id)!.rarity

describe('knowledge', () => {
  it('raises the rarity ceiling and floor in steps', () => {
    expect([0, 1, 2, 4, 5, 7, 8, 10].map(knowledgeCeiling)).toEqual([
      'Rare',
      'Rare',
      'Epic',
      'Epic',
      'Legendary',
      'Legendary',
      'Mythic',
      'Mythic',
    ])
    expect([0, 3, 4, 6, 7, 10].map(knowledgeFloor)).toEqual([
      'Common',
      'Common',
      'Uncommon',
      'Uncommon',
      'Rare',
      'Rare',
    ])
  })

  it('every field starts at 0', () => {
    const s = createRun({ runId: 'r', seed: 'k', world: TEST_WORLD_UNFATED })
    expect(Object.keys(s.knowledge).sort()).toEqual(TEST_WORLD.knowledge.map((k) => k.id).sort())
    expect(Object.values(s.knowledge).every((k) => k.level === 0 && k.xp === 0)).toBe(true)
  })
})

describe('study', () => {
  it('needs a settlement or a library', () => {
    const wood = adult('craft', 'whisperwood')
    expect(() => applyAction(wood, { type: 'study', fieldId: 'herbs', hours: 4 })).toThrow(
      'no one here to learn from',
    )
  })

  it('earns XP from Mind and age, twice as fast in a town', () => {
    const village = adult()
    const town = adult('craft', 'kingsford')
    // Prime: growth 1. Mind 10: 4 + 5 = 9 an hour.
    expect(studyXpPerHour(village, here(village))).toBe(9)
    expect(studyXpPerHour(town, here(town))).toBe(18)
    const after = act(village, { type: 'study', fieldId: 'herbs', hours: 8 })
    expect(after.knowledge.herbs).toEqual({ level: 0, xp: 72 })
    const more = act(after, { type: 'study', fieldId: 'herbs', hours: 8 })
    expect(more.knowledge.herbs).toEqual({ level: 1, xp: 144 - knowledgeXpToNext(0) })
    expect(more.log.some((e) => e.text === '[KNOWLEDGE] Herb Lore rises to 1.')).toBe(true)
  })

  it('stops at level 10', () => {
    const s = withKnowledge(adult('craft', 'kingsford'), 'herbs', 10)
    const after = act(s, { type: 'study', fieldId: 'herbs', hours: 24 })
    expect(after.knowledge.herbs).toEqual({ level: 10, xp: 0 })
  })
})

describe('gathering', () => {
  it('offers the kinds of material found here', () => {
    const s = adult('craft', 'whisperwood')
    expect(gatherKindsHere(s, here(s))).toEqual(['game', 'herb', 'wood'])
    expect(() => applyAction(s, { type: 'gather', kind: 'ore', hours: 4 })).toThrow(
      'nothing of that kind',
    )
  })

  it('gathers one material per 2-hour block and teaches by doing', () => {
    const s = act(adult(), { type: 'gather', kind: 'herb', hours: 6 })
    expect(itemCount(s, 'silverleaf')).toBe(3)
    expect(s.log.filter((e) => e.kind === 'gather')).toHaveLength(3)
    expect(s.knowledge.herbs!.xp).toBe(15)
  })

  it('a skilled gatherer brings back more and the skill grows', () => {
    const s = withSkill(adult(), 'herbalism', 4)
    const after = act(s, { type: 'gather', kind: 'herb', hours: 2 })
    expect(itemCount(after, 'silverleaf')).toBe(2)
    expect(after.character.skills[0]!.xp).toBe(15)
  })

  it('never goes above what knowledge reaches', () => {
    const shrine = adult('craft', 'ember-shrine')
    // Aether Shard (Epic) and Starglass (Legendary) are beyond a novice.
    expect(gatherLimits(shrine, here(shrine), 'crystal').ceiling).toBe('Rare')
    const blind = act(shrine, { type: 'gather', kind: 'crystal', hours: 2 })
    expect(blind.inventory).toEqual([])
    expect(blind.log.find((e) => e.kind === 'gather')!.text).toContain(
      'do not know what to look for',
    )

    const adept = withKnowledge(adult('craft', 'ember-shrine'), 'arcana', 2)
    expect(gatherLimits(adept, here(adept), 'crystal').ceiling).toBe('Epic')
    const found = act(adept, { type: 'gather', kind: 'crystal', hours: 24 })
    expect(itemCount(found, 'aether-shard')).toBeGreaterThan(0)
    expect(itemCount(found, 'starglass')).toBe(0)
  })

  it('knowledge raises the floor, capped by what grows here', () => {
    const wood = withKnowledge(adult('craft', 'whisperwood'), 'herbs', 7)
    // Floor Rare is capped at Uncommon here: always Moonpetal.
    expect(gatherLimits(wood, here(wood), 'herb')).toEqual({
      floor: 'Uncommon',
      ceiling: 'Uncommon',
    })
    const after = act(wood, { type: 'gather', kind: 'herb', hours: 8 })
    expect(itemCount(after, 'moonpetal')).toBe(4)
    expect(itemCount(after, 'silverleaf')).toBe(0)
  })

  it('a novice finds mostly common herbs, sometimes better', () => {
    const counts = { silverleaf: 0, moonpetal: 0 }
    for (let i = 0; i < 16; i++) {
      const s = act(adult(`g-${i}`, 'whisperwood'), { type: 'gather', kind: 'herb', hours: 24 })
      counts.silverleaf += itemCount(s, 'silverleaf')
      counts.moonpetal += itemCount(s, 'moonpetal')
    }
    expect(counts.silverleaf).toBeGreaterThan(counts.moonpetal)
    expect(counts.moonpetal).toBeGreaterThan(0)
  })

  it('danger can interrupt gathering with a fight', () => {
    let fights = 0
    for (let i = 0; i < 12; i++) {
      const s = act(adult(`amb-${i}`, 'old-delve'), { type: 'gather', kind: 'ore', hours: 24 })
      if (s.combat) {
        fights++
        expect(s.combat.origin).toBe('gather')
      }
    }
    expect(fights).toBeGreaterThan(0)
  })
})

describe('crafting', () => {
  it('hides recipes until knowledge allows them', () => {
    const s = adult()
    expect(knownRecipes(s).map((r) => r.id)).not.toContain('elixir')
    expect(knownRecipes(s).map((r) => r.id)).not.toContain('mind-tea')
    const sage = withKnowledge(adult(), 'alchemy', 4)
    expect(knownRecipes(sage).map((r) => r.id)).toContain('elixir')
    const s2 = give(give(s, 'grave-dust'), 'aether-shard')
    expect(() =>
      applyAction(s2, {
        type: 'craft',
        recipeId: 'elixir',
        inputs: ['grave-dust', 'aether-shard'],
      }),
    ).toThrow('Unknown recipe')
  })

  it('checks materials, quantities and workshops', () => {
    const s = give(give(adult(), 'silverleaf', 1), 'iron-ore', 3)
    const brew = (inputs: string[]): Action => ({ type: 'craft', recipeId: 'healing-brew', inputs })
    expect(() => applyAction(s, brew(['iron-ore']))).toThrow('does not fit')
    expect(() => applyAction(s, brew(['silverleaf']))).toThrow('Not enough Silverleaf')
    expect(() => applyAction(s, brew([]))).toThrow('needs 1 materials')

    const wood = give(give(adult('craft', 'whisperwood'), 'iron-ore', 2), 'oak', 1)
    expect(() =>
      applyAction(wood, { type: 'craft', recipeId: 'forge-blade', inputs: ['iron-ore', 'oak'] }),
    ).toThrow('needs a workshop')
  })

  it('a novice often fails; skill and knowledge make it reliable', () => {
    const recipe = recipeDef(adult(), 'healing-brew')
    expect(craftFailChance(adult(), recipe)).toBe(35)
    expect(craftFailChance(withSkill(adult(), 'alchemy', 3), recipe)).toBe(17)
    expect(
      craftFailChance(withKnowledge(withSkill(adult(), 'alchemy', 5), 'alchemy', 3), recipe),
    ).toBe(0)
  })

  it('the rarest result is capped by the commonest material', () => {
    for (let i = 0; i < 20; i++) {
      let s = withSkill(adult(`cap-${i}`, 'kingsford'), 'smithing', 6)
      s = give(give(s, 'mithril-ore', 2), 'oak', 1)
      s = act(s, { type: 'craft', recipeId: 'forge-blade', inputs: ['mithril-ore', 'oak'] })
      expect(s.gear.map((g) => g.itemId)).toEqual(['iron-sword'])
      expect(itemCount(s, 'mithril-ore')).toBe(0)
    }
  })

  it('better materials can make better things, never past them', () => {
    const made = new Set<string>()
    for (let i = 0; i < 40; i++) {
      let s = withSkill(adult(`best-${i}`, 'kingsford'), 'smithing', 6)
      s = give(give(s, 'silver-ore', 2), 'ironwood', 1)
      s = act(s, { type: 'craft', recipeId: 'forge-blade', inputs: ['silver-ore', 'ironwood'] })
      const piece = s.gear[0]!
      made.add(piece.itemId)
      expect(rarityIndex(rarityOf(s, piece.itemId))).toBeLessThanOrEqual(rarityIndex('Uncommon'))
    }
    expect(made).toEqual(new Set(['iron-sword', 'steel-sword']))
  })

  it('crafting can fail and lose the materials', () => {
    let failed = 0
    for (let i = 0; i < 20; i++) {
      const s = act(give(adult(`fail-${i}`), 'silverleaf', 2), {
        type: 'craft',
        recipeId: 'healing-brew',
        inputs: ['silverleaf'],
      })
      expect(itemCount(s, 'silverleaf')).toBe(0)
      if (s.log.some((e) => e.text.startsWith('[CRAFT FAILED]'))) failed++
      else expect(itemCount(s, 'minor-draught')).toBe(1)
    }
    expect(failed).toBeGreaterThan(0)
    expect(failed).toBeLessThan(20)
  })
})

describe('gear and refining', () => {
  it('gear is kept piece by piece and equipped by slot', () => {
    const s = give(adult(), 'iron-sword', 2)
    expect(s.gear).toEqual([
      { uid: 'g0', itemId: 'iron-sword', refine: 0 },
      { uid: 'g1', itemId: 'iron-sword', refine: 0 },
    ])
    expect(itemCount(s, 'iron-sword')).toBe(2)
    const armed = act(
      give(s, 'chainmail'),
      { type: 'equip', gearUid: 'g1' },
      { type: 'equip', gearUid: 'g2' },
    )
    expect(armed.equipped).toEqual({ weapon: 'g1', armor: 'g2' })
    expect(gearBonus(armed)).toEqual({ attack: 3, defense: 5 })
    const bare = act(armed, { type: 'unequip', slot: 'weapon' })
    expect(gearBonus(bare)).toEqual({ attack: 0, defense: 5 })
  })

  it('a weapon adds damage in combat', () => {
    const base = act(withEnemyDummy(adult()), { type: 'debug/fight', enemyId: 'dummy' })
    const armed = act(
      withEnemyDummy(give(adult(), 'runeblade')),
      { type: 'equip', gearUid: 'g0' },
      { type: 'debug/fight', enemyId: 'dummy' },
    )
    const strike: Action = { type: 'combat/attack', skillId: null, target: 'e0' }
    const hit = (s: GameState) => 500 - act(s, strike).combat!.enemies[0]!.hp
    expect(hit(armed)).toBeGreaterThan(hit(base))
  })

  it('armour soaks damage', () => {
    let checked = 0
    for (let i = 0; i < 20 && checked < 3; i++) {
      const plain = withEnemyDummy(adult(`arm-${i}`))
      const armored = act(withEnemyDummy(give(adult(`arm-${i}`), 'wyvern-mail')), {
        type: 'equip',
        gearUid: 'g0',
      })
      const taken = (s: GameState) => {
        const f = act(s, { type: 'debug/fight', enemyId: 'dummy' })
        return f.character.pools.hp - act(f, { type: 'combat/observe' }).character.pools.hp
      }
      const a = taken(plain)
      if (a === 0) continue
      expect(taken(armored)).toBe(Math.max(1, a - 10))
      checked++
    }
    expect(checked).toBe(3)
  })

  it('refining odds fall with each level; knowledge and better ore help', () => {
    const s = give(give(give(adult('craft', 'kingsford'), 'iron-sword'), 'iron-ore'), 'mithril-ore')
    expect(refineChance(s, 'g0', 'iron-ore')).toBe(95)
    s.gear[0]!.refine = 5
    expect(refineChance(s, 'g0', 'iron-ore')).toBe(35)
    expect(refineChance(s, 'g0', 'mithril-ore')).toBe(45)
    expect(refineChance(withKnowledge(s, 'smithing', 5), 'g0', 'iron-ore')).toBe(50)
    expect(breakChance(adult())).toBe(50)
    expect(breakChance(withKnowledge(adult(), 'smithing', 10))).toBe(10)
  })

  it('refines in a settlement and uses up one ore', () => {
    const wood = give(give(adult('craft', 'whisperwood'), 'iron-sword'), 'iron-ore')
    const refine: Action = { type: 'refine', gearUid: 'g0', oreId: 'iron-ore' }
    expect(() => applyAction(wood, refine)).toThrow('forge')
    const town = give(give(adult('craft', 'kingsford'), 'iron-sword'), 'iron-ore')
    expect(() => applyAction(town, { ...refine, oreId: 'oak' })).toThrow()
    const after = act(town, refine)
    expect(itemCount(after, 'iron-ore')).toBe(0)
    expect(after.clock - town.clock).toBe(60)
  })

  it('below +3 a failure is harmless; from +3 it can weaken or break the piece', () => {
    const outcomes = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const s = give(give(adult(`ref-${i}`, 'kingsford'), 'iron-sword'), 'iron-ore')
      s.gear[0]!.refine = 6
      s.equipped.weapon = 'g0'
      const after = act(s, { type: 'refine', gearUid: 'g0', oreId: 'iron-ore' })
      const g = after.gear[0]
      if (!g) {
        outcomes.add('broken')
        expect(after.equipped.weapon).toBeNull()
      } else outcomes.add(g.refine === 7 ? 'up' : g.refine === 5 ? 'down' : 'other')
    }
    expect(outcomes).toEqual(new Set(['up', 'down', 'broken']))

    for (let i = 0; i < 30; i++) {
      const s = give(give(adult(`safe-${i}`, 'kingsford'), 'iron-sword'), 'iron-ore')
      s.gear[0]!.refine = 2
      s.knowledge.smithing = { level: 0, xp: 0 }
      const after = act(s, { type: 'refine', gearUid: 'g0', oreId: 'iron-ore' })
      expect(after.gear).toHaveLength(1)
      expect(after.gear[0]!.refine).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('saves and determinism', () => {
  it('round-trips and replays', () => {
    const start = { runId: 'r', seed: 'craft-replay', world: TEST_WORLD_UNFATED }
    const actions: Action[] = [
      { type: 'skip', seasons: 40 },
      { type: 'skip', seasons: 30 },
      { type: 'gather', kind: 'herb', hours: 8 },
      { type: 'study', fieldId: 'alchemy', hours: 8 },
      { type: 'debug/give', itemId: 'iron-sword', qty: 1 },
      { type: 'equip', gearUid: 'g0' },
      { type: 'travel', to: 'kingsford' },
    ]
    const live = replay(start, actions)
    expect(parseGameState(JSON.parse(JSON.stringify(live)))).toEqual(live)
    expect(replay(start, actions)).toEqual(live)
    expect(effectiveStat(live, 'Mind')).toBeGreaterThan(0)
  })
})

/** Adds a slow training dummy that hits for 20-30 (agility 10: acts after you). */
function withEnemyDummy(s: GameState): GameState {
  s.world.enemies.push({
    id: 'dummy',
    name: 'Dummy',
    description: '',
    tier: 1,
    hp: 500,
    attack: 20,
    defense: 0,
    agility: 10,
    tags: [],
    weak: [],
    resist: [],
    talkable: false,
    resolve: 0,
    dropChance: 0,
    drops: [],
  })
  return s
}
