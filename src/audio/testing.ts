/**
 * A stand-in for the Web Audio API in unit tests (Node has none). It records
 * the graph and every scheduled value, so tests can check what was built and
 * where each gain is heading. Test-only.
 */

export class FakeParam {
  value: number
  events: { type: string; value: number; time: number }[] = []
  constructor(value = 0) {
    this.value = value
  }
  private push(type: string, value: number, time: number) {
    if (!Number.isFinite(value) || !Number.isFinite(time)) {
      throw new Error(`${type}: non-finite ${value} at ${time}`)
    }
    if (type === 'exponentialRampToValueAtTime' && value <= 0) {
      throw new Error('exponential ramp to a value <= 0')
    }
    this.events.push({ type, value, time })
    return this
  }
  setValueAtTime(v: number, t: number) {
    return this.push('setValueAtTime', v, t)
  }
  linearRampToValueAtTime(v: number, t: number) {
    return this.push('linearRampToValueAtTime', v, t)
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    return this.push('exponentialRampToValueAtTime', v, t)
  }
  setTargetAtTime(v: number, t: number) {
    return this.push('setTargetAtTime', v, t)
  }
  cancelScheduledValues(t: number) {
    this.events = this.events.filter((e) => e.time < t)
    return this
  }
  /** The value the last scheduled event leads to. */
  get target(): number {
    return this.events.at(-1)?.value ?? this.value
  }
}

export class FakeNode {
  readonly kind: string
  readonly ctx: FakeContext
  outputs: unknown[] = []
  constructor(ctx: FakeContext, kind: string) {
    this.ctx = ctx
    this.kind = kind
    ctx.nodes.push(this)
  }
  connect(dest: unknown) {
    if (dest === undefined || dest === null) throw new Error(`${this.kind}: connect to nothing`)
    this.outputs.push(dest)
    return dest
  }
  disconnect() {
    this.outputs = []
  }
}

class FakeSource extends FakeNode {
  started: number | null = null
  stopped: number | null = null
  onended: (() => void) | null = null
  start(t = 0) {
    if (this.started !== null) throw new Error('started twice')
    this.started = t
  }
  stop(t = 0) {
    this.stopped = t
  }
}

export class FakeContext {
  currentTime = 0
  sampleRate = 8000
  state: 'running' | 'suspended' = 'running'
  nodes: FakeNode[] = []
  destination = new FakeNode(this, 'destination')
  async resume() {
    this.state = 'running'
  }
  createGain() {
    return Object.assign(new FakeNode(this, 'gain'), { gain: new FakeParam(1) })
  }
  createOscillator() {
    return Object.assign(new FakeSource(this, 'oscillator'), {
      type: 'sine',
      frequency: new FakeParam(440),
      detune: new FakeParam(0),
    })
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(this, 'filter'), {
      type: 'lowpass',
      frequency: new FakeParam(350),
      Q: new FakeParam(1),
    })
  }
  createWaveShaper() {
    return Object.assign(new FakeNode(this, 'shaper'), { curve: null as Float32Array | null })
  }
  createBufferSource() {
    return Object.assign(new FakeSource(this, 'buffer'), {
      buffer: null as unknown,
      loop: false,
      playbackRate: new FakeParam(1),
    })
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return {
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (c: number) => data[c]!,
    }
  }
  async decodeAudioData() {
    return this.createBuffer(1, 8, this.sampleRate)
  }
  /** Every node of a kind. */
  all(kind: string): FakeNode[] {
    return this.nodes.filter((n) => n.kind === kind)
  }
}

/** The fake, typed as the real thing for code under test. */
export const fakeContext = () => new FakeContext() as unknown as AudioContext & FakeContext
