import { describe, expect, it } from 'vitest'
import { RARITIES, type LogEntry } from '../engine'
import {
  eventsFromEntries,
  FATE_SOUND_STAGES,
  SOUND_IDS,
  soundFor,
  type AudioEvent,
} from './events'
import { RECIPE_IDS } from './synth'

const entry = (seq: number, kind: LogEntry['kind'], text: string): LogEntry => ({
  seq,
  at: 0,
  kind,
  text,
})

describe('audio event mapping', () => {
  it('gives every rarity tier its stinger, and Common none', () => {
    for (const rarity of RARITIES) {
      const id = soundFor({ type: 'rarity', rarity })
      if (rarity === 'Common') expect(id).toBeNull()
      else expect(id).toBe(`rarity:${rarity}`)
    }
  })

  it('gives every fate pressure stage a sound', () => {
    expect(FATE_SOUND_STAGES).toEqual(['Omens', 'Correction', 'Fracture', 'Severance'])
    for (const stage of FATE_SOUND_STAGES) {
      expect(soundFor({ type: 'fate', stage })).toBe(`fate:${stage}`)
    }
  })

  it('maps the System moments of the bible', () => {
    const plain: AudioEvent['type'][] = [
      'hover',
      'select',
      'notice',
      'gain',
      'damage',
      'crit',
      'death',
    ]
    for (const type of plain) expect(soundFor({ type } as AudioEvent)).toBe(type)
  })

  it('has a synthesized recipe for every sound', () => {
    expect([...RECIPE_IDS].sort()).toEqual([...SOUND_IDS].sort())
  })
})

describe('sounds from the life log', () => {
  const none = new Set<number>()

  it('hears damage, critical hits and gains, once each per action', () => {
    const events = eventsFromEntries(
      [
        entry(1, 'combat', 'Wolf A hits you for 4.'),
        entry(2, 'combat', 'Wolf B hits you for 3.'),
        entry(3, 'combat', 'Critical! You hit Wolf A for 9.'),
        entry(4, 'train', 'You train Body for 8 hours. Body +1.'),
        entry(5, 'skill', 'Swordplay reaches level 3.'),
      ],
      none,
      0,
    )
    expect(events.map((e) => e.type)).toEqual(['damage', 'crit', 'gain'])
  })

  it('plays a stinger for a find that is only in the log, not for one shown on screen', () => {
    const lines = [entry(7, 'skill', 'You learn Eagle Eye [Uncommon].')]
    expect(eventsFromEntries(lines, none, 0)).toEqual([{ type: 'rarity', rarity: 'Uncommon' }])
    expect(eventsFromEntries(lines, new Set([7]), 0)).toEqual([])
  })

  it('stays quiet for a Common find but still hears the gain', () => {
    const lines = [entry(8, 'skill', 'You learn Whittling [Common].')]
    expect(eventsFromEntries(lines, none, 0)).toEqual([{ type: 'gain' }])
  })

  it('pulses under fate messages from Correction on', () => {
    const lines = [entry(9, 'fated', 'Fate stirs: a stranger watches you.')]
    expect(eventsFromEntries(lines, none, 1)).toEqual([])
    expect(eventsFromEntries(lines, none, 2)).toContainEqual({ type: 'fate', stage: 'Correction' })
  })

  it('lets death cut everything else', () => {
    const events = eventsFromEntries(
      [
        entry(1, 'combat', 'Wolf A hits you for 40.'),
        entry(2, 'death', '[DEATH] You die, of wounds.'),
      ],
      none,
      0,
    )
    expect(events).toEqual([{ type: 'death' }])
  })

  it('ignores debug lines', () => {
    expect(eventsFromEntries([entry(1, 'system', '[debug] Body +5.')], none, 0)).toEqual([])
  })
})
