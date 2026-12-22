import { z } from 'zod'
import type { GameState } from '../../engine'

/**
 * The character lock (docs/ART_BIBLE.md, Character lock): how the player
 * looks, fixed at birth so every picture shows the same person. It is
 * chosen from the run id (a pure hash, never the engine's RNG, so no game
 * roll moves) and stored in the World Bible. Injuries and status changes are
 * appended at prompt time from what the player can see; nothing in the lock
 * is ever removed.
 */

export const CharacterLockSchema = z.object({
  species: z.string(),
  build: z.string(),
  skin: z.string(),
  hair: z.string(),
  eyes: z.string(),
  marks: z.string(),
  motif: z.string(),
  item: z.string(),
})
export type CharacterLock = z.infer<typeof CharacterLockSchema>

const BUILDS = [
  'slight and wiry',
  'lean',
  'sturdy',
  'broad-shouldered',
  'tall and rangy',
  'compact',
]
const SKINS = [
  'pale skin',
  'fair, freckled skin',
  'olive skin',
  'warm tan skin',
  'brown skin',
  'deep brown skin',
]
const HAIR_COLOURS = ['black', 'dark brown', 'chestnut', 'copper-red', 'ash-blond', 'silver-white']
const HAIR_STYLES = [
  'short and messy',
  'long, tied back',
  'cropped close',
  'shoulder-length and wavy',
  'braided',
]
const EYES = ['grey', 'dark brown', 'amber', 'green', 'pale blue', 'hazel']
const MARKS = [
  'a small scar through the left eyebrow',
  'a beauty mark under the right eye',
  'a chipped front tooth when smiling',
  'a faded birthmark on the neck',
  'freckles across the nose',
  'a notch in the right ear',
]
const MOTIFS = ['deep teal', 'rust red', 'midnight blue', 'forest green', 'ochre', 'plum']

/** Signature items by origin; anything unknown draws from the general list. */
const ORIGIN_ITEMS: Readonly<Record<string, string>> = {
  'farmers-child': 'a carved wooden charm on a cord',
  'smiths-child': 'a small hammer pendant of dark iron',
  'hunters-child': 'a bone-handled hunting knife',
  'herbwifes-ward': 'a pouch of dried herbs at the belt',
  'merchants-child': 'a brass coin worn on a chain',
  'scribes-child': 'an ink-stained quill tucked behind the ear',
  foundling: 'a frayed ribbon tied around the wrist',
  'minor-noble': 'a signet ring with a faded crest',
}
const ITEMS = [
  'a worn leather satchel',
  'a cord bracelet of coloured beads',
  'a small silver pendant',
  'a patched travelling cloak',
]

/** FNV-1a, 32-bit: integers only, the same in every browser. */
export function hash32(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

function picker(seed: string) {
  let n = 0
  return <T>(list: readonly T[]): T => list[hash32(`${seed}:${n++}`) % list.length]!
}

/** The look fixed at birth for this run. Same run, same look. */
export function characterLock(state: Pick<GameState, 'runId' | 'character'>): CharacterLock {
  const pick = picker(state.runId)
  return {
    species: 'human',
    build: pick(BUILDS),
    skin: pick(SKINS),
    hair: `${pick(HAIR_COLOURS)} hair, ${pick(HAIR_STYLES)}`,
    eyes: `${pick(EYES)} eyes`,
    marks: pick(MARKS),
    motif: pick(MOTIFS),
    item: ORIGIN_ITEMS[state.character.originId] ?? pick(ITEMS),
  }
}

/** The lock as one prompt line, the same words every time. */
export function lockLine(lock: CharacterLock): string {
  return (
    `Appearance lock: ${lock.species}, ${lock.build} build, ${lock.skin}, ${lock.hair}, ` +
    `${lock.eyes}, ${lock.marks}; colour motif ${lock.motif}; signature item: ${lock.item}.`
  )
}
