import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AUDIO_MANIFEST, audioFor, SYSTEM_AUDIO, TRACK_TYPES } from './audioManifest'
import { GENRE_LOOKS } from './genreLooks'
import { GENRES } from './genres'

const PUBLIC = join(__dirname, '../../public')
const CREDITS = readFileSync(join(__dirname, '../../docs/AUDIO_CREDITS.md'), 'utf8')

function audioFiles(dir: string, base = 'audio'): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return audioFiles(path, `${base}/${name}`)
    return name.endsWith('.md') ? [] : [`${base}/${name}`]
  })
}

describe('audio manifest', () => {
  it('has its own audio for every genre of the art bible, nothing shared', () => {
    expect(AUDIO_MANIFEST.map((a) => a.genre).sort()).toEqual(GENRE_LOOKS.map((g) => g.id).sort())
    const folders = AUDIO_MANIFEST.map((a) => a.folder)
    expect(new Set(folders).size).toBe(folders.length)
    const paths = AUDIO_MANIFEST.flatMap((a) => Object.values(a.files))
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('lists 1 ambience, 2 exploration, combat, boss and sorrow per genre, as MP3 in its folder', () => {
    expect(TRACK_TYPES).toEqual(['ambience', 'explore-1', 'explore-2', 'combat', 'boss', 'sorrow'])
    for (const a of AUDIO_MANIFEST) {
      expect(a.folder).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(Object.keys(a.files).sort()).toEqual([...TRACK_TYPES].sort())
      for (const [type, path] of Object.entries(a.files)) {
        expect(path).toBe(`audio/${a.folder}/${type}.mp3`)
      }
    }
  })

  it('gives every genre a fallback pad in its own key', () => {
    const keys = AUDIO_MANIFEST.map(
      (a) => `${a.fallback.root}:${a.fallback.scale}:${a.fallback.wave}`,
    )
    expect(new Set(keys).size).toBe(keys.length)
    for (const a of [...AUDIO_MANIFEST, SYSTEM_AUDIO]) {
      expect(a.fallback.root).toBeGreaterThan(40)
      expect(a.fallback.root).toBeLessThan(400)
    }
  })

  it('finds the audio of the game genres, and the System pad for unknown ones', () => {
    for (const g of GENRES) expect(audioFor(g.genre)).not.toBe(SYSTEM_AUDIO)
    expect(audioFor('something nobody wrote')).toBe(SYSTEM_AUDIO)
  })

  it('has only listed files in public/audio, each credited in docs/AUDIO_CREDITS.md', () => {
    const listed = new Set(AUDIO_MANIFEST.flatMap((a) => Object.values(a.files)))
    for (const file of audioFiles(join(PUBLIC, 'audio'))) {
      expect(listed.has(file), `${file} is not in the audio manifest`).toBe(true)
      expect(CREDITS.includes(`\`${file}\``), `${file} has no line in docs/AUDIO_CREDITS.md`).toBe(
        true,
      )
    }
  })
})
