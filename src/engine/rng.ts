import { cyrb128 } from './hash'

/**
 * Seeded pseudo-random number generation.
 *
 * Algorithm: sfc32 (Small Fast Counting, 128-bit state), seeded by cyrb128.
 * Every random draw in game logic goes through a named stream so that, for
 * example, extra combat rolls never shift loot or destiny results.
 */

/** Four unsigned 32-bit integers. Plain data, so it can be saved as JSON. */
export type RngState = [number, number, number, number]

const UINT32 = 4294967296

/** Every stream the engine may use. Add a name here before using a new stream. */
export const STREAM_NAMES = [
  'world',
  'birth',
  'character',
  'skills',
  'events',
  'skip',
  'combat',
  'loot',
  'gather',
  'craft',
  'destiny',
  'npc',
  'debug',
  'origin',
  'aging',
] as const
export type StreamName = (typeof STREAM_NAMES)[number]
export type RngStates = Partial<Record<StreamName, RngState>>

export interface WeightedEntry<T> {
  value: T
  weight: number
}

export class Rng {
  private a: number
  private b: number
  private c: number
  private d: number

  constructor(state: RngState) {
    this.a = state[0] >>> 0
    this.b = state[1] >>> 0
    this.c = state[2] >>> 0
    this.d = state[3] >>> 0
  }

  /** Creates a generator from any string seed. */
  static fromSeed(seed: string): Rng {
    const rng = new Rng(cyrb128(seed))
    // Discard early outputs so similar seeds diverge fully.
    for (let i = 0; i < 15; i++) rng.nextUint32()
    return rng
  }

  getState(): RngState {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0]
  }

  /** Uniform integer in [0, 2^32). */
  nextUint32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0
    this.d = (this.d + 1) | 0
    this.a = this.b ^ (this.b >>> 9)
    this.b = (this.c + (this.c << 3)) | 0
    this.c = (this.c << 21) | (this.c >>> 11)
    this.c = (this.c + t) | 0
    return t >>> 0
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.nextUint32() / UINT32
  }

  /** Uniform integer in [min, max], both inclusive. Unbiased (rejection sampling). */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError(`Rng.int: invalid range [${min}, ${max}]`)
    }
    const range = max - min + 1
    if (range > UINT32) throw new RangeError('Rng.int: range too large')
    const limit = UINT32 - (UINT32 % range)
    let x = this.nextUint32()
    while (x >= limit) x = this.nextUint32()
    return min + (x % range)
  }

  /** Uniform float in [min, max). */
  float(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  /** True with probability p (clamped to [0, 1]). Always consumes exactly one draw. */
  chance(p: number): boolean {
    return this.next() < p
  }

  /** One element chosen uniformly. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('Rng.pick: empty list')
    return items[this.int(0, items.length - 1)] as T
  }

  /** One value chosen with probability proportional to its weight. Zero weights never win. */
  weighted<T>(entries: readonly WeightedEntry<T>[]): T {
    let total = 0
    for (const e of entries) {
      if (!(e.weight >= 0) || !Number.isFinite(e.weight)) {
        throw new RangeError('Rng.weighted: weights must be finite and >= 0')
      }
      total += e.weight
    }
    if (total <= 0) throw new RangeError('Rng.weighted: total weight must be > 0')
    let r = this.next() * total
    for (const e of entries) {
      if (e.weight === 0) continue
      if (r < e.weight) return e.value
      r -= e.weight
    }
    // Floating-point leftovers: return the last entry with weight.
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i] as WeightedEntry<T>
      if (e.weight > 0) return e.value
    }
    throw new RangeError('Rng.weighted: unreachable')
  }

  /** A shuffled copy (Fisher-Yates). The input is not modified. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i)
      const tmp = out[i] as T
      out[i] = out[j] as T
      out[j] = tmp
    }
    return out
  }
}

/** Initial state of a named stream for a run seed. */
export function streamInitialState(seed: string, stream: StreamName): RngState {
  return Rng.fromSeed(`${seed}\u0000${stream}`).getState()
}

/**
 * Working set of named streams for one engine step. Streams are created
 * lazily; snapshot() returns the states to store back into the game state.
 */
export class RngStreams {
  private readonly live = new Map<StreamName, Rng>()
  private readonly seed: string
  private readonly saved: RngStates

  constructor(seed: string, saved: RngStates = {}) {
    this.seed = seed
    this.saved = saved
  }

  get(name: StreamName): Rng {
    let rng = this.live.get(name)
    if (!rng) {
      rng = new Rng(this.saved[name] ?? streamInitialState(this.seed, name))
      this.live.set(name, rng)
    }
    return rng
  }

  snapshot(): RngStates {
    const out: RngStates = { ...this.saved }
    for (const [name, rng] of this.live) out[name] = rng.getState()
    return out
  }
}
