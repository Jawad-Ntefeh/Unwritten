import { describe, expect, it } from 'vitest'
import {
  AUDIO_KEY,
  busGain,
  DEFAULT_AUDIO,
  DUCK_LEVEL,
  loadAudioSettings,
  saveAudioSettings,
} from './mixer'

describe('bus volumes', () => {
  const s = {
    ...DEFAULT_AUDIO,
    volumes: { master: 0.9, music: 0.5, ambience: 0.4, system: 0.7, voice: 1 },
  }

  it('sets each bus from its slider', () => {
    expect(busGain(s, 'master', false)).toBe(0.9)
    expect(busGain(s, 'music', false)).toBe(0.5)
    expect(busGain(s, 'ambience', false)).toBe(0.4)
    expect(busGain(s, 'system', false)).toBe(0.7)
    expect(busGain(s, 'voice', false)).toBe(1)
  })

  it('mutes through the master bus only', () => {
    expect(busGain({ ...s, muted: true }, 'master', false)).toBe(0)
    expect(busGain({ ...s, muted: true }, 'music', false)).toBe(0.5)
  })

  it('ducks music and ambience by 60% under narration, and nothing else', () => {
    expect(DUCK_LEVEL).toBe(0.4)
    expect(busGain(s, 'music', true)).toBeCloseTo(0.2)
    expect(busGain(s, 'ambience', true)).toBeCloseTo(0.16)
    expect(busGain(s, 'system', true)).toBe(0.7)
    expect(busGain(s, 'voice', true)).toBe(1)
    expect(busGain(s, 'master', true)).toBe(0.9)
  })
})

describe('audio settings', () => {
  const store = () => {
    const data = new Map<string, string>()
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    }
  }

  it('persist and load back', () => {
    const s = store()
    const changed = {
      ...DEFAULT_AUDIO,
      muted: true,
      narration: { ...DEFAULT_AUDIO.narration, speed: 1.15 },
    }
    saveAudioSettings(s, changed)
    expect(loadAudioSettings(s)).toEqual(changed)
    expect(AUDIO_KEY.startsWith('unwritten')).toBe(true)
  })

  it('fill in missing parts and reject broken ones', () => {
    const s = store()
    s.setItem(AUDIO_KEY, JSON.stringify({ volumes: { music: 0.1 } }))
    expect(loadAudioSettings(s).volumes).toEqual({ ...DEFAULT_AUDIO.volumes, music: 0.1 })
    s.setItem(AUDIO_KEY, JSON.stringify({ volumes: { music: 7 } }))
    expect(loadAudioSettings(s)).toEqual(DEFAULT_AUDIO)
    s.setItem(AUDIO_KEY, '{oops')
    expect(loadAudioSettings(s)).toEqual(DEFAULT_AUDIO)
    expect(loadAudioSettings(null)).toEqual(DEFAULT_AUDIO)
  })
})
