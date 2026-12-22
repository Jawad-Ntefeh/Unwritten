import { useEffect } from 'react'
import { aiEnabled } from '../ai'
import {
  eventsFromEntries,
  joinItems,
  logItems,
  moodOf,
  passageItem,
  type AudioEvent,
  type Mood,
} from '../audio'
import { audioFor } from '../content/audioManifest'
import type { GameState } from '../engine'
import { getAudio, getAudioStore } from './audioStore'
import { getGameStore } from './gameStore'
import { getStoryStore } from './storyStore'
import { fateLevel } from './system/fate/fate'
import { systemNotices } from './system/notices'
import { useReducedMotion } from './theme/display'

/** Gestures that let a browser start sound (touchend and click on phones). */
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const

/** Plays one System sound (choices, notices, reveals, glitches). */
export function sfx(event: AudioEvent): void {
  getAudio().emit(event)
}

/**
 * Connects the game to the AudioManager (docs/ART_BIBLE.md, Audio):
 * - unlocks audio on the player's first click, tap or key (nothing plays before);
 * - sets the world's music and ambience, and the mood (explore, combat, boss, sorrow);
 * - turns what each action wrote to the log into sounds;
 * - reads new story passages aloud when narration is set to auto-read.
 */
export function useGameAudio(inWorld: GameState | null, ending: boolean): void {
  const reduced = useReducedMotion()

  useEffect(() => {
    getAudioStore()
    const unlock = () => getAudio().unlock()
    const opts = { capture: true }
    // Browsers allow sound only after a real gesture, and a finger press (pointerdown)
    // is not one on phones: the tap's end and the click are. Every gesture also
    // resumes audio the browser has suspended (a phone call, a locked screen).
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, opts)
    return () => {
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, opts)
    }
  }, [])

  useEffect(() => getAudio().setReduced(reduced), [reduced])

  const genre = inWorld?.world.genre ?? null
  const mood: Mood = !inWorld ? 'explore' : ending ? 'sorrow' : moodOf(inWorld)
  useEffect(() => {
    getAudio().setScene(genre ? audioFor(genre) : null, mood)
  }, [genre, mood])

  // Leaving the life stops the narration.
  const inGame = inWorld !== null
  useEffect(() => {
    if (!inGame) getAudioStore().getState().stopReading()
  }, [inGame])

  useEffect(() => {
    const game = getGameStore()
    const offGame = game.subscribe((s, prev) => {
      if (s.lastEntries === prev.lastEntries || !s.state || s.lastEntries.length === 0) return
      const shown = new Set(systemNotices(s.lastEntries).map((n) => n.seq))
      const events = eventsFromEntries(s.lastEntries, shown, fateLevel(s.state))
      const audio = getAudioStore().getState()
      if (events.some((e) => e.type === 'death')) audio.stopReading()
      for (const e of events) getAudio().emit(e)
      // Without a Story AI, the log is the story: auto-read its story lines.
      const { mode, auto } = audio.settings.narration
      if (mode !== 'off' && auto && !aiEnabled(getStoryStore().getState().settings)) {
        const item = joinItems(logItems(s.lastEntries))
        if (item) audio.speak(item)
      }
    })
    // With a Story AI, auto-read each new passage as it arrives.
    const offStory = getStoryStore().subscribe((s, prev) => {
      if (s.passages === prev.passages || s.runId !== prev.runId) return
      const newest = s.passages.at(-1)
      if (!newest || prev.passages.some((p) => p.id === newest.id)) return
      const audio = getAudioStore().getState()
      const { mode, auto } = audio.settings.narration
      if (mode === 'off' || !auto) return
      const item = passageItem(newest.id, newest.data.text)
      if (item) audio.speak(item)
    })
    return () => {
      offGame()
      offStory()
    }
  }, [])
}
