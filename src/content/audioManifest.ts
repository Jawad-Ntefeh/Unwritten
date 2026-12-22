import { genreLook } from './genreLooks'

/**
 * Music and ambience per genre (docs/ART_BIBLE.md, Audio). Nothing is shared
 * between genres. Every genre expects the same six files, in its own folder
 * under public/audio/. A file that is not there yet is simply skipped: the
 * genre's synthesized fallback pad (below) plays instead, so the game is
 * never silent or broken. Adding a file needs no code change: upload it with
 * exactly the name below. Credit every file in docs/AUDIO_CREDITS.md.
 * Files: CC0 only, MP3 128 kbps, seamless loops.
 */

export const TRACK_TYPES = [
  'ambience',
  'explore-1',
  'explore-2',
  'combat',
  'boss',
  'sorrow',
] as const
export type TrackType = (typeof TRACK_TYPES)[number]

export type Scale = 'major' | 'minor' | 'pentatonic' | 'lydian' | 'phrygian' | 'diminished'

/** The synthesized stand-in: a pad in a key that suits the genre, over a noise bed. */
export interface FallbackSound {
  /** Root of the pad, in Hz (around the third octave). */
  root: number
  scale: Scale
  wave: OscillatorType
  /** The ambience bed: filtered noise around this frequency, plus an optional hum. */
  bed: { freq: number; q: number; hum?: number }
}

export interface GenreAudio {
  /** The genre look's id (src/content/genreLooks.ts). */
  genre: string
  /** Folder under public/audio/. */
  folder: string
  /** What to look for, for docs/AUDIO_CREDITS.md and the shopping list. */
  ambience: string
  music: string
  files: Readonly<Record<TrackType, string>>
  fallback: FallbackSound
}

const files = (folder: string): Record<TrackType, string> =>
  Object.fromEntries(TRACK_TYPES.map((t) => [t, `audio/${folder}/${t}.mp3`])) as Record<
    TrackType,
    string
  >

const genre = (
  id: string,
  folder: string,
  ambience: string,
  music: string,
  fallback: FallbackSound,
): GenreAudio => ({ genre: id, folder, ambience, music, files: files(folder), fallback })

export const AUDIO_MANIFEST: readonly GenreAudio[] = [
  genre(
    'highFantasy',
    'high-fantasy',
    'wind, birdsong, distant bells',
    'orchestral strings, horns, harp',
    { root: 146.83, scale: 'major', wave: 'triangle', bed: { freq: 700, q: 0.4 } },
  ),
  genre(
    'cultivation',
    'cultivation',
    'mountain wind, water, temple chimes',
    'guqin, dizi, erhu, soft percussion',
    { root: 196, scale: 'pentatonic', wave: 'sine', bed: { freq: 1200, q: 0.5 } },
  ),
  genre(
    'creatureCollector',
    'creature-collector',
    'meadow insects, breeze, creature calls',
    'chiptune-pop, upbeat acoustic',
    { root: 261.63, scale: 'major', wave: 'square', bed: { freq: 3500, q: 0.6 } },
  ),
  genre('cyberpunk', 'cyberpunk', 'rain, neon hum, traffic', 'synthwave, dark electronic', {
    root: 110,
    scale: 'minor',
    wave: 'sawtooth',
    bed: { freq: 2400, q: 0.3, hum: 120 },
  }),
  genre(
    'postApocalypse',
    'post-apocalypse',
    'dry wind, creaking metal, thunder',
    'sparse acoustic guitar, industrial',
    { root: 164.81, scale: 'minor', wave: 'triangle', bed: { freq: 450, q: 0.7 } },
  ),
  genre(
    'dungeonTower',
    'dungeon-tower',
    'dripping water, torch crackle, echoes',
    'low drones, choir, deep drums',
    { root: 65.41, scale: 'phrygian', wave: 'sawtooth', bed: { freq: 250, q: 1.2 } },
  ),
  genre(
    'cosmicHorror',
    'cosmic-horror',
    'muffled drones, faint whispers',
    'dissonant strings, dark ambient',
    { root: 58.27, scale: 'diminished', wave: 'sine', bed: { freq: 180, q: 2, hum: 41 } },
  ),
  genre('spaceFrontier', 'space-frontier', 'ship hum, beeps, vents', 'ambient synths, slow piano', {
    root: 87.31,
    scale: 'lydian',
    wave: 'sine',
    bed: { freq: 300, q: 0.8, hum: 55 },
  }),
]

/** The System's own sound, for a genre the game does not know: a calm pad and no files. */
export const SYSTEM_AUDIO: GenreAudio = {
  genre: 'system',
  folder: '',
  ambience: 'a soft digital hum',
  music: 'a calm synthesized pad',
  files: {} as Record<TrackType, string>,
  fallback: { root: 110, scale: 'lydian', wave: 'sine', bed: { freq: 500, q: 0.5, hum: 55 } },
}

/** The audio of a world's genre (by its genre look). */
export function audioFor(genreText: string): GenreAudio {
  const id = genreLook(genreText).id
  return AUDIO_MANIFEST.find((a) => a.genre === id) ?? SYSTEM_AUDIO
}
