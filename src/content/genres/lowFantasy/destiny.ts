import type { ItemDef, ThreadDef, WorldRules } from '../../../engine'

/**
 * Fate Threads for low-fantasy lives. 4 to 7 are woven into each life.
 * Choice defiance values and tags are hidden from the player.
 */
export const FANTASY_THREADS: ThreadDef[] = [
  {
    id: 'first-blade',
    title: 'The First Blade',
    journal: 'You were meant to draw blood young, and to learn what it costs.',
    omen: 'A stranger with a scarred face watches you from the road.',
    window: [0.15, 0.3],
    condition: { kind: 'defeatTier', tier: 2 },
    choice: {
      prompt: 'The scarred stranger holds out an old sword, hilt first.',
      options: [
        {
          id: 'take',
          text: 'You take the sword.',
          outcome: 'embrace',
          defiance: 0,
          tags: [],
          response: 'It is heavier than it looks, and it feels like yours.',
        },
        {
          id: 'price',
          text: 'You ask what it will cost you.',
          outcome: 'defer',
          defiance: 3,
          tags: ['cunning'],
          response: 'The stranger smiles, says "Later", and leaves the sword by the road.',
        },
        {
          id: 'refuse',
          text: 'You push the sword away.',
          outcome: 'refuse',
          defiance: 12,
          tags: ['refusal'],
          response: 'The stranger looks at you for a long time, then walks on.',
        },
      ],
    },
    weight: 3,
  },
  {
    id: 'healers-hands',
    title: "The Healer's Hands",
    journal: 'Your hands were meant to know the green things that mend.',
    omen: 'You dream of a garden where every plant whispers its name.',
    window: [0.15, 0.45],
    condition: { kind: 'knowledge', fieldId: 'herbs', level: 3 },
    weight: 2,
  },
  {
    id: 'under-a-banner',
    title: 'Under a Banner',
    journal: 'A great house was meant to call you its own.',
    omen: 'Riders in house colours pass through, and one of them looks back at you.',
    window: [0.2, 0.5],
    condition: { kind: 'reputation', factionId: '*', min: 40 },
    choice: {
      prompt: 'A herald offers you a place in service, if you will swear.',
      options: [
        {
          id: 'swear',
          text: 'You kneel and swear.',
          outcome: 'embrace',
          defiance: 0,
          tags: ['loyalty'],
          response: 'The herald writes your name in a heavy book.',
        },
        {
          id: 'spy',
          text: 'You swear, and mean none of it.',
          outcome: 'defer',
          defiance: 8,
          tags: ['betrayal'],
          response: 'The words come easily. Too easily.',
        },
        {
          id: 'refuse',
          text: 'You serve no one.',
          outcome: 'refuse',
          defiance: 15,
          tags: ['rebellion'],
          response: 'The herald closes the book. Your name is not in it.',
        },
      ],
    },
    weight: 3,
  },
  {
    id: 'deep-places',
    title: 'The Deep Places',
    journal: 'Something under the earth was waiting for you to come down.',
    omen: 'The ground hums beneath your feet at night.',
    window: [0.25, 0.6],
    condition: { kind: 'visitKind', locationKind: 'mine' },
    weight: 2,
  },
  {
    id: 'kindred-road',
    title: 'The Kindred Road',
    journal: 'You were never meant to walk alone.',
    omen: 'You set two cups on the table without thinking.',
    window: [0.2, 0.55],
    condition: { kind: 'companions', count: 1 },
    choice: {
      prompt: 'Someone asks if they may walk the road with you one day.',
      options: [
        {
          id: 'yes',
          text: 'You say yes.',
          outcome: 'embrace',
          defiance: 0,
          tags: ['trust'],
          response: 'They smile as if you have given them something.',
        },
        {
          id: 'alone',
          text: 'You say you travel alone.',
          outcome: 'refuse',
          defiance: 10,
          tags: ['solitude'],
          response: 'They nod, and do not ask again.',
        },
      ],
    },
    weight: 2,
  },
  {
    id: 'fire-and-hammer',
    title: 'Fire and Hammer',
    journal: 'You were meant to make something that would outlive you.',
    omen: 'Sparks fly from a cold hearth when you pass.',
    window: [0.3, 0.7],
    condition: { kind: 'craftRarity', rarity: 'Rare' },
    weight: 2,
  },
  {
    id: 'great-beast',
    title: 'The Great Beast',
    journal: 'A monster was meant to meet you, and one of you was meant to fall.',
    omen: 'Herders speak of tracks the size of cartwheels.',
    window: [0.3, 0.65],
    condition: { kind: 'defeatTier', tier: 6 },
    choice: {
      prompt: 'Villagers beg you to hunt the beast that takes their flocks.',
      options: [
        {
          id: 'hunt',
          text: 'You promise to hunt it.',
          outcome: 'embrace',
          defiance: 0,
          tags: ['courage'],
          response: 'They press bread and a sharpened spear into your hands.',
        },
        {
          id: 'later',
          text: 'You say you will think on it.',
          outcome: 'defer',
          defiance: 2,
          tags: ['caution'],
          response: 'Their faces fall, but they wait.',
        },
        {
          id: 'leave',
          text: 'You leave them to it.',
          outcome: 'refuse',
          defiance: 12,
          tags: ['refusal'],
          response: 'You hear the beast howl as you walk away.',
        },
      ],
    },
    weight: 2,
  },
  {
    id: 'masters-path',
    title: "A Master's Path",
    journal: 'You were meant to master one thing completely.',
    omen: 'An old master stops mid-sentence when you walk in.',
    window: [0.3, 0.85],
    condition: { kind: 'skillLevel', level: 6 },
    weight: 2,
  },
  {
    id: 'hidden-light',
    title: 'The Hidden Light',
    journal: 'A holy place no map shows was meant to find you.',
    omen: 'A candle you never lit is burning in your window.',
    window: [0.15, 0.6],
    condition: { kind: 'visitKind', locationKind: 'shrine' },
    weight: 1,
  },
  {
    id: 'old-wisdom',
    title: 'Old Wisdom',
    journal: 'You were meant to grow old knowing more than anyone around you.',
    omen: 'Children begin to bring you their questions.',
    window: [0.55, 0.95],
    condition: { kind: 'knowledge', fieldId: '*', level: 6 },
    weight: 2,
  },
]

export const FANTASY_OMENS: WorldRules['omens'] = [
  { stage: 'Omens', text: 'Crows gather on the roof and watch your door.' },
  { stage: 'Omens', text: 'You dream of a loom, and of a thread that will not hold.' },
  { stage: 'Omens', text: 'An old woman spits as you pass, and makes a sign against you.' },
  { stage: 'Correction', text: 'Milk sours in your cup. Doors stick. Strangers stare.' },
  { stage: 'Correction', text: 'The same grey stranger appears in three different towns.' },
  { stage: 'Fracture', text: 'Your shadow moves a moment after you do.' },
  { stage: 'Fracture', text: 'People you have met forget your name, then remember it.' },
  { stage: 'Fracture', text: 'For an instant the sky is the wrong colour.' },
]

/** Found only by those fate has let go of. */
export const FANTASY_UNWRITTEN_ITEMS: ItemDef[] = [
  {
    id: 'unwritten-ink',
    name: 'Unwritten Ink',
    rarity: 'Unwritten',
    kind: 'material',
    materialKind: 'essence',
    description: 'Black, then white, then neither. It will not stay on the page.',
  },
]
