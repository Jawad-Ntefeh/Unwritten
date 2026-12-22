import {
  ageInYears,
  injuryDef,
  locationById,
  originDef,
  talentDef,
  type GameState,
  type LifeChapter,
  type Rarity,
} from '../../engine'
import { genreLook } from '../../content/genreLooks'
import type { WorldBible } from '../schemas'
import { characterLock, lockLine, type CharacterLock } from './lock'

/**
 * Moment templates (docs/ART_BIBLE.md, Moment templates). Each builds the
 * moment part of a prompt from what the player can see: the world, the
 * place, the origin, age and chapter, titles, injuries, the talent. Hidden
 * fate never reaches a prompt. Style, palette and the negative prompt are
 * added by assemblePrompt (style.ts). No template names or imitates any
 * existing series, artist or character.
 */

/** Age lines by life chapter. */
export const AGE_LINE: Readonly<Record<LifeChapter, string>> = {
  Childhood: 'a small child',
  Youth: 'a teenager or young adult',
  Prime: 'an adult at full strength',
  Decline: 'an older adult, with lines and greying hair',
  Twilight: 'an elderly person',
}

function place(state: GameState, bible: WorldBible | null) {
  const here = locationById(state.world, state.location.current)
  const region = state.world.regions.find((r) => r.id === here.regionId)
  const regionText = (region && bible?.regions[region.id]) || region?.description || ''
  return { here, region, regionText }
}

function clipText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

const lines = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

/** The look fixed at birth: from the World Bible, else made the same way from the run. */
export function lockFor(state: GameState, bible: WorldBible | null): CharacterLock {
  return bible?.character ?? characterLock(state)
}

/**
 * What has changed on the player since birth, appended to the lock: lasting
 * injuries, awakening, Unwritten. Only ever added to, never taken away.
 */
export function statusLine(state: GameState): string {
  const marks = state.character.injuries.map((i) => injuryDef(i.id).name.toLowerCase())
  return lines(
    marks.length > 0 && `Injuries: ${[...new Set(marks)].join(', ')}.`,
    state.character.awakened && 'A faint inner light in the eyes shows awakened power.',
    state.destiny.unwritten &&
      'A thin black-and-white aura flickers around them, as if fate cannot hold them.',
  )
}

/** The player as they are now: lock, age line, status. Sent with every picture of the player. */
function playerLine(state: GameState, bible: WorldBible | null): string {
  const age = Math.floor(ageInYears(state))
  return lines(
    `The person: ${AGE_LINE[state.life.chapter]}, aged ${age}.`,
    lockLine(lockFor(state, bible)),
    statusLine(state),
  )
}

/** World reveal: establishing shot, world hook, 2-3 landmarks, palette, tone. */
export function worldMoment(state: GameState, bible: WorldBible | null): string {
  const { here, region, regionText } = place(state, bible)
  const look = genreLook(state.world.genre)
  const landmarks = state.world.locations
    .filter(
      (l) =>
        l.regionId === here.regionId && l.id !== here.id && state.location.known.includes(l.id),
    )
    .slice(0, 2)
    .map((l) => `${l.name} (${l.kind})`)
  return lines(
    `Establishing shot of ${state.world.name}, a ${state.world.genre} world.`,
    bible?.premise ? `World hook: ${clipText(bible.premise, 260)}` : '',
    `Landmarks: ${[`${here.name} (${here.kind})`, ...landmarks].join(', ')}, in ${region?.name ?? 'the wilds'}.`,
    clipText(`${here.description} ${regionText}`, 320),
    `Palette in the genre's colours; tone ${look.tone}.`,
    'No people in the foreground; the land itself is the subject.',
  )
}

/**
 * Player portrait: head and shoulders, appearance lock, age, chapter line,
 * outfit, mood, soft palette background.
 */
export function portraitMoment(state: GameState, bible: WorldBible | null, final = false): string {
  const { world, character } = state
  const origin = originDef(world, character.originId)
  const talent = talentDef(world, character.talentId)
  const { region } = place(state, bible)
  const titles = character.titles
    .map((t) => world.titles.find((d) => d.id === t.defId)?.name)
    .filter(Boolean)
  return lines(
    final
      ? 'Memorial portrait, head and shoulders, as they were at the end of their life.'
      : 'Head-and-shoulders portrait.',
    playerLine(state, bible),
    `Chapter: ${state.life.chapter}. Born as ${origin.name.toLowerCase()}; ${clipText(origin.description, 140)}`,
    `Outfit: clothing of ${region?.name ?? 'their homeland'}, in their colour motif.`,
    `Innate gift: ${talent.name}, hinted at subtly.`,
    titles.length > 0 && `Known as: ${titles.slice(-3).join(', ')}.`,
    final ? 'Mood: calm and dignified.' : 'Mood: looking toward the viewer, quietly determined.',
    'Soft background in the palette colours.',
  )
}

/** NPC first meeting: portrait, role, appearance, attitude to the player, location. */
export function npcMoment(
  npc: { name: string; role: string; appearance: string; attitude: string },
  location: string,
): string {
  return lines(
    `Head-and-shoulders portrait of ${npc.name}, ${npc.role}.`,
    `Appearance: ${npc.appearance}.`,
    `Attitude toward the viewer: ${npc.attitude}.`,
    `Setting: ${location}, softly out of focus behind them.`,
  )
}

/** Boss: low angle, towering, fills the frame, location, light. */
export function bossMoment(boss: string, location: string, light: string): string {
  return lines(
    `Low-angle shot of ${boss}, towering and filling the frame.`,
    `Location: ${location}. Light: ${light}.`,
  )
}

/** Item or skill: a single object centred on a dark background, glowing in its tier colour, no hands. */
export function itemMoment(name: string, description: string, tierColour: string): string {
  return lines(
    `A single object, centred: ${name}. ${clipText(description, 160)}`,
    `Plain dark background. Glowing accents in ${tierColour}. No hands, no people.`,
  )
}

/** The tier colours in words, for item and skill pictures. */
export const TIER_COLOUR_WORDS: Readonly<Record<Rarity, string>> = {
  Common: 'cool grey',
  Uncommon: 'green',
  Rare: 'blue',
  Epic: 'purple',
  Legendary: 'gold',
  Mythic: 'red',
  Unwritten: 'shifting black and white',
}

/** Major event: the player at the peak moment of the action, location, others present. */
export function eventMoment(
  state: GameState,
  bible: WorldBible | null,
  action: string,
  others: string,
): string {
  const { here } = place(state, bible)
  return lines(
    `The peak moment of the action: ${action}.`,
    playerLine(state, bible),
    `Location: ${here.name}. Others present: ${others || 'none'}.`,
  )
}

/**
 * Severance: the player as glowing fate threads snap, the sky cracks like
 * glass, black-and-white light breaks through the palette, defiant awe.
 */
export function severanceMoment(state: GameState, bible: WorldBible | null): string {
  const { here } = place(state, bible)
  return lines(
    'The player stands as glowing fate threads snap around them.',
    playerLine(state, bible),
    `The sky over ${here.name} cracks like glass; black-and-white light breaks through the palette.`,
    'Mood: defiant awe.',
  )
}
