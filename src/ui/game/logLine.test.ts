import { describe, expect, it } from 'vitest'
import { logParts } from './logLine'

describe('log line parts', () => {
  it('keep Common a plain line: the name stays, the tag goes', () => {
    expect(logParts('You gather 2 x Silverleaf [Common].')).toEqual([
      { kind: 'text', text: 'You gather 2 x ' },
      { kind: 'name', text: 'Silverleaf', rarity: 'Common' },
      { kind: 'text', text: '.' },
    ])
  })

  it('give Uncommon and up a tier tag, with the name in its colour', () => {
    expect(logParts('[LOOT] Wyrm Heart [Legendary] from Wyvern.')).toEqual([
      { kind: 'header', text: '[LOOT]' },
      { kind: 'name', text: 'Wyrm Heart', rarity: 'Legendary' },
      { kind: 'text', text: ' ' },
      { kind: 'tier', rarity: 'Legendary' },
      { kind: 'text', text: ' from Wyvern.' },
    ])
  })

  it('handle several tags and names with "of"', () => {
    const parts = logParts('Earned: Keeper of Bells [Rare] and Rat Tail [Uncommon].')
    expect(parts.filter((p) => p.kind === 'name').map((p) => p.text)).toEqual([
      'Keeper of Bells',
      'Rat Tail',
    ])
    expect(parts.filter((p) => p.kind === 'tier')).toHaveLength(2)
  })

  it('leave lines without tags untouched', () => {
    expect(logParts('A season passes.')).toEqual([{ kind: 'text', text: 'A season passes.' }])
    const joined = (s: string) =>
      logParts(s)
        .map((p) => ('text' in p ? p.text : `[${p.rarity}]`))
        .join('')
    expect(joined('[COMBAT] Bog Wight attacks!')).toBe('[COMBAT]Bog Wight attacks!')
  })
})
