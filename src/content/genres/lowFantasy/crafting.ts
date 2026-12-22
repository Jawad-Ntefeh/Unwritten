import type { ItemDef, KnowledgeDef, RecipeDef } from '../../../engine'

const material = (
  id: string,
  name: string,
  rarity: ItemDef['rarity'],
  materialKind: string,
  description: string,
): ItemDef => ({ id, name, rarity, kind: 'material', materialKind, description })

/** Gatherable materials. Each id matches a resource id, so locations can list them. */
export const FANTASY_GATHERED: ItemDef[] = [
  material('silverleaf', 'Silverleaf', 'Common', 'herb', 'A pale herb that soothes cuts.'),
  material('moonpetal', 'Moonpetal', 'Uncommon', 'herb', 'Opens only under moonlight.'),
  material('dragons-tongue', "Dragon's Tongue", 'Rare', 'herb', 'Red, forked and hot to touch.'),
  material('iron-ore', 'Iron Ore', 'Common', 'ore', 'Rust-red and heavy.'),
  material('silver-ore', 'Silver Ore', 'Uncommon', 'ore', 'Bright veins in grey rock.'),
  material('mithril-ore', 'Mithril Ore', 'Rare', 'ore', 'Light as wood, hard as diamond.'),
  material('oak', 'Oak', 'Common', 'wood', 'Good, honest timber.'),
  material('ironwood', 'Ironwood', 'Uncommon', 'wood', 'Blunts careless axes.'),
  material('river-fish', 'River Fish', 'Common', 'fish', 'Fresh and slippery.'),
  material('deer', 'Venison', 'Common', 'game', 'Meat and hide from a clean hunt.'),
  material('aether-shard', 'Aether Shard', 'Epic', 'crystal', 'It hums when you hold it.'),
  material('starglass', 'Starglass', 'Legendary', 'crystal', 'A splinter of the night sky.'),
]

const potion = (
  id: string,
  name: string,
  rarity: ItemDef['rarity'],
  description: string,
  effect: NonNullable<ItemDef['effect']>,
): ItemDef => ({ id, name, rarity, kind: 'consumable', description, effect })

/** Crafted consumables that fill gaps in the potion lines. */
export const FANTASY_BREWS: ItemDef[] = [
  potion('healing-draught', 'Healing Draught', 'Uncommon', 'A proper healer’s brew.', {
    heal: 50,
  }),
  potion('trail-ration', 'Trail Ration', 'Common', 'Dry, salty, keeps you walking.', {
    stamina: 15,
  }),
  potion('hunters-brew', "Hunter's Brew", 'Rare', 'Dark, thick and fortifying.', {
    stamina: 60,
    heal: 20,
  }),
  potion('herb-tea', 'Herb Tea', 'Common', 'A calm, green smell.', { focus: 15 }),
  potion('sage-draught', "Sage's Draught", 'Rare', 'Thoughts line up like soldiers.', {
    focus: 60,
  }),
]

const gear = (
  id: string,
  name: string,
  rarity: ItemDef['rarity'],
  slot: 'weapon' | 'armor',
  value: number,
  description: string,
): ItemDef => ({
  id,
  name,
  rarity,
  kind: 'gear',
  description,
  gear: { slot, attack: slot === 'weapon' ? value : 0, defense: slot === 'armor' ? value : 0 },
})

export const FANTASY_GEAR: ItemDef[] = [
  gear('iron-sword', 'Iron Sword', 'Common', 'weapon', 3, 'Plain and dependable.'),
  gear('steel-sword', 'Steel Sword', 'Uncommon', 'weapon', 5, 'Holds an edge for weeks.'),
  gear('silver-sabre', 'Silver Sabre', 'Rare', 'weapon', 7, 'Light, bright and quick.'),
  gear('mithril-blade', 'Mithril Blade', 'Epic', 'weapon', 10, 'Sings when it cuts the air.'),
  gear('runeblade', 'Runeblade', 'Legendary', 'weapon', 14, 'Old words glow along the fuller.'),
  gear('leather-jerkin', 'Leather Jerkin', 'Common', 'armor', 2, 'Better than a shirt.'),
  gear(
    'studded-leather',
    'Studded Leather',
    'Uncommon',
    'armor',
    3,
    'Rivets turn a glancing blow.',
  ),
  gear('chainmail', 'Chainmail', 'Rare', 'armor', 5, 'Heavy, noisy, life-saving.'),
  gear('trollhide-coat', 'Trollhide Coat', 'Epic', 'armor', 7, 'It still knits its own tears.'),
  gear('wyvern-mail', 'Wyvern Mail', 'Legendary', 'armor', 10, 'Scales that laugh at steel.'),
]

export const FANTASY_KNOWLEDGE: KnowledgeDef[] = [
  {
    id: 'herbs',
    name: 'Herb Lore',
    description: 'Which plants heal, which kill, and where they grow.',
    kinds: ['herb'],
    skills: ['herbalism', 'verdant-sense'],
  },
  {
    id: 'mining',
    name: 'Mining Lore',
    description: 'Veins, seams and the signs of rarer metal.',
    kinds: ['ore'],
    skills: ['mining'],
  },
  {
    id: 'wilds',
    name: 'Wild Lore',
    description: 'Timber, tracks and the habits of game and fish.',
    kinds: ['wood', 'fish', 'game'],
    skills: ['foraging'],
  },
  {
    id: 'arcana',
    name: 'Arcana',
    description: 'Where the world’s power gathers and hardens.',
    kinds: ['crystal'],
    skills: ['aether-breathing', 'aether-weaving', 'truesight'],
  },
  {
    id: 'alchemy',
    name: 'Alchemy',
    description: 'Tinctures, draughts and elixirs.',
    kinds: [],
    skills: ['alchemy', 'herbalism', 'verdant-sense'],
  },
  {
    id: 'smithing',
    name: 'Smithing',
    description: 'Metal, heat and the patience to refine.',
    kinds: [],
    skills: ['smithing', 'runesmithing', 'steady-hands'],
  },
]

export const FANTASY_RECIPES: RecipeDef[] = [
  {
    id: 'healing-brew',
    name: 'Healing Brew',
    description: 'Two herbs, boiled down.',
    discipline: 'alchemy',
    minKnowledge: 0,
    hours: 2,
    needsSettlement: false,
    slots: [{ kinds: ['herb'], qty: 2 }],
    outputs: ['minor-draught', 'healing-draught', 'greater-draught'],
  },
  {
    id: 'travel-food',
    name: 'Travel Provisions',
    description: 'A herb and something to eat.',
    discipline: 'alchemy',
    minKnowledge: 0,
    hours: 2,
    needsSettlement: false,
    slots: [
      { kinds: ['herb'], qty: 1 },
      { kinds: ['fish', 'game'], qty: 1 },
    ],
    outputs: ['trail-ration', 'stamina-tonic', 'hunters-brew'],
  },
  {
    id: 'mind-tea',
    name: 'Mind Tea',
    description: 'A herb steeped with something strange.',
    discipline: 'alchemy',
    minKnowledge: 1,
    hours: 2,
    needsSettlement: false,
    slots: [
      { kinds: ['herb'], qty: 1 },
      { kinds: ['crystal', 'essence', 'bone'], qty: 1 },
    ],
    outputs: ['herb-tea', 'clarity-tea', 'sage-draught'],
  },
  {
    id: 'elixir',
    name: 'Elixir of Renewal',
    description: 'Essence of the dead, bound in crystal.',
    discipline: 'alchemy',
    minKnowledge: 4,
    hours: 6,
    needsSettlement: true,
    slots: [
      { kinds: ['essence'], qty: 1 },
      { kinds: ['crystal'], qty: 1 },
    ],
    outputs: [
      'minor-draught',
      'healing-draught',
      'greater-draught',
      'mending-salve',
      'phoenix-feather',
    ],
  },
  {
    id: 'forge-blade',
    name: 'Forge a Blade',
    description: 'Metal for the blade, something for the hilt.',
    discipline: 'smithing',
    minKnowledge: 0,
    hours: 6,
    needsSettlement: true,
    slots: [
      { kinds: ['ore', 'crystal'], qty: 2 },
      { kinds: ['wood', 'bone', 'crystal'], qty: 1 },
    ],
    outputs: ['iron-sword', 'steel-sword', 'silver-sabre', 'mithril-blade', 'runeblade'],
  },
  {
    id: 'forge-armor',
    name: 'Make Armour',
    description: 'Hides stitched and riveted.',
    discipline: 'smithing',
    minKnowledge: 0,
    hours: 6,
    needsSettlement: true,
    slots: [
      { kinds: ['hide', 'game'], qty: 2 },
      { kinds: ['ore', 'crystal'], qty: 1 },
    ],
    outputs: ['leather-jerkin', 'studded-leather', 'chainmail', 'trollhide-coat', 'wyvern-mail'],
  },
]

/** Every item added by gathering and crafting. */
export const FANTASY_CRAFT_ITEMS: ItemDef[] = [
  ...FANTASY_GATHERED,
  ...FANTASY_BREWS,
  ...FANTASY_GEAR,
]

/** Libraries and cities double study speed. */
export const FANTASY_STUDY_BONUS_KINDS = ['town', 'city', 'library']
