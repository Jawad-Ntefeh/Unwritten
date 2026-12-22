import type { OriginDef } from '../../../engine'

/**
 * Low-fantasy origins: who the reborn soul is born to. Each is small: a
 * nudge to growth or a stat, sometimes a keepsake. Common lives are common.
 */
export const FANTASY_ORIGINS: OriginDef[] = [
  {
    id: 'farmers-child',
    name: "A farmer's child",
    description: 'Born to a family that works the land from dawn to dusk.',
    weight: 30,
    modifiers: { statGrowth: { Body: 1.15 } },
    startingItems: [],
  },
  {
    id: 'smiths-child',
    name: "A smith's child",
    description: 'Born beside a forge, to the ring of hammer on iron.',
    weight: 15,
    modifiers: { skillGrowth: { craft: 1.2 } },
    startingItems: [],
  },
  {
    id: 'hunters-child',
    name: "A hunter's child",
    description: 'Born to a family that lives by bow, snare and patience.',
    weight: 15,
    modifiers: { skillGrowth: { survival: 1.2 } },
    startingItems: [],
  },
  {
    id: 'herbwifes-ward',
    name: "A herbwife's ward",
    description: 'Left at the door of the village healer, and raised among drying roots.',
    weight: 12,
    modifiers: { skillGrowth: { gathering: 1.2 } },
    startingItems: [{ itemId: 'minor-draught', qty: 1 }],
  },
  {
    id: 'merchants-child',
    name: "A merchant's child",
    description: 'Born on the road, between one market and the next.',
    weight: 10,
    modifiers: { stats: { Presence: 1 } },
    startingItems: [{ itemId: 'stamina-tonic', qty: 1 }],
  },
  {
    id: 'scribes-child',
    name: "A scribe's child",
    description: 'Born among ink, ledgers and borrowed books.',
    weight: 8,
    modifiers: { stats: { Mind: 1 } },
    startingItems: [{ itemId: 'clarity-tea', qty: 1 }],
  },
  {
    id: 'foundling',
    name: 'A foundling',
    description: 'Found in a basket by the road. No one knows whose you are.',
    weight: 6,
    modifiers: { stats: { Luck: 1 } },
    startingItems: [],
  },
  {
    id: 'minor-noble',
    name: 'A minor noble',
    description: 'Born to a fading house with a proud name and an empty purse.',
    weight: 4,
    modifiers: { stats: { Presence: 1 }, skillGrowth: { social: 1.1 } },
    startingItems: [{ itemId: 'mending-salve', qty: 1 }],
  },
]
