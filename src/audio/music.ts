import type { FallbackSound, GenreAudio, Scale, TrackType } from '../content/audioManifest'
import { noiseBuffer } from './synth'

/**
 * Music and ambience (docs/ART_BIBLE.md, Audio): one ambience loop and one
 * music track per mood, crossfaded over 2 seconds. A genre's files are
 * fetched only when a world of that genre is on screen; a missing file is
 * replaced by the genre's synthesized pad or noise bed.
 */

export const MOODS = ['explore', 'combat', 'boss', 'sorrow'] as const
export type Mood = (typeof MOODS)[number]

/** Seconds of crossfade between track types. */
export const CROSSFADE = 2

/** Fetches and decodes one file; null when it is missing or cannot be played. */
export type Loader = (path: string) => Promise<AudioBuffer | null>

interface Playing {
  gain: GainNode
  stop(at: number): void
}

const STEPS: Readonly<Record<Scale, readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  diminished: [0, 2, 3, 5, 6, 8, 9, 11],
}

/** Semitones of a stacked-thirds chord on a scale degree, wrapping by octaves. */
export function chord(scale: Scale, degree: number, notes = 3): number[] {
  const steps = STEPS[scale]
  const out: number[] = []
  for (let i = 0; i < notes; i++) {
    const idx = degree + i * 2
    out.push(steps[idx % steps.length]! + 12 * Math.floor(idx / steps.length))
  }
  return out
}

/** How each mood's pad is voiced. */
const MOOD_PAD: Readonly<
  Record<
    Mood | 'explore-2',
    { degree: number; octave: number; cutoff: number; pulse: number; scale?: Scale }
  >
> = {
  explore: { degree: 0, octave: 0, cutoff: 900, pulse: 0 },
  'explore-2': { degree: 3, octave: 0, cutoff: 1000, pulse: 0 },
  combat: { degree: 0, octave: -1, cutoff: 1700, pulse: 2.2 },
  boss: { degree: 5, octave: -1, cutoff: 1300, pulse: 1.4 },
  sorrow: { degree: 0, octave: 0, cutoff: 550, pulse: 0, scale: 'minor' },
}

const hz = (root: number, semitones: number) => root * Math.pow(2, semitones / 12)

function lfo(ctx: BaseAudioContext, rate: number, depth: number, target: AudioParam) {
  const osc = ctx.createOscillator()
  const amount = ctx.createGain()
  osc.frequency.value = rate
  amount.gain.value = depth
  osc.connect(amount)
  amount.connect(target)
  return osc
}

/** The synthesized music: a slow chord pad in the genre's key, with a pulse for fights. */
export function padTrack(
  ctx: BaseAudioContext,
  out: AudioNode,
  fb: FallbackSound,
  voicing: keyof typeof MOOD_PAD,
): Playing {
  const v = MOOD_PAD[voicing]
  const gain = ctx.createGain()
  gain.gain.value = 0
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = v.cutoff
  lp.Q.value = 0.7
  const body = ctx.createGain()
  body.gain.value = 0.05
  lp.connect(body)
  body.connect(gain)
  gain.connect(out)
  const sources: OscillatorNode[] = []
  const root = hz(fb.root, 12 * v.octave)
  for (const semi of chord(v.scale ?? fb.scale, v.degree, 4)) {
    for (const detune of [-6, 6]) {
      const osc = ctx.createOscillator()
      osc.type = fb.wave
      osc.frequency.value = hz(root, semi + 12)
      osc.detune.value = detune
      osc.connect(lp)
      sources.push(osc)
    }
  }
  // A slow breath on the filter, so the pad moves.
  sources.push(lfo(ctx, 0.07, v.cutoff * 0.3, lp.frequency))
  if (v.pulse > 0) {
    // Fights: a low root pulsing under the chord.
    const bass = ctx.createOscillator()
    bass.type = 'triangle'
    bass.frequency.value = root / 2
    const throb = ctx.createGain()
    throb.gain.value = 0.06
    bass.connect(throb)
    throb.connect(gain)
    sources.push(bass, lfo(ctx, v.pulse, 0.06, throb.gain))
  }
  for (const s of sources) s.start()
  return {
    gain,
    stop: (at) => {
      for (const s of sources) s.stop(at)
    },
  }
}

/** The synthesized ambience: a filtered noise bed that drifts like wind, plus a hum. */
export function bedTrack(ctx: BaseAudioContext, out: AudioNode, fb: FallbackSound): Playing {
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(out)
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = fb.bed.freq
  bp.Q.value = fb.bed.q
  const level = ctx.createGain()
  level.gain.value = 0.05
  src.connect(bp)
  bp.connect(level)
  level.connect(gain)
  const sources: AudioScheduledSourceNode[] = [src, lfo(ctx, 0.05, fb.bed.freq * 0.4, bp.frequency)]
  if (fb.bed.hum) {
    const hum = ctx.createOscillator()
    hum.frequency.value = fb.bed.hum
    const hg = ctx.createGain()
    hg.gain.value = 0.02
    hum.connect(hg)
    hg.connect(gain)
    sources.push(hum)
  }
  for (const s of sources) s.start()
  return {
    gain,
    stop: (at) => {
      for (const s of sources) s.stop(at)
    },
  }
}

function bufferTrack(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer): Playing {
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(out)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  src.connect(gain)
  src.start()
  return { gain, stop: (at) => src.stop(at) }
}

function fade(ctx: BaseAudioContext, p: Playing, to: number, seconds = CROSSFADE) {
  const now = ctx.currentTime
  const g = p.gain.gain
  g.cancelScheduledValues(now)
  g.setValueAtTime(g.value, now)
  g.linearRampToValueAtTime(to, now + seconds)
}

/** Which file a mood plays. The two exploration tracks take turns. */
export function trackFor(mood: Mood, exploreTurn: number): TrackType {
  if (mood === 'explore') return exploreTurn % 2 === 0 ? 'explore-1' : 'explore-2'
  return mood
}

export class MusicPlayer {
  private audio: GenreAudio | null = null
  private mood: Mood | null = null
  private exploreTurn = 0
  private music: Playing | null = null
  private ambience: Playing | null = null
  /** Bumped on every change, so a slow download never starts a track that is no longer wanted. */
  private token = 0
  private readonly ctx: BaseAudioContext
  private readonly musicOut: AudioNode
  private readonly ambienceOut: AudioNode
  private readonly load: Loader

  constructor(ctx: BaseAudioContext, musicOut: AudioNode, ambienceOut: AudioNode, load: Loader) {
    this.ctx = ctx
    this.musicOut = musicOut
    this.ambienceOut = ambienceOut
    this.load = load
  }

  /** What is playing now, for tests and the debug panel. */
  get current(): { genre: string | null; mood: Mood | null } {
    return { genre: this.audio?.genre ?? null, mood: this.mood }
  }

  /** Sets the world's genre and the mood; only what changed is faded. Null stops everything. */
  setScene(audio: GenreAudio | null, mood: Mood): void {
    if (audio?.genre !== this.audio?.genre) {
      this.token++
      this.audio = audio
      this.mood = null
      this.exploreTurn = 0
      this.ambience = this.swap(this.ambience, null)
      if (audio) void this.start('ambience', 'ambience', this.token)
    }
    if (!audio) {
      this.music = this.swap(this.music, null)
      this.mood = null
      return
    }
    if (mood === this.mood) return
    if (mood === 'explore' && this.mood !== null) this.exploreTurn++
    this.mood = mood
    this.token++
    void this.start('music', trackFor(mood, this.exploreTurn), this.token)
  }

  stop(): void {
    this.setScene(null, 'explore')
  }

  /** Fades out the old track and fades in the new one. */
  private swap(old: Playing | null, next: Playing | null): Playing | null {
    if (old) {
      fade(this.ctx, old, 0)
      old.stop(this.ctx.currentTime + CROSSFADE + 0.1)
    }
    if (next) fade(this.ctx, next, 1)
    return next
  }

  private async start(slot: 'music' | 'ambience', type: TrackType, token: number) {
    const audio = this.audio
    if (!audio) return
    const path = audio.files[type]
    const buffer = path ? await this.load(path) : null
    // Something else was asked for while the file downloaded.
    if (slot === 'music' ? token !== this.token : audio !== this.audio) return
    let track: Playing
    if (slot === 'ambience') {
      track = buffer
        ? bufferTrack(this.ctx, this.ambienceOut, buffer)
        : bedTrack(this.ctx, this.ambienceOut, audio.fallback)
      this.ambience = this.swap(this.ambience, track)
    } else {
      track = buffer
        ? bufferTrack(this.ctx, this.musicOut, buffer)
        : padTrack(
            this.ctx,
            this.musicOut,
            audio.fallback,
            type === 'explore-1' ? 'explore' : type === 'ambience' ? 'explore' : type,
          )
      this.music = this.swap(this.music, track)
    }
  }
}
