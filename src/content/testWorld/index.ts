import type { WorldRules } from '../../engine'
import { TALENTS } from '../talents'
import { TITLES } from '../titles'
import { TEST_SKILLS } from './skills'

/**
 * Handmade world used by tests and the debug panel until world generation
 * exists. Text here is templated fallback text (no AI needed).
 */
export const TEST_WORLD: WorldRules = {
  id: 'test-world',
  name: 'the Vale of Ashmere',
  genre: 'low fantasy',
  calendar: {
    daysPerSeason: 30,
    seasonNames: ['Thaw', 'High Sun', 'Harvest', 'Deep Frost'],
    yearLabel: 'Year',
  },
  startYear: 1012,
  lifespanYears: 80,
  worldStats: [
    {
      id: 'aether',
      name: 'Aether',
      description: 'How much of the world’s power your body can hold.',
      start: [0, 5],
    },
  ],
  talents: TALENTS,
  skills: TEST_SKILLS,
  titles: TITLES,
  skipEvents: [
    {
      id: 'fever',
      weight: 3,
      text: 'A winter fever passes through the village. You recover.',
      chapters: ['Childhood'],
    },
    {
      id: 'first-word',
      weight: 2,
      text: 'You speak a word nobody taught you. Your mother frowns.',
      chapters: ['Childhood'],
    },
    {
      id: 'river',
      weight: 3,
      text: 'You learn every bend of the river behind the mill.',
      chapters: ['Childhood', 'Youth'],
    },
    {
      id: 'apprentice',
      weight: 2,
      text: 'An old smith lets you watch the forge.',
      chapters: ['Youth'],
    },
    {
      id: 'quarrel',
      weight: 3,
      text: 'A quarrel with a neighbour is settled, though not forgotten.',
    },
    { id: 'harvest', weight: 4, text: 'A good harvest. The granaries are full.' },
    { id: 'drought', weight: 2, text: 'A dry season. Prices rise at the market.' },
    {
      id: 'stranger',
      weight: 2,
      text: 'A stranger in grey asks about you, then leaves before dawn.',
    },
    {
      id: 'wedding',
      weight: 2,
      text: 'There is a wedding in the square. You dance until late.',
      chapters: ['Youth', 'Prime'],
    },
    {
      id: 'ache',
      weight: 3,
      text: 'Your knees ache before the rain now.',
      chapters: ['Decline', 'Twilight'],
    },
    {
      id: 'memory',
      weight: 2,
      text: 'You find yourself telling old stories to anyone who will listen.',
      chapters: ['Twilight'],
    },
  ],
}
