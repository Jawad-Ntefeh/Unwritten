import type { TitleDef } from '../engine'

const ALL_SKILLS_5PCT = {
  combat: 1.05,
  arcane: 1.05,
  craft: 1.05,
  gathering: 1.05,
  social: 1.05,
  knowledge: 1.05,
  survival: 1.05,
}

/** Genre-neutral titles. Each gives a small passive. */
export const TITLES: TitleDef[] = [
  {
    id: 'coming-of-age',
    name: 'Coming of Age',
    rarity: 'Common',
    description: 'You are no longer a child.',
    condition: { kind: 'chapter', chapter: 'Youth' },
    modifiers: { stats: { Presence: 1 } },
  },
  {
    id: 'apprentice',
    name: 'Apprentice',
    rarity: 'Common',
    description: 'Reach level 5 in any skill.',
    condition: { kind: 'skillLevel', level: 5 },
    modifiers: { stats: { Mind: 1 } },
  },
  {
    id: 'journeyman',
    name: 'Journeyman',
    rarity: 'Uncommon',
    description: 'Reach level 10 in any skill.',
    condition: { kind: 'skillLevel', level: 10 },
    modifiers: { skillGrowth: ALL_SKILLS_5PCT },
  },
  {
    id: 'iron-discipline',
    name: 'Iron Discipline',
    rarity: 'Uncommon',
    description: 'Train Body by 10 points.',
    condition: { kind: 'statTrained', stat: 'Body', points: 10 },
    modifiers: { stats: { Body: 1 } },
  },
  {
    id: 'touched-by-fortune',
    name: 'Touched by Fortune',
    rarity: 'Uncommon',
    description: 'Hold a Rare skill or better.',
    condition: { kind: 'skillRarity', rarity: 'Rare' },
    modifiers: { stats: { Luck: 1 } },
  },
  {
    id: 'blade-adept',
    name: 'Blade Adept',
    rarity: 'Rare',
    description: 'Reach level 7 in a combat skill.',
    condition: { kind: 'skillLevel', level: 7, category: 'combat' },
    modifiers: { stats: { Agility: 1 } },
  },
  {
    id: 'jack-of-all-trades',
    name: 'Jack of All Trades',
    rarity: 'Rare',
    description: 'Know six skills.',
    condition: { kind: 'skillCount', count: 6 },
    modifiers: { stats: { Luck: 1 }, skillGrowth: ALL_SKILLS_5PCT },
  },
  {
    id: 'elder',
    name: 'Elder',
    rarity: 'Uncommon',
    description: 'Live into your Decline.',
    condition: { kind: 'chapter', chapter: 'Decline' },
    modifiers: { stats: { Mind: 1, Spirit: 1 } },
  },
]
