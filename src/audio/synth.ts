import type { SoundId } from './events'

/**
 * The System's sounds, synthesized in code (docs/ART_BIBLE.md, Audio): no
 * audio files, one clean digital character in every world. Each recipe
 * schedules its notes on a Web Audio graph and returns how long it lasts.
 * The noise is from a fixed generator, so every sound is the same each time.
 */

export interface Voice {
  ctx: BaseAudioContext
  /** Where the sound goes (a bus input). */
  out: AudioNode
  /** Start time, in the context's seconds. */
  t: number
  /** Reduced motion: glitches and impacts are softer and plainer. */
  soft: boolean
}

type Wave = OscillatorType

interface ToneOptions {
  freq: number
  /** Glide to this frequency over the note. */
  to?: number
  type?: Wave
  at?: number
  /** Time from the attack's peak to silence. */
  decay: number
  peak: number
  attack?: number
  /** Swell up to the end and stop sharply: a sound played backwards. */
  reverse?: boolean
  detune?: number
  dest?: AudioNode
}

const SILENT = 0.0001

/** One oscillator with an envelope. */
export function tone(v: Voice, o: ToneOptions): void {
  const { ctx } = v
  const start = v.t + (o.at ?? 0)
  const attack = o.attack ?? 0.004
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, start)
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + attack + o.decay)
  if (o.detune) osc.detune.setValueAtTime(o.detune, start)
  const g = gain.gain
  g.setValueAtTime(SILENT, start)
  let end: number
  if (o.reverse) {
    end = start + o.decay
    g.exponentialRampToValueAtTime(o.peak, end)
    g.linearRampToValueAtTime(SILENT, end + 0.015)
  } else {
    g.linearRampToValueAtTime(o.peak, start + attack)
    end = start + attack + o.decay
    g.exponentialRampToValueAtTime(SILENT, end)
  }
  osc.connect(gain)
  gain.connect(o.dest ?? v.out)
  osc.start(start)
  osc.stop(end + 0.05)
}

interface NoiseOptions {
  at?: number
  decay: number
  peak: number
  attack?: number
  reverse?: boolean
  filter?: { type: BiquadFilterType; freq: number; to?: number; q?: number }
  /** Bit-crushed (staircase wave shaper). Plain when the sound is soft. */
  crush?: number
  dest?: AudioNode
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()

/** One second of white noise from a fixed generator. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx)
  if (buf) return buf
  buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let seed = 0x9e3779b9
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed / 0x80000000 - 1
  }
  noiseBuffers.set(ctx, buf)
  return buf
}

/** A staircase curve: the signal quantized to a few levels (a bit-crusher). */
export function crusher(ctx: BaseAudioContext, levels: number): WaveShaperNode {
  const shaper = ctx.createWaveShaper()
  const n = 1024
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1
    curve[i] = Math.round(x * levels) / levels
  }
  shaper.curve = curve
  return shaper
}

/** A burst of filtered noise with an envelope. */
export function noise(v: Voice, o: NoiseOptions): void {
  const { ctx } = v
  const start = v.t + (o.at ?? 0)
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  src.loop = true
  const gain = ctx.createGain()
  const g = gain.gain
  g.setValueAtTime(SILENT, start)
  let end: number
  if (o.reverse) {
    end = start + o.decay
    g.exponentialRampToValueAtTime(o.peak, end)
    g.linearRampToValueAtTime(SILENT, end + 0.015)
  } else {
    const attack = o.attack ?? 0.002
    g.linearRampToValueAtTime(o.peak, start + attack)
    end = start + attack + o.decay
    g.exponentialRampToValueAtTime(SILENT, end)
  }
  let node: AudioNode = src
  if (o.filter) {
    const f = ctx.createBiquadFilter()
    f.type = o.filter.type
    f.frequency.setValueAtTime(o.filter.freq, start)
    if (o.filter.to) f.frequency.exponentialRampToValueAtTime(o.filter.to, end)
    f.Q.setValueAtTime(o.filter.q ?? 1, start)
    node.connect(f)
    node = f
  }
  if (o.crush && !v.soft) {
    const c = crusher(ctx, o.crush)
    node.connect(c)
    node = c
  }
  node.connect(gain)
  gain.connect(o.dest ?? v.out)
  src.start(start)
  src.stop(end + 0.05)
}

/** A bell: a sine with two inharmonic partials. */
function bell(v: Voice, freq: number, at: number, decay: number, peak: number, dest?: AudioNode) {
  tone(v, { freq, at, decay, peak, dest })
  tone(v, { freq: freq * 2.76, at, decay: decay * 0.5, peak: peak * 0.3, dest })
  tone(v, { freq: freq * 5.4, at, decay: decay * 0.25, peak: peak * 0.12, dest })
}

/** A glassy note: sine plus a soft triangle an octave up. */
function glass(v: Voice, freq: number, at: number, decay: number, peak: number) {
  tone(v, { freq, at, decay, peak })
  tone(v, { freq: freq * 2, type: 'triangle', at, decay: decay * 0.6, peak: peak * 0.25 })
}

/** Softer impacts and glitches with reduced motion. */
const k = (v: Voice) => (v.soft ? 0.45 : 1)

const RECIPES: Readonly<Record<SoundId, (v: Voice) => number>> = {
  // Choices.
  hover: (v) => {
    tone(v, { freq: 2600, decay: 0.012, peak: 0.025 })
    return 0.03
  },
  select: (v) => {
    tone(v, { freq: 1700, to: 900, type: 'triangle', decay: 0.045, peak: 0.12 })
    noise(v, { decay: 0.008, peak: 0.05, filter: { type: 'highpass', freq: 4000 } })
    return 0.06
  },
  // System notification: two-note glassy chime.
  notice: (v) => {
    glass(v, 1318.5, 0, 0.55, 0.09)
    glass(v, 1975.5, 0.09, 0.7, 0.08)
    return 0.85
  },
  // Stat or skill gain: a quick rising blip.
  gain: (v) => {
    tone(v, { freq: 520, to: 1040, type: 'square', decay: 0.09, peak: 0.035 })
    tone(v, { freq: 1040, to: 2080, decay: 0.08, peak: 0.04, at: 0.02 })
    return 0.12
  },
  // Damage: a low thud.
  damage: (v) => {
    tone(v, { freq: 120, to: 42, decay: 0.2, peak: 0.45 * k(v) })
    noise(v, { decay: 0.07, peak: 0.12 * k(v), filter: { type: 'lowpass', freq: 400 } })
    return 0.25
  },
  // Critical hit: the thud and a short high crack.
  crit: (v) => {
    RECIPES.damage(v)
    noise(v, {
      at: 0.012,
      decay: 0.035,
      peak: 0.22 * k(v),
      filter: { type: 'highpass', freq: 3200 },
    })
    tone(v, { freq: 3400, to: 2200, type: 'square', at: 0.012, decay: 0.025, peak: 0.05 * k(v) })
    return 0.25
  },
  // Death: one long low tone fading over 3s (the manager cuts everything first).
  death: (v) => {
    tone(v, { freq: 55, decay: 3, peak: 0.32, attack: 0.08 })
    tone(v, { freq: 82.4, type: 'triangle', decay: 2.6, peak: 0.08, attack: 0.08 })
    return 3.1
  },

  // Rarity stingers. Common has none.
  'rarity:Uncommon': (v) => {
    tone(v, { freq: 1900, decay: 0.03, peak: 0.05 })
    tone(v, { freq: 2850, decay: 0.02, peak: 0.015, at: 0.005 })
    return 0.05
  },
  // Rare: brighter than a notification.
  'rarity:Rare': (v) => {
    glass(v, 1568, 0, 0.75, 0.11)
    glass(v, 2349.3, 0.08, 0.9, 0.1)
    tone(v, { freq: 4698.6, at: 0.08, decay: 0.4, peak: 0.02 })
    return 1
  },
  // Epic: a rising three-note arpeggio with a shimmer tail.
  'rarity:Epic': (v) => {
    glass(v, 1046.5, 0, 0.5, 0.1)
    glass(v, 1318.5, 0.11, 0.5, 0.1)
    glass(v, 1568, 0.22, 0.9, 0.11)
    for (const [i, f] of [3136, 3951, 4699, 6272].entries()) {
      tone(v, { freq: f, at: 0.3 + i * 0.06, decay: 1.1 - i * 0.15, peak: 0.022, detune: i * 7 })
    }
    return 1.5
  },
  // Legendary: a swelling pad and a bright bell as the gold rays open.
  'rarity:Legendary': (v) => {
    const { ctx } = v
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(700, v.t)
    lp.frequency.exponentialRampToValueAtTime(2600, v.t + 0.6)
    lp.connect(v.out)
    for (const f of [220, 277.2, 329.6, 440]) {
      tone(v, { freq: f, type: 'sawtooth', attack: 0.6, decay: 1.9, peak: 0.03, dest: lp })
      tone(v, {
        freq: f,
        type: 'sawtooth',
        attack: 0.6,
        decay: 1.9,
        peak: 0.02,
        detune: 9,
        dest: lp,
      })
    }
    bell(v, 1760, 0.5, 1.8, 0.14)
    bell(v, 2637, 0.56, 1.4, 0.05)
    return 2.6
  },
  // Mythic: a deep impact, a reversed swell, then a ringing chord.
  'rarity:Mythic': (v) => {
    tone(v, { freq: 70, to: 28, decay: 0.7, peak: 0.6 * k(v) })
    noise(v, { decay: 0.3, peak: 0.25 * k(v), filter: { type: 'lowpass', freq: 600 } })
    noise(v, {
      at: 0.45,
      decay: 0.95,
      peak: 0.08,
      reverse: true,
      filter: { type: 'bandpass', freq: 500, to: 5000, q: 0.8 },
    })
    for (const f of [293.7, 349.2, 440, 587.3]) {
      tone(v, { freq: f, type: 'sawtooth', at: 0.45, decay: 0.95, peak: 0.02, reverse: true })
    }
    for (const f of [587.3, 698.5, 880, 1174.7]) bell(v, f, 1.42, 2, 0.06)
    return 3.5
  },
  // Unwritten: (the manager drops all audio for a beat) a bit-crushed reversed chime.
  'rarity:Unwritten': (v) => {
    const { ctx } = v
    const dest = ctx.createGain()
    if (!v.soft) {
      const c = crusher(ctx, 6)
      c.connect(v.out)
      dest.connect(c)
    } else dest.connect(v.out)
    for (const f of [1318.5, 1975.5, 2637]) {
      tone(v, { freq: f, decay: 0.7, peak: 0.08, reverse: true, dest })
    }
    tone(v, { freq: 659.3, type: 'square', at: 0.72, decay: 0.25, peak: 0.04, dest })
    return 1.1
  },

  // Fate pressure.
  'fate:Omens': (v) => {
    noise(v, {
      decay: 0.11,
      peak: 0.04 * k(v),
      filter: { type: 'bandpass', freq: 3000, q: 1.5 },
      crush: 4,
    })
    return 0.13
  },
  'fate:Correction': (v) => {
    for (const [f, p] of [
      [98, 0.12],
      [103.8, 0.1],
      [138.6, 0.05],
    ] as const) {
      tone(v, { freq: f, attack: 0.3, decay: 0.7, peak: p })
    }
    return 1.05
  },
  'fate:Fracture': (v) => {
    noise(v, {
      decay: 0.32,
      peak: 0.16 * k(v),
      filter: { type: 'bandpass', freq: 400, to: 3200, q: 2 },
      crush: 3,
    })
    return 0.36
  },
  // Severance: (the manager silences the world) glass crack, then a deep sub-boom.
  'fate:Severance': (v) => {
    for (const at of [0.4, 0.43, 0.47]) {
      noise(v, { at, decay: 0.05, peak: 0.22 * k(v), filter: { type: 'highpass', freq: 2500 } })
    }
    for (const f of [3100, 4270, 5210]) tone(v, { freq: f, at: 0.4, decay: 0.5, peak: 0.03 })
    tone(v, { freq: 48, to: 24, at: 0.55, decay: v.soft ? 0.9 : 1.6, peak: 0.7 * k(v) })
    return 2.2
  },
}

/** Schedules a sound; returns how long it lasts, in seconds. */
export function playSound(id: SoundId, v: Voice): number {
  return RECIPES[id](v)
}

export const RECIPE_IDS = Object.keys(RECIPES) as SoundId[]
