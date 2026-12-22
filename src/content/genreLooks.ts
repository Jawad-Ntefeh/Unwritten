/**
 * The look of each genre (docs/ART_BIBLE.md, Genres): the UI accent that
 * replaces --accent, and the palette, light and tone that go into every image
 * prompt. A world's genre string is matched against `match`; anything that
 * matches nothing uses the default look (the System's own accent).
 */

export interface GenreLook {
  id: string
  name: string
  /** Matches the world's genre string (e.g. 'low fantasy'). */
  match: RegExp
  accent: string
  palette: string
  light: string
  tone: string
}

export const GENRE_LOOKS: readonly GenreLook[] = [
  {
    id: 'highFantasy',
    name: 'High fantasy',
    // The low-fantasy template uses this look until it gets its own.
    match: /fantasy|medieval|sword/i,
    accent: '#F2E3C6',
    palette: 'sunlit greens, warm stone, gold trim',
    light: 'golden hour',
    tone: 'heroic, hopeful',
  },
  {
    id: 'cultivation',
    name: 'Cultivation',
    match: /cultivation|wuxia|xianxia|murim/i,
    accent: '#2EC4B6',
    palette: 'ink-wash mist, jade, crimson, white robes',
    light: 'soft light, qi glows',
    tone: 'bright, sometimes comic',
  },
  {
    id: 'creatureCollector',
    name: 'Creature collector',
    match: /creature|monster tamer|collector/i,
    accent: '#FF8A65',
    palette: 'saturated meadows, clear skies, bold creature colours',
    light: 'midday',
    tone: 'playful',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    match: /cyber|neon/i,
    accent: '#FF3EA5',
    palette: 'night rain, neon magenta and cyan, wet reflections',
    light: 'neon at night',
    tone: 'gritty, stylish',
  },
  {
    id: 'postApocalypse',
    name: 'Post-apocalypse',
    match: /apocalyp|wasteland/i,
    accent: '#E07A3F',
    palette: 'dust, rust, bleached sky',
    light: 'harsh low sun',
    tone: 'bleak, resilient',
  },
  {
    id: 'dungeonTower',
    name: 'Dungeon tower',
    match: /dungeon|tower/i,
    accent: '#C9F2FF',
    palette: 'dark stone, deep shadows',
    light: 'torchlight',
    tone: 'tense',
  },
  {
    id: 'cosmicHorror',
    name: 'Cosmic horror',
    match: /horror|eldritch|cosmic/i,
    accent: '#C8E64B',
    palette: 'desaturated greys and greens, fog, wrong skies',
    light: 'dim',
    tone: 'dread',
  },
  {
    id: 'spaceFrontier',
    name: 'Space frontier',
    match: /space|star|frontier|sci-?fi/i,
    accent: '#4FD8FF',
    palette: 'cold blues, star fields, metal',
    light: 'white rim light',
    tone: 'vast, lonely',
  },
]

/** The System's own look, for a genre with no entry. */
export const DEFAULT_LOOK: GenreLook = { ...GENRE_LOOKS.at(-1)!, id: 'system', name: 'System' }

export function genreLook(genre: string): GenreLook {
  return GENRE_LOOKS.find((g) => g.match.test(genre)) ?? DEFAULT_LOOK
}

/** Grim story tone, added to every image prompt when the tone is Grim. */
export const GRIM_LOOK = 'darker shadows, heavier weather, visible wear, 15% lower saturation'
