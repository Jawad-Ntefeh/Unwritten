import type {
  Calendar,
  ResourceDef,
  SkipEventDef,
  TravelEventDef,
  WorldStatDef,
} from '../../../engine'

/** Shared low-fantasy tables, used by the genre template and the handmade test world. */

export const FANTASY_CALENDARS: Calendar[] = [
  {
    daysPerSeason: 30,
    seasonNames: ['Thaw', 'High Sun', 'Harvest', 'Deep Frost'],
    yearLabel: 'Year',
  },
  {
    daysPerSeason: 28,
    seasonNames: ['Seedtime', 'Brightmonth', 'Reaping', 'Longnight'],
    yearLabel: 'Year',
  },
]

export const FANTASY_WORLD_STATS: WorldStatDef[] = [
  {
    id: 'aether',
    name: 'Aether',
    description: 'How much of the world’s power your body can hold.',
    start: [0, 5],
  },
]

export const FANTASY_RESOURCES: ResourceDef[] = [
  { id: 'silverleaf', name: 'Silverleaf', kind: 'herb', rarity: 'Common' },
  { id: 'moonpetal', name: 'Moonpetal', kind: 'herb', rarity: 'Uncommon' },
  { id: 'dragons-tongue', name: "Dragon's Tongue", kind: 'herb', rarity: 'Rare' },
  { id: 'iron-ore', name: 'Iron Ore', kind: 'ore', rarity: 'Common' },
  { id: 'silver-ore', name: 'Silver Ore', kind: 'ore', rarity: 'Uncommon' },
  { id: 'mithril-ore', name: 'Mithril Ore', kind: 'ore', rarity: 'Rare' },
  { id: 'oak', name: 'Oak', kind: 'wood', rarity: 'Common' },
  { id: 'ironwood', name: 'Ironwood', kind: 'wood', rarity: 'Uncommon' },
  { id: 'river-fish', name: 'River Fish', kind: 'fish', rarity: 'Common' },
  { id: 'deer', name: 'Deer', kind: 'game', rarity: 'Common' },
  { id: 'aether-shard', name: 'Aether Shard', kind: 'crystal', rarity: 'Epic' },
  { id: 'starglass', name: 'Starglass', kind: 'crystal', rarity: 'Legendary' },
]

export const FANTASY_TRAVEL_EVENTS: TravelEventDef[] = [
  { id: 'cart', weight: 3, minDanger: 0, text: 'A cart driver shares bread with you on the road.' },
  { id: 'rain', weight: 3, minDanger: 1, text: 'Rain soaks you to the bone.' },
  { id: 'wolves', weight: 3, minDanger: 2, text: 'Wolves howl in the distance, but keep away.' },
  {
    id: 'bandits',
    weight: 2,
    minDanger: 3,
    text: 'Bandits watch you from a ridge, then let you pass.',
  },
  { id: 'camp', weight: 2, minDanger: 4, text: 'You find an abandoned camp, its fire still warm.' },
  {
    id: 'follower',
    weight: 2,
    minDanger: 5,
    text: 'Something large follows you through the trees until dawn.',
  },
  {
    id: 'bones',
    weight: 1,
    minDanger: 7,
    text: 'You pass the bones of travellers who did not make it.',
  },
]

export const FANTASY_SKIP_EVENTS: SkipEventDef[] = [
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
]

export const FANTASY_NPC_NAMES = {
  given: [
    'Aldric',
    'Brina',
    'Cael',
    'Dara',
    'Edda',
    'Fenn',
    'Garrow',
    'Hesta',
    'Ilsa',
    'Joren',
    'Kestrel',
    'Liane',
    'Maren',
    'Nils',
    'Orla',
    'Pell',
    'Quill',
    'Rowan',
    'Sabine',
    'Tobin',
    'Una',
    'Vell',
    'Wren',
    'Yara',
    'Corin',
    'Mira',
    'Halden',
    'Isolde',
    'Bram',
    'Tamsin',
  ],
  family: [
    'Ashdown',
    'Brightwater',
    'Coldbrook',
    'Dunmore',
    'Fairweather',
    'Greaves',
    'Hollin',
    'Ironside',
    'Kettle',
    'Larkspur',
    'Millward',
    'Northcott',
    'Oakheart',
    'Pennick',
    'Reed',
    'Stonebridge',
    'Thatcher',
    'Underhill',
    'Vane',
    'Whitlow',
  ],
}
