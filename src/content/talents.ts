import type { TalentDef } from '../engine'

/**
 * Genre-neutral Innate Talents, rolled at birth on the rarity table.
 * Every rarity from Common to Mythic needs at least one entry.
 */
export const TALENTS: TalentDef[] = [
  // Common
  {
    id: 'sturdy-frame',
    name: 'Sturdy Frame',
    rarity: 'Common',
    description: 'You were a heavy, healthy baby.',
    modifiers: { stats: { Body: 1 } },
  },
  {
    id: 'steady-breath',
    name: 'Steady Breath',
    rarity: 'Common',
    description: 'You rarely cry, and calm quickly.',
    modifiers: { stats: { Spirit: 1 } },
  },
  {
    id: 'bookish',
    name: 'Bookish',
    rarity: 'Common',
    description: 'Words come to you a little sooner.',
    modifiers: { skillGrowth: { knowledge: 1.15 } },
  },
  {
    id: 'quick-hands',
    name: 'Quick Hands',
    rarity: 'Common',
    description: 'Your fingers are never still.',
    modifiers: { statGrowth: { Agility: 1.1 }, skillGrowth: { craft: 1.05 } },
  },
  // Uncommon
  {
    id: 'iron-stomach',
    name: 'Iron Stomach',
    rarity: 'Uncommon',
    description: 'Bad water and spoiled bread barely touch you.',
    modifiers: { stats: { Body: 2 }, skillGrowth: { survival: 1.1 } },
  },
  {
    id: 'silver-tongue',
    name: 'Silver Tongue',
    rarity: 'Uncommon',
    description: 'People lean in when you speak.',
    modifiers: { stats: { Presence: 2 }, skillGrowth: { social: 1.2 } },
  },
  {
    id: 'quick-study',
    name: 'Quick Study',
    rarity: 'Uncommon',
    description: 'You learn from watching once.',
    modifiers: { stats: { Mind: 1 }, skillGrowth: { knowledge: 1.25 } },
  },
  // Rare
  {
    id: 'prodigys-spark',
    name: "Prodigy's Spark",
    rarity: 'Rare',
    description: 'Your mind runs ahead of your age.',
    modifiers: { statGrowth: { Mind: 1.3 }, skillGrowth: { arcane: 1.2 } },
  },
  {
    id: 'lucky-star',
    name: 'Born Under a Lucky Star',
    rarity: 'Rare',
    description: 'A comet crossed the sky the night you were born.',
    modifiers: { stats: { Luck: 3 } },
  },
  {
    id: 'ironblood',
    name: 'Ironblood',
    rarity: 'Rare',
    description: 'Your wounds close faster than they should.',
    modifiers: { stats: { Body: 2 }, statGrowth: { Body: 1.3 } },
  },
  // Epic
  {
    id: 'heaven-meridians',
    name: 'Heaven-Forged Meridians',
    rarity: 'Epic',
    description: 'The world’s power flows through you without resistance.',
    modifiers: {
      skillGrowth: { arcane: 1.5 },
      worldStats: { aether: 3 },
      potential: { Spirit: 2 },
    },
  },
  {
    id: 'hundred-hands',
    name: 'Hundred Hands',
    rarity: 'Epic',
    description: 'Any tool in your hands feels like an old friend.',
    modifiers: {
      stats: { Agility: 2 },
      skillGrowth: { craft: 1.5, gathering: 1.2 },
      potential: { Agility: 2 },
    },
  },
  // Legendary
  {
    id: 'sages-rebirth',
    name: "Sage's Rebirth",
    rarity: 'Legendary',
    description: 'You remember more of your past life than you should.',
    modifiers: {
      stats: { Mind: 4 },
      skillGrowth: { knowledge: 1.5, arcane: 1.2 },
      potential: { Mind: 3 },
    },
  },
  {
    id: 'dragon-heart',
    name: 'Dragon Heart',
    rarity: 'Legendary',
    description: 'Something ancient beats in your chest.',
    modifiers: {
      stats: { Body: 4, Spirit: 2 },
      skillGrowth: { combat: 1.3 },
      potential: { Body: 3, Spirit: 1 },
    },
  },
  // Mythic
  {
    id: 'echo-former-life',
    name: 'Echo of a Former Life',
    rarity: 'Mythic',
    description: 'Every skill you ever had in your old life is waiting to be remembered.',
    modifiers: {
      statGrowth: { Body: 1.5, Agility: 1.5, Mind: 1.5, Spirit: 1.5, Presence: 1.5, Luck: 1.5 },
      potential: { Body: 2, Agility: 2, Mind: 2, Spirit: 2, Presence: 2, Luck: 2 },
      skillGrowth: {
        combat: 1.3,
        arcane: 1.3,
        craft: 1.3,
        gathering: 1.3,
        social: 1.3,
        knowledge: 1.3,
        survival: 1.3,
      },
    },
  },
]
