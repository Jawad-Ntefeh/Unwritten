import type { GenreAudio } from '../content/audioManifest'
import { soundFor, SOFTENED, type AudioEvent, type SoundId } from './events'
import { BUSES, busGain, DEFAULT_AUDIO, type AudioSettings, type Bus } from './mixer'
import { MusicPlayer, type Loader, type Mood } from './music'
import { playSound } from './synth'

/**
 * The one AudioManager (docs/ART_BIBLE.md, Audio). It owns the Web Audio
 * graph:
 *
 *   sound -> bus input (cut) -> bus level (volume, ducking) -> master -> speakers
 *
 * Each bus has an input gain, used to cut a bus to silence (death, the
 * Unwritten beat, Severance), and a level gain set from the player's volume
 * sliders. Nothing exists, and nothing plays, until the player's first click
 * or tap unlocks it: browsers forbid sound before that, and so does the bible.
 */

interface BusNodes {
  input: GainNode
  level: GainNode
}

export interface AudioManagerDeps {
  /** Makes the AudioContext; null when the browser has no Web Audio. */
  createContext: () => AudioContext | null
  /** Fetches and decodes a music file (by path under the site's base URL). */
  loader?: (ctx: AudioContext) => Loader
}

/** The same sound again within this many seconds is skipped (hover spam). */
const REPEAT_GAP = 0.04
/** At most this many System sounds at once; the rest are skipped. */
const MAX_VOICES = 10
/** Seconds of silence before the Unwritten chime. */
export const UNWRITTEN_BEAT = 0.5
/** Severance: when the world (music and ambience) starts to come back, and how long it takes. */
export const SEVERANCE_RETURN = 3.2
/** Death: music returns (the sorrow track) after the long tone. */
export const DEATH_RETURN = 3.4

export class AudioManager {
  private ctx: AudioContext | null = null
  private buses: Record<Bus, BusNodes> | null = null
  private music: MusicPlayer | null = null
  private settings: AudioSettings = DEFAULT_AUDIO
  private ducked = false
  private reduced = false
  private lastPlayed = new Map<SoundId, number>()
  private voices = 0
  private scene: { audio: GenreAudio | null; mood: Mood } = { audio: null, mood: 'explore' }
  private listeners = new Set<() => void>()
  /** The level each bus is set to (where its gain is heading). */
  private levels = new Map<Bus, number>()
  private readonly deps: AudioManagerDeps

  constructor(deps: AudioManagerDeps) {
    this.deps = deps
  }

  /** True once the first click or tap has started the audio. */
  get unlocked(): boolean {
    return this.ctx !== null
  }

  /** The AudioContext, once unlocked (narration plays its audio through it). */
  get context(): AudioContext | null {
    return this.ctx
  }

  /** The gain a bus's level node has now (for tests and the debug panel). */
  level(bus: Bus): number | null {
    return this.levels.get(bus) ?? null
  }

  /** Where Voice AI narration plays: the Voice bus. */
  get voiceInput(): AudioNode | null {
    return this.buses?.voice.input ?? null
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Called on the player's first click, tap or key. Safe to call again. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const ctx = this.deps.createContext()
    if (!ctx) return
    this.ctx = ctx
    const master = ctx.createGain()
    master.connect(ctx.destination)
    const nodes = {} as Record<Bus, BusNodes>
    for (const bus of BUSES) {
      if (bus === 'master') {
        nodes.master = { input: master, level: master }
        continue
      }
      const input = ctx.createGain()
      const level = ctx.createGain()
      input.connect(level)
      level.connect(master)
      nodes[bus] = { input, level }
    }
    this.buses = nodes
    this.applyLevels(0)
    const loader = this.deps.loader?.(ctx) ?? (async () => null)
    this.music = new MusicPlayer(ctx, nodes.music.input, nodes.ambience.input, loader)
    this.music.setScene(this.scene.audio, this.scene.mood)
    if (ctx.state === 'suspended') void ctx.resume()
    for (const fn of this.listeners) fn()
  }

  setSettings(settings: AudioSettings): void {
    this.settings = settings
    this.applyLevels(0.05)
  }

  /** Narration is speaking: music and ambience duck by about 60%. */
  setDucked(ducked: boolean): void {
    if (ducked === this.ducked) return
    this.ducked = ducked
    this.applyLevels(0.4)
  }

  /** Reduced motion also softens glitch and impact sounds. */
  setReduced(reduced: boolean): void {
    this.reduced = reduced
  }

  /** The world on screen and its mood; music and ambience follow (nothing plays until unlocked). */
  setScene(audio: GenreAudio | null, mood: Mood): void {
    this.scene = { audio, mood }
    this.music?.setScene(audio, mood)
  }

  /** Plays the sound of an event, with the cuts and silences some of them need. */
  emit(event: AudioEvent): SoundId | null {
    const id = soundFor(event)
    if (!id || !this.ctx || !this.buses) return null
    const now = this.ctx.currentTime
    const last = this.lastPlayed.get(id)
    if (last !== undefined && now - last < REPEAT_GAP) return null
    if (this.voices >= MAX_VOICES && id !== 'death') return null
    this.lastPlayed.set(id, now)

    const soft = this.reduced && SOFTENED.has(id)
    const system = this.buses.system
    let out: AudioNode = system.input
    let at = now
    if (id === 'death') {
      // All audio cuts; then one long low tone; then the sorrow music returns.
      this.cut(['music', 'ambience', 'system', 'voice'], now, DEATH_RETURN)
      out = system.level
      at = now + 0.15
    } else if (id === 'rarity:Unwritten') {
      // Everything drops out for a beat, then the chime.
      this.cut(['music', 'ambience', 'system', 'voice'], now, UNWRITTEN_BEAT)
      out = system.level
      at = now + UNWRITTEN_BEAT
    } else if (id === 'fate:Severance') {
      // Silence, glass crack, sub-boom, a second of silence, then the world returns.
      this.cut(['music', 'ambience', 'system', 'voice'], now, SEVERANCE_RETURN)
      out = system.level
    }
    const length = playSound(id, { ctx: this.ctx, out, t: at, soft })
    this.voices++
    setTimeout(() => (this.voices = Math.max(0, this.voices - 1)), (at - now + length) * 1000)
    return id
  }

  /**
   * Silences bus inputs now. They come back after `seconds`: the world
   * (music, ambience) over 2 seconds, the rest at once.
   */
  private cut(buses: Bus[], now: number, seconds: number): void {
    if (!this.buses) return
    for (const bus of buses) {
      const g = this.buses[bus].input.gain
      g.cancelScheduledValues(now)
      g.setValueAtTime(g.value, now)
      g.linearRampToValueAtTime(0, now + 0.03)
      g.setValueAtTime(0, now + seconds)
      const back = bus === 'music' || bus === 'ambience' ? 2 : 0.1
      g.linearRampToValueAtTime(1, now + seconds + back)
    }
  }

  /** Sets every level gain from the settings, gliding over `seconds`. */
  private applyLevels(seconds: number): void {
    if (!this.ctx || !this.buses) return
    const now = this.ctx.currentTime
    for (const bus of BUSES) {
      const g = this.buses[bus].level.gain
      const value = busGain(this.settings, bus, this.ducked)
      this.levels.set(bus, value)
      g.cancelScheduledValues(now)
      g.setValueAtTime(seconds > 0 ? g.value : value, now)
      if (seconds > 0) g.linearRampToValueAtTime(value, now + seconds)
    }
  }
}
