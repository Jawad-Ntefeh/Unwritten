import { useState } from 'react'
import { eventFor, MOODS, SOUND_IDS, type Mood } from '../audio'
import { AUDIO_MANIFEST } from '../content/audioManifest'
import { getAudio } from '../ui/audioStore'
import styles from './DebugPanel.module.css'

/**
 * Plays every System sound, and any genre's music and ambience
 * (docs/ART_BIBLE.md, Audio). Sound only; the life and its save are never touched.
 */
export function SoundBoard() {
  const [genre, setGenre] = useState<string>(AUDIO_MANIFEST[0]!.genre)
  const [mood, setMood] = useState<Mood>('explore')
  const audio = getAudio()
  const play = (g: string, m: Mood) => {
    setGenre(g)
    setMood(m)
    audio.unlock()
    audio.setScene(AUDIO_MANIFEST.find((a) => a.genre === g) ?? null, m)
  }
  return (
    <details className={styles.section}>
      <summary>Sound board (sound only)</summary>
      <p className={styles.note}>System sounds (the real game plays the same ones):</p>
      <div className={styles.buttons}>
        {SOUND_IDS.map((id) => (
          <button
            key={id}
            className={styles.button}
            onClick={() => {
              audio.unlock()
              audio.emit(eventFor(id))
            }}
          >
            {id}
          </button>
        ))}
      </div>
      <p className={styles.note}>
        Music and ambience: genre, then track type. A missing file plays the synthesized pad in the
        genre's key. Leaving this panel, the life's own music returns on the next action.
      </p>
      <div className={styles.buttons}>
        <select
          className={styles.button}
          value={genre}
          onChange={(e) => play(e.target.value, mood)}
          aria-label="Genre"
        >
          {AUDIO_MANIFEST.map((a) => (
            <option key={a.genre} value={a.genre}>
              {a.genre}
            </option>
          ))}
        </select>
        {MOODS.map((m) => (
          <button
            key={m}
            className={styles.button}
            aria-pressed={mood === m}
            onClick={() => play(genre, m)}
          >
            {m}
          </button>
        ))}
        <button className={styles.button} onClick={() => audio.setScene(null, 'explore')}>
          Stop music
        </button>
      </div>
    </details>
  )
}
