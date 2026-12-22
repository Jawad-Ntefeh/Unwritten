import { z } from 'zod'

/**
 * The buses and their volumes (docs/ART_BIBLE.md, Audio). Pure numbers: the
 * AudioManager applies them to its gain nodes.
 */

export const BUSES = ['master', 'music', 'ambience', 'system', 'voice'] as const
export type Bus = (typeof BUSES)[number]

/** While narration speaks, music and ambience play at 40% (ducked by 60%). */
export const DUCK_LEVEL = 0.4
/** Buses that duck under narration. */
export const DUCKED_BUSES: ReadonlySet<Bus> = new Set(['music', 'ambience'])

export const NARRATION_MODES = ['off', 'browser', 'ai'] as const
export type NarrationMode = (typeof NARRATION_MODES)[number]
export const NARRATION_SPEEDS = [0.8, 0.9, 1, 1.15, 1.3] as const

const Volume = z.number().min(0).max(1)

export const AudioSettingsSchema = z.object({
  volumes: z.object({
    master: Volume,
    music: Volume,
    ambience: Volume,
    system: Volume,
    voice: Volume,
  }),
  muted: z.boolean(),
  narration: z.object({
    mode: z.enum(NARRATION_MODES),
    /** true: read each new passage; false: a play button by each passage. */
    auto: z.boolean(),
    speed: z.number().min(0.5).max(2),
    /** The browser voice's name; '' = the device's default voice. */
    browserVoice: z.string(),
  }),
})
export type AudioSettings = z.infer<typeof AudioSettingsSchema>

export const DEFAULT_AUDIO: AudioSettings = {
  volumes: { master: 0.8, music: 0.6, ambience: 0.6, system: 0.8, voice: 1 },
  muted: false,
  narration: { mode: 'off', auto: false, speed: 1, browserVoice: '' },
}

/** localStorage name; 'unwritten'-prefixed like every storage name of the game. */
export const AUDIO_KEY = 'unwritten.audio'

/** Reads saved audio settings; anything missing or broken falls back to the defaults. */
export function loadAudioSettings(storage: Pick<Storage, 'getItem'> | null): AudioSettings {
  try {
    const text = storage?.getItem(AUDIO_KEY)
    if (!text) return DEFAULT_AUDIO
    const raw = JSON.parse(text) as Partial<AudioSettings>
    const merged = {
      ...DEFAULT_AUDIO,
      ...raw,
      volumes: { ...DEFAULT_AUDIO.volumes, ...raw.volumes },
      narration: { ...DEFAULT_AUDIO.narration, ...raw.narration },
    }
    const parsed = AudioSettingsSchema.safeParse(merged)
    return parsed.success ? parsed.data : DEFAULT_AUDIO
  } catch {
    return DEFAULT_AUDIO
  }
}

export function saveAudioSettings(
  storage: Pick<Storage, 'setItem'> | null,
  settings: AudioSettings,
): void {
  try {
    storage?.setItem(AUDIO_KEY, JSON.stringify(settings))
  } catch {
    // Private mode or full storage: the settings last for this visit.
  }
}

/**
 * The gain a bus's level node should have. Master carries the mute; music
 * and ambience duck while narration speaks.
 */
export function busGain(settings: AudioSettings, bus: Bus, ducked: boolean): number {
  if (bus === 'master') return settings.muted ? 0 : settings.volumes.master
  const v = settings.volumes[bus]
  return ducked && DUCKED_BUSES.has(bus) ? v * DUCK_LEVEL : v
}
