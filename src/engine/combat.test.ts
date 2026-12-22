import { describe, expect, it } from 'vitest'
import { TEST_WORLD, TEST_WORLD_UNFATED } from '../content/testWorld'
import type { Action } from './actions'
import { itemCount } from './body'
import { derivedStats, effectiveStat } from './character'
import { canTalkDown, comboName, fleeChance, talkDownChance } from './combat'
import { applyAction, createRun, InvalidActionError, replay } from './engine'
import { parseGameState, type EnemyDef, type GameState } from './state'

function act(state: GameState, ...actions: Action[]): GameState {
  for (const a of actions) state = applyAction(state, a).state
  return state
}

const primeCache = new Map<string, GameState>()
/** A grown adult (Prime) with flat stats of 10, no skills and full pools. */
function adult(seed = 'combat'): GameState {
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
  expect(s.life.chapter).toBe('Prime')
  for (const p of Object.values(s.character.stats)) {
    p.base = 10
    p.trained = 0
  }
  s.character.skills = []
  s.character.titles = []
  s.character.injuries = []
  s.inventory = []
  const max = derivedStats(s)
  s.character.pools = { hp: max.maxHp, stamina: max.maxStamina, focus: max.maxFocus }
  return s
}

function withSkill(s: GameState, defId: string, level = 1): GameState {
  s.character.skills.push({ defId, level, xp: 0, acquiredAt: s.clock })
  return s
}

/** Adds a test enemy to the world. */
function withEnemy(s: GameState, patch: Partial<EnemyDef> & { id: string }): GameState {
  s.world.enemies.push({
    name: 'Dummy',
    description: 'A training dummy.',
    tier: 1,
    hp: 500,
    attack: 10,
    defense: 0,
    agility: 0,
    tags: [],
    weak: [],
    resist: [],
    talkable: false,
    resolve: 0,
    dropChance: 0,
    drops: [],
    ...patch,
  })
  return s
}

const fight = (s: GameState, enemyId: string) => act(s, { type: 'debug/fight', enemyId })
const damageTo = (s: GameState, uid = 'e0') => {
  const e = s.combat!.enemies.find((x) => x.uid === uid)!
  return e.maxHp - e.hp
}

describe('starting a fight', () => {
  it('slow enemies wait for your first turn; fast ones strike first', () => {
    const rat = fight(adult(), 'giant-rat') // agility 8 < 10
    expect(rat.combat!.enemies).toHaveLength(1)
    expect(rat.character.pools.hp).toBe(derivedStats(rat).maxHp)
    expect(rat.log.filter((e) => e.kind === 'combat')).toHaveLength(1)

    const wolf = fight(adult(), 'wolf') // agility 12 > 10
    const lines = wolf.log.filter((e) => e.kind === 'combat').map((e) => e.text)
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/^(Wolf (hits|uses)|You dodge Wolf)/)
  })

  it('locks other actions until the fight ends', () => {
    const s = fight(adult(), 'giant-rat')
    expect(() => applyAction(s, { type: 'daily', hours: 1 })).toThrow('You are in a fight.')
    expect(() => applyAction(s, { type: 'travel', to: 'kingsford' })).toThrow(InvalidActionError)
    expect(() => applyAction(adult(), { type: 'combat/defend' })).toThrow('not in a fight')
  })

  it('survives a save round-trip mid-fight', () => {
    const s = fight(adult(), 'wolf')
    expect(parseGameState(JSON.parse(JSON.stringify(s)))).toEqual(s)
  })
})

describe('attacking', () => {
  it('Strike deals Body + 4 damage with variance', () => {
    const s = withEnemy(adult(), { id: 'dummy' })
    const raw = 4 + effectiveStat(s, 'Body')
    const after = act(fight(s, 'dummy'), { type: 'combat/attack', skillId: null, target: 'e0' })
    const dmg = damageTo(after)
    expect(dmg).toBeGreaterThanOrEqual(Math.floor((raw * 85) / 100))
    expect(dmg).toBeLessThanOrEqual(Math.floor((Math.floor((raw * 115) / 100) * 150) / 100))
    expect(after.combat!.round).toBe(2)
  })

  it('weaknesses add 50% and resistances take 50%', () => {
    const hit = (patch: Partial<EnemyDef>) => {
      const s = withEnemy(adult(), { id: 'dummy', ...patch })
      return damageTo(
        act(fight(s, 'dummy'), { type: 'combat/attack', skillId: null, target: 'e0' }),
      )
    }
    const normal = hit({})
    const weak = hit({ weak: ['blunt'] })
    const resist = hit({ resist: ['blunt'] })
    expect(weak).toBeGreaterThan(normal)
    expect(resist).toBeLessThan(normal)
    expect(Math.abs(weak - Math.floor((normal * 3) / 2))).toBeLessThanOrEqual(2)
  })

  it('skills spend Stamina or Focus, scale with level and gain XP', () => {
    const s = withSkill(withEnemy(adult(), { id: 'dummy' }), 'ember-palm', 1)
    const start = fight(s, 'dummy')
    const after = act(start, { type: 'combat/attack', skillId: 'ember-palm', target: 'e0' })
    expect(after.character.pools.focus).toBe(start.character.pools.focus - 4)
    expect(after.character.skills[0]!.xp).toBe(20)

    const strong = withSkill(withEnemy(adult(), { id: 'dummy' }), 'ember-palm', 5)
    const strongHit = act(fight(strong, 'dummy'), {
      type: 'combat/attack',
      skillId: 'ember-palm',
      target: 'e0',
    })
    expect(damageTo(strongHit)).toBeGreaterThan(damageTo(after))
  })

  it('refuses skills you cannot afford or do not have', () => {
    const s = withSkill(withEnemy(adult(), { id: 'dummy' }), 'ember-palm')
    s.character.pools.focus = 3
    const f = fight(s, 'dummy')
    const palm: Action = { type: 'combat/attack', skillId: 'ember-palm', target: 'e0' }
    expect(() => applyAction(f, palm)).toThrow('Not enough Focus')
    expect(() =>
      applyAction(f, { type: 'combat/attack', skillId: 'swordplay', target: 'e0' }),
    ).toThrow('cannot fight with that')
    expect(() => applyAction(f, { type: 'combat/attack', skillId: null, target: 'e9' })).toThrow(
      'not standing',
    )
  })

  it('consecutive tags form combos', () => {
    const s = adult()
    expect(comboName(s, ['guard'], ['blunt'])).toBe('Counterblow')
    expect(comboName(s, ['swift'], ['blade'])).toBe('Flurry')
    expect(comboName(s, ['blunt'], ['blunt'])).toBeNull()
    const after = act(
      fight(withEnemy(s, { id: 'dummy', attack: 0 }), 'dummy'),
      { type: 'combat/defend' },
      { type: 'combat/attack', skillId: null, target: 'e0' },
    )
    expect(after.log.some((e) => e.text.startsWith('[COMBO: Counterblow]'))).toBe(true)
  })
})

describe('defending, fleeing, talking, observing', () => {
  it('defending halves the damage you take', () => {
    let checked = 0
    for (let i = 0; i < 30 && checked < 3; i++) {
      const s = fight(
        withEnemy(adult(`def-${i}`), { id: 'dummy', attack: 20, agility: 10 }),
        'dummy',
      )
      const hp = s.character.pools.hp
      // Observe ends the turn without using the combat stream, like Defend.
      const open = hp - act(s, { type: 'combat/observe' }).character.pools.hp
      const guarded = hp - act(s, { type: 'combat/defend' }).character.pools.hp
      if (open === 0) continue // dodged
      expect(guarded).toBe(Math.max(1, Math.floor(open / 2)))
      checked++
    }
    expect(checked).toBe(3)
  })

  it('fleeing depends on Agility and can fail', () => {
    const s = fight(adult(), 'wolf')
    expect(fleeChance(s)).toBe(40 + (effectiveStat(s, 'Agility') - 12) * 4)
    const outcomes = new Set<boolean>()
    for (let i = 0; i < 40; i++) {
      const f = fight(
        withEnemy(adult(`flee-${i}`), { id: 'dummy', attack: 1, agility: 10 }),
        'dummy',
      )
      outcomes.add(act(f, { type: 'combat/flee' }).combat === null)
    }
    expect(outcomes).toEqual(new Set([true, false]))
  })

  it('only thinking foes (or beasts, with Beast Speech) can be talked down', () => {
    const wolf = fight(adult(), 'wolf')
    expect(canTalkDown(wolf)).toBe(false)
    expect(() => applyAction(wolf, { type: 'combat/talk' })).toThrow('will not listen')
    expect(canTalkDown(fight(withSkill(adult(), 'beast-tongue'), 'wolf'))).toBe(true)

    const bandit = fight(adult(), 'bandit')
    expect(canTalkDown(bandit)).toBe(true)
    expect(talkDownChance(bandit)).toBe(30 + (effectiveStat(bandit, 'Presence') - 8) * 5)
    const ended = new Set<boolean>()
    for (let i = 0; i < 40; i++) {
      const f = fight(adult(`talk-${i}`), 'bandit')
      ended.add(act(f, { type: 'combat/talk' }).combat === null)
    }
    expect(ended).toEqual(new Set([true, false]))
  })

  it('observing reveals weaknesses; a keen eye makes it free', () => {
    const plain = act(fight(adult(), 'giant-rat'), { type: 'combat/observe' })
    expect(plain.log.some((e) => e.text.includes('weak to fire'))).toBe(true)
    expect(plain.combat!.round).toBe(2)

    const keen = act(fight(withSkill(adult(), 'eagle-eye'), 'giant-rat'), {
      type: 'combat/observe',
    })
    expect(keen.combat!.observed).toBe(true)
    expect(keen.combat!.round).toBe(1)
  })
})

describe('winning and loot', () => {
  it('ends the fight, rolls loot on the loot table and tracks pity', () => {
    let drops = 0
    for (let i = 0; i < 30; i++) {
      const s = fight(adult(`loot-${i}`), 'giant-rat')
      s.combat!.enemies[0]!.hp = 1
      const won = act(s, { type: 'combat/attack', skillId: null, target: 'e0' })
      expect(won.combat).toBeNull()
      expect(won.log.some((e) => e.text === '[VICTORY] The fight is over.')).toBe(true)
      const loot = won.log.filter((e) => e.kind === 'loot')
      if (loot.length > 0) {
        drops++
        expect(won.inventory.length).toBeGreaterThan(0)
        expect(won.pity.loot).toBeDefined()
      }
    }
    // Rats drop something half the time.
    expect(drops).toBeGreaterThan(5)
    expect(drops).toBeLessThan(25)
  })
})

describe('items', () => {
  it('heals with a draught, in or out of a fight', () => {
    const s = act(adult(), { type: 'debug/give', itemId: 'minor-draught', qty: 2 })
    s.character.pools.hp = 10
    const healed = act(s, { type: 'useItem', itemId: 'minor-draught' })
    expect(healed.character.pools.hp).toBe(35)
    expect(itemCount(healed, 'minor-draught')).toBe(1)

    const inFight = fight(healed, 'giant-rat')
    const used = act(inFight, { type: 'combat/item', itemId: 'minor-draught' })
    expect(itemCount(used, 'minor-draught')).toBe(0)
    expect(() => applyAction(used, { type: 'combat/item', itemId: 'minor-draught' })).toThrow(
      'You have no',
    )
  })

  it('refuses materials and revive-only items', () => {
    const s = act(
      adult(),
      { type: 'debug/give', itemId: 'wolf-pelt', qty: 1 },
      { type: 'debug/give', itemId: 'phoenix-feather', qty: 1 },
    )
    expect(() => applyAction(s, { type: 'useItem', itemId: 'wolf-pelt' })).toThrow('cannot be used')
    expect(() => applyAction(s, { type: 'useItem', itemId: 'phoenix-feather' })).toThrow(
      'about to die',
    )
  })

  it('starts each life with the starting items', () => {
    const s = createRun({ runId: 'r', seed: 'items', world: TEST_WORLD_UNFATED })
    expect(itemCount(s, 'minor-draught')).toBe(2)
  })
})

describe('death and survival', () => {
  /** A fight with a killer that always acts first and always kills. */
  function doomed(seed: string, setup: (s: GameState) => GameState = (s) => s): GameState {
    const s = setup(
      withEnemy(adult(seed), { id: 'reaper', name: 'Reaper', attack: 500, agility: 99 }),
    )
    return fight(s, 'reaper')
  }

  it('dies at 0 HP and the life ends', () => {
    // Dodge chance against agility 99 is 0, so the first blow lands.
    const s = doomed('death')
    expect(s.life.alive).toBe(false)
    expect(s.life.deathTime).toBe(s.clock)
    expect(s.life.causeOfDeath).toBe('killed by Reaper near Ashmere')
    expect(s.combat).toBeNull()
    expect(s.log.at(-1)!.kind).toBe('death')
    expect(() => applyAction(s, { type: 'daily', hours: 1 })).toThrow('This life has ended.')
  })

  it('a last-stand skill saves you once', () => {
    const s = doomed('stand', (x) => withSkill(x, 'iron-will'))
    expect(s.life.alive).toBe(true)
    expect(s.character.pools.hp).toBe(1)
    expect(s.combat!.lastStandUsed).toBe(true)
    const next = act(s, { type: 'combat/defend' })
    expect(next.life.alive).toBe(false)
  })

  it('a revive item burns away to save you', () => {
    const s = doomed('revive', (x) =>
      act(x, { type: 'debug/give', itemId: 'phoenix-feather', qty: 1 }),
    )
    expect(s.life.alive).toBe(true)
    expect(itemCount(s, 'phoenix-feather')).toBe(0)
    expect(s.character.pools.hp).toBe(Math.floor(derivedStats(s).maxHp / 2))
  })
})

describe('injuries and recovery', () => {
  it('injuries lower stats until they heal; permanent ones stay', () => {
    const s = adult()
    const body = effectiveStat(s, 'Body')
    s.character.injuries = [
      { id: 'cracked-ribs', at: s.clock, healsAt: s.clock + 2 * 24 * 60 },
      { id: 'deep-scar', at: s.clock, healsAt: null },
    ]
    expect(effectiveStat(s, 'Body')).toBe(body - 2)
    const later = act(s, { type: 'daily', hours: 72 })
    expect(later.character.injuries.map((i) => i.id)).toEqual(['deep-scar'])
    expect(effectiveStat(later, 'Body')).toBe(body)
    expect(later.log.some((e) => e.text === 'Your cracked ribs has healed.')).toBe(true)
  })

  it('a mending salve cures injuries that can heal', () => {
    const s = act(adult(), { type: 'debug/give', itemId: 'mending-salve', qty: 1 })
    s.character.injuries = [
      { id: 'broken-arm', at: s.clock, healsAt: s.clock + 99_999 },
      { id: 'lost-eye', at: s.clock, healsAt: null },
    ]
    const cured = act(s, { type: 'useItem', itemId: 'mending-salve' })
    expect(cured.character.injuries.map((i) => i.id)).toEqual(['lost-eye'])
  })

  it('heavy hits can leave lasting injuries', () => {
    let injured = 0
    for (let i = 0; i < 60; i++) {
      const s = withEnemy(adult(`inj-${i}`), { id: 'brute', attack: 8, agility: 99 })
      s.character.pools.hp = 20
      const f = fight(s, 'brute')
      if (f.character.injuries.length > 0) {
        injured++
        expect(f.log.some((e) => e.kind === 'injury')).toBe(true)
      }
    }
    expect(injured).toBeGreaterThan(3)
  })

  it('pools recover with time: HP in a day, Stamina and Focus in 8 hours', () => {
    const s = act(adult(), { type: 'debug/setHp', hp: 1 })
    s.character.pools.stamina = 0
    s.character.pools.focus = 0
    const max = derivedStats(s)
    const eight = act(s, { type: 'daily', hours: 8 })
    expect(eight.character.pools.stamina).toBe(max.maxStamina)
    expect(eight.character.pools.focus).toBe(max.maxFocus)
    expect(eight.character.pools.hp).toBeLessThan(max.maxHp)
    expect(act(eight, { type: 'daily', hours: 16 }).character.pools.hp).toBe(max.maxHp)
  })
})

describe('encounters', () => {
  it('children are never ambushed', () => {
    let s = createRun({ runId: 'r', seed: 'child', world: TEST_WORLD_UNFATED })
    s = act(s, { type: 'skip', seasons: 20 }, { type: 'travel', to: 'whisperwood' })
    for (let i = 0; i < 5; i++) s = act(s, { type: 'explore', hours: 24 })
    expect(s.life.chapter).toBe('Childhood')
    expect(s.combat).toBeNull()
  })

  it('exploring a dangerous place finds fights, deterministically', () => {
    let fights = 0
    for (let i = 0; i < 15; i++) {
      const s = adult(`explore-${i}`)
      s.location.current = 'greyhollow'
      const a: Action = { type: 'explore', hours: 24 }
      const r1 = applyAction(s, a).state
      const r2 = applyAction(s, a).state
      expect(r1).toEqual(r2)
      if (r1.combat) {
        fights++
        expect(r1.combat.origin).toBe('explore')
        const ids = TEST_WORLD.regions.find((r) => r.id === 'hills')!.enemies
        expect(ids).toContain(r1.combat.enemies[0]!.defId)
      }
    }
    expect(fights).toBeGreaterThan(0)
  })

  it('a whole fight replays to the same state', () => {
    const start = createRun({ runId: 'r', seed: 'replay-fight', world: TEST_WORLD_UNFATED })
    const actions: Action[] = [
      { type: 'skip', seasons: 40 },
      { type: 'skip', seasons: 30 },
      { type: 'debug/fight', enemyId: 'giant-rat' },
      { type: 'combat/observe' },
      { type: 'combat/defend' },
      { type: 'combat/attack', skillId: null, target: 'e0' },
    ]
    const live = act(start, ...actions)
    expect(replay(start, actions)).toEqual(live)
  })
})
