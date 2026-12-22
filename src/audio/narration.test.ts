import { describe, expect, it } from 'vitest'
import type { LogEntry } from '../engine'
import { endingItem, isSystemText, joinItems, logItems, passageItem } from './narration'

const e = (seq: number, kind: LogEntry['kind'], text: string): LogEntry => ({
  seq,
  at: 0,
  kind,
  text,
})

/** A log as the game writes it: story lines mixed with System lines of every kind. */
const LOG: LogEntry[] = [
  e(1, 'birth', 'You are born in the Hollow Crown. Day 22 of Harvest, Year 1119, 00:45.'),
  e(2, 'talent', '[INNATE TALENT] Silver Tongue [Uncommon]. People lean in when you speak.'),
  e(3, 'scene', 'Rain drums on the roof of the mill.'),
  e(4, 'train', 'You train Body for 8 hours. Body +1.'),
  e(5, 'skill', 'Swordplay reaches level 3.'),
  e(6, 'title', '[TITLE] Earned: Coming of Age [Common]. You are no longer a child.'),
  e(7, 'combat', 'Critical! You hit Wolf A for 9.'),
  e(8, 'event', 'A stranger in grey asks about you, then leaves before dawn.'),
  e(9, 'destiny', '[DESTINY] A thread of your fate is revealed: The Healer’s Hands.'),
  e(10, 'loot', 'You find 3 Iron Ore [Common].'),
  e(11, 'system', '[debug] Body set to 20.'),
  e(12, 'daily', 'You explore Brackenhurst for 24 hours but find nothing of note.'),
  e(13, 'death', '[DEATH] You die, of old age, in your sleep.'),
  e(14, 'chapter', 'A new chapter of your life begins: Youth.'),
]

describe('narration reads story text only', () => {
  const items = logItems(LOG)

  it('never receives System windows, tags, numbers or menus', () => {
    for (const item of items) {
      expect(item.text).not.toMatch(/[[\]]/)
      expect(item.text).not.toMatch(/\d/)
      expect(isSystemText(item.text)).toBe(false)
    }
    // Line 12 is a daily summary with a number of hours: a System figure, so it is skipped.
    expect(items.map((i) => i.id)).toEqual(['log:1', 'log:3', 'log:8', 'log:13', 'log:14'])
  })

  it('reads a birth without its date', () => {
    expect(items[0]!.text).toBe('You are born in the Hollow Crown.')
  })

  it('tells a death as a sentence, without its System label', () => {
    expect(items.find((i) => i.id === 'log:13')!.text).toBe('You die, of old age, in your sleep.')
  })

  it('reads Story AI prose, but not a passage carrying System marks', () => {
    expect(passageItem('p1', 'Mist lies over the river.')).toMatchObject({
      id: 'passage:p1',
      text: 'Mist lies over the river.',
    })
    expect(passageItem('p2', '[STATUS] Body 5')).toBeNull()
    expect(passageItem('p3', '   ')).toBeNull()
  })

  it('reads an ending with its title, never a System title', () => {
    expect(endingItem('r', 'A Quiet Harvest', 'You lived by the river.')!.text).toBe(
      'A Quiet Harvest. You lived by the river.',
    )
    expect(endingItem('r', '[LIFE’S END]', 'You lived.')!.text).toBe('You lived.')
  })

  it('joins several lines into one passage with a short id', () => {
    const joined = joinItems(items)!
    expect(joined.id).toBe('log:1..log:14')
    expect(joined.text.startsWith('You are born')).toBe(true)
    expect(joinItems([])).toBeNull()
  })
})
