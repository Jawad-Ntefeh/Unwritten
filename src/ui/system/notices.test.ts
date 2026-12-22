import { describe, expect, it } from 'vitest'
import type { LogEntry } from '../../engine'
import { MAX_NOTICES, systemNotices } from './notices'

let seq = 0
const e = (kind: LogEntry['kind'], text: string): LogEntry => ({ seq: seq++, at: 0, kind, text })

describe('system notices', () => {
  it('turn bracketed log lines into pop-ups with their rarity', () => {
    const [n] = systemNotices([e('title', '[TITLE] Earned: Elder [Rare]. Wisdom.')])
    expect(n).toMatchObject({
      header: 'TITLE',
      body: 'Earned: Elder [Rare]. Wisdom.',
      rarity: 'Rare',
    })
    expect(n!.major).toBe(false)
  })

  it('mark big moments and high rarity as major', () => {
    const notices = systemNotices([
      e('death', '[DEATH] You die, of old age.'),
      e('loot', '[LOOT] Wyrm Heart [Legendary] from Wyvern.'),
      e('loot', '[LOOT] Rat Tail [Common] from Rat.'),
    ])
    expect(notices.map((n) => n.major)).toEqual([true, true, false])
  })

  it('skip everyday lines, debug lines and the origin', () => {
    expect(
      systemNotices([
        e('skip', 'A season passes.'),
        e('skill', 'You practise Swordplay for 8 hours.'),
        e('gather', 'You gather 2 x Silverleaf [Common].'),
        e('system', '[debug] Defiance +47'),
        e('birth', '[ORIGIN] A foundling.'),
      ]),
    ).toEqual([])
  })

  it('announce new skills, level-ups, chapters and rare finds', () => {
    const headers = systemNotices([
      e('skill', 'You learn Swordplay [Common].'),
      e('skill', 'Swordplay reaches level 5.'),
      e('chapter', 'A new chapter of your life begins: Youth.'),
      e('gather', "You gather Dragon's Tongue [Rare]."),
    ]).map((n) => n.header)
    expect(headers).toEqual(['SKILL ACQUIRED', 'LEVEL UP', 'NEW CHAPTER', 'RARE FIND'])
  })

  it('keep major notices when an action brings too many', () => {
    const many = [
      e('death', '[DEATH] You die.'),
      ...Array.from({ length: 8 }, (_, i) => e('skill', `Skill ${i} reaches level 2.`)),
    ]
    const notices = systemNotices(many)
    expect(notices).toHaveLength(MAX_NOTICES)
    expect(notices[0]!.header).toBe('DEATH')
    expect(notices.at(-1)!.body).toBe('Skill 7 reaches level 2.')
  })
})
