import { FANTASY_ORIGINS } from '../genres/lowFantasy/origins'
import type { WorldRules } from '../../engine'
import {
  FANTASY_OMENS,
  FANTASY_THREADS,
  FANTASY_UNWRITTEN_ITEMS,
} from '../genres/lowFantasy/destiny'
import {
  FANTASY_CRAFT_ITEMS,
  FANTASY_KNOWLEDGE,
  FANTASY_RECIPES,
  FANTASY_STUDY_BONUS_KINDS,
} from '../genres/lowFantasy/crafting'
import { FANTASY_COMBOS, FANTASY_ENEMIES, FANTASY_ITEMS } from '../genres/lowFantasy/combat'
import { FANTASY_SKILLS } from '../genres/lowFantasy/skills'
import {
  FANTASY_NPC_NAMES,
  FANTASY_RESOURCES,
  FANTASY_SKIP_EVENTS,
  FANTASY_TRAVEL_EVENTS,
  FANTASY_WORLD_STATS,
} from '../genres/lowFantasy/tables'
import { TALENTS } from '../talents'
import { TITLES } from '../titles'

/**
 * Handmade world used by tests and the debug panel. Its map is fixed, so
 * tests and checklists can name places. Text is templated fallback text.
 *
 *   Vale of Ashmere:  Millbrook - Ashmere - Whisperwood
 *                                   |        |      \\ (hidden: Hill Wardens rep 30+)
 *                                Kingsford --+       \\
 *                                   |                 \\
 *   Greyhollow Hills:            Greyhollow ---------- +
 *                                   |
 *                               the Old Delve - - (hidden: Aether 6+) - - Ember Shrine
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
  worldStats: FANTASY_WORLD_STATS,
  talents: TALENTS,
  origins: FANTASY_ORIGINS,
  skills: FANTASY_SKILLS,
  titles: TITLES,
  skipEvents: FANTASY_SKIP_EVENTS,
  travelEvents: FANTASY_TRAVEL_EVENTS,
  resources: FANTASY_RESOURCES,
  npcNames: FANTASY_NPC_NAMES,
  allowCompanions: true,
  items: [...FANTASY_ITEMS, ...FANTASY_CRAFT_ITEMS, ...FANTASY_UNWRITTEN_ITEMS],
  threads: FANTASY_THREADS,
  omens: FANTASY_OMENS,
  knowledge: FANTASY_KNOWLEDGE,
  recipes: FANTASY_RECIPES,
  studyBonusKinds: FANTASY_STUDY_BONUS_KINDS,
  enemies: FANTASY_ENEMIES,
  combos: FANTASY_COMBOS,
  startingItems: [{ itemId: 'minor-draught', qty: 2 }],
  startLocationId: 'ashmere',
  regions: [
    {
      id: 'vale',
      name: 'the Vale of Ashmere',
      description: 'Green, quiet farm country.',
      factionId: 'council',
      enemies: ['giant-rat', 'wolf', 'boar', 'bandit'],
    },
    {
      id: 'hills',
      name: 'the Greyhollow Hills',
      description: 'Stone, heather and wind.',
      factionId: 'wardens',
      enemies: ['wolf', 'hill-raider', 'bog-wight', 'cave-troll', 'stone-golem'],
    },
  ],
  factions: [
    {
      id: 'council',
      name: 'the Vale Council',
      description: 'Elders who argue about everything.',
      homeRegionId: 'vale',
      startingReputation: 10,
    },
    {
      id: 'wardens',
      name: 'the Hill Wardens',
      description: 'Sworn to guard the high roads.',
      homeRegionId: 'hills',
      startingReputation: 0,
    },
    {
      id: 'ember',
      name: 'the Order of the Ember',
      description: 'Keepers of an old and quiet flame.',
      homeRegionId: 'hills',
      startingReputation: 0,
    },
  ],
  locations: [
    {
      id: 'ashmere',
      regionId: 'vale',
      name: 'Ashmere',
      kind: 'village',
      settlement: true,
      danger: 0,
      description: 'A cluster of thatched roofs around a well.',
      resources: ['silverleaf', 'river-fish'],
      residents: [
        { role: 'elder', factionId: 'council', minAge: 50 },
        { role: 'smith', factionId: null },
        { role: 'healer', factionId: null },
        { role: 'farmer', factionId: null },
        { role: 'hunter', factionId: null },
      ],
    },
    {
      id: 'millbrook',
      regionId: 'vale',
      name: 'Millbrook',
      kind: 'village',
      settlement: true,
      danger: 0,
      description: 'A mill, a millpond and a stubborn goose.',
      resources: ['oak', 'river-fish'],
      residents: [
        { role: 'miller', factionId: null },
        { role: 'farmer', factionId: 'council' },
      ],
    },
    {
      id: 'whisperwood',
      regionId: 'vale',
      name: 'Whisperwood',
      kind: 'forest',
      settlement: false,
      danger: 2,
      description: 'Tall trees and a hush that swallows footsteps.',
      resources: ['silverleaf', 'moonpetal', 'oak', 'deer'],
      residents: [{ role: 'hermit', factionId: null, minAge: 40 }],
    },
    {
      id: 'kingsford',
      regionId: 'vale',
      name: 'Kingsford',
      kind: 'town',
      settlement: true,
      danger: 1,
      description: 'Walls of grey stone and a busy market.',
      resources: ['iron-ore', 'river-fish'],
      residents: [
        { role: 'merchant', factionId: null },
        { role: 'guard captain', factionId: 'council', minAge: 28 },
        { role: 'priest', factionId: 'ember', minAge: 22 },
        { role: 'scholar', factionId: null, minAge: 22 },
        { role: 'innkeeper', factionId: null },
      ],
    },
    {
      id: 'greyhollow',
      regionId: 'hills',
      name: 'Greyhollow',
      kind: 'village',
      settlement: true,
      danger: 2,
      description: 'Stone houses huddled against the wind.',
      resources: ['deer', 'iron-ore'],
      residents: [
        { role: 'warden', factionId: 'wardens' },
        { role: 'shepherd', factionId: null },
        { role: 'miner', factionId: 'wardens' },
      ],
    },
    {
      id: 'old-delve',
      regionId: 'hills',
      name: 'the Old Delve',
      kind: 'mine',
      settlement: false,
      danger: 4,
      description: 'Dark tunnels and the echo of picks.',
      resources: ['iron-ore', 'silver-ore', 'mithril-ore'],
      residents: [],
    },
    {
      id: 'ember-shrine',
      regionId: 'hills',
      name: 'the Ember Shrine',
      kind: 'shrine',
      settlement: false,
      danger: 3,
      description: 'Candles burn here that no one lit.',
      resources: ['aether-shard', 'starglass'],
      residents: [{ role: 'keeper', factionId: 'ember', minAge: 30 }],
    },
  ],
  routes: [
    { id: 'ashmere-millbrook', from: 'ashmere', to: 'millbrook', hours: 2, danger: 0 },
    { id: 'ashmere-whisperwood', from: 'ashmere', to: 'whisperwood', hours: 4, danger: 2 },
    { id: 'ashmere-kingsford', from: 'ashmere', to: 'kingsford', hours: 8, danger: 1 },
    { id: 'whisperwood-kingsford', from: 'whisperwood', to: 'kingsford', hours: 6, danger: 2 },
    { id: 'kingsford-greyhollow', from: 'kingsford', to: 'greyhollow', hours: 20, danger: 3 },
    { id: 'greyhollow-delve', from: 'greyhollow', to: 'old-delve', hours: 5, danger: 4 },
    {
      id: 'delve-shrine',
      from: 'old-delve',
      to: 'ember-shrine',
      hours: 6,
      danger: 4,
      condition: { kind: 'worldStat', id: 'aether', min: 6 },
    },
    {
      id: 'whisperwood-greyhollow',
      from: 'whisperwood',
      to: 'greyhollow',
      hours: 10,
      danger: 3,
      condition: { kind: 'reputation', factionId: 'wardens', min: 30 },
    },
  ],
}

/** The test world with no Fate Threads, for tests of other systems (no fated interruptions). */
export const TEST_WORLD_UNFATED: WorldRules = { ...TEST_WORLD, threads: [] }
