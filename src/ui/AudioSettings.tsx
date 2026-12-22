import { BUSES, NARRATION_SPEEDS, type Bus } from '../audio'
import { useAudio } from './audioStore'
import { SlotSettingsWindow } from './SlotSettings'
import { SystemWindow } from './system/SystemWindow'
import c from './system/controls.module.css'

const BUS_LABEL: Readonly<Record<Bus, string>> = {
  master: 'Master',
  music: 'Music',
  ambience: 'Ambience',
  system: 'System',
  voice: 'Voice',
}

/**
 * [AUDIO] window (docs/ART_BIBLE.md, Audio, Controls): a slider per bus,
 * mute, and narration. Saved in this browser.
 */
export function AudioSettingsWindow() {
  const settings = useAudio((s) => s.settings)
  const setVolume = useAudio((s) => s.setVolume)
  const toggleMute = useAudio((s) => s.toggleMute)
  const updateNarration = useAudio((s) => s.updateNarration)
  const browserVoices = useAudio((s) => s.browserVoices)
  const canSpeak = useAudio((s) => s.canSpeak)
  const narration = settings.narration
  return (
    <SystemWindow title="AUDIO">
      {BUSES.map((bus) => (
        <label key={bus} className={c.slider}>
          <span>{BUS_LABEL[bus]}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(settings.volumes[bus] * 100)}
            onChange={(e) => setVolume(bus, Number(e.target.value) / 100)}
            aria-valuetext={`${Math.round(settings.volumes[bus] * 100)}%`}
          />
          <span className={c.num}>{Math.round(settings.volumes[bus] * 100)}</span>
        </label>
      ))}
      <label className={c.check}>
        <input type="checkbox" checked={settings.muted} onChange={toggleMute} />
        Mute all sound
      </label>
      <h3 className={c.heading}>Narration</h3>
      <p className={c.note}>
        Reads the story aloud: story text only, never System windows, numbers or menus.
      </p>
      <div className={c.row}>
        <label className={c.field}>
          Voice
          <select
            value={narration.mode}
            onChange={(e) => updateNarration({ mode: e.target.value as typeof narration.mode })}
          >
            <option value="off">Off</option>
            <option value="browser">Browser voice (free)</option>
            <option value="ai">AI voice (Voice AI below)</option>
          </select>
        </label>
        <label className={c.field}>
          Reading
          <select
            value={narration.auto ? 'auto' : 'press'}
            disabled={narration.mode === 'off'}
            onChange={(e) => updateNarration({ auto: e.target.value === 'auto' })}
          >
            <option value="press">Press to read (a play button by each passage)</option>
            <option value="auto">Read each new passage</option>
          </select>
        </label>
        <label className={c.field}>
          Speed
          <select
            value={String(narration.speed)}
            disabled={narration.mode === 'off'}
            onChange={(e) => updateNarration({ speed: Number(e.target.value) })}
          >
            {NARRATION_SPEEDS.map((s) => (
              <option key={s} value={String(s)}>
                {s === 1 ? 'Normal' : `${s}×`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {narration.mode === 'browser' &&
        (!canSpeak ? (
          <p className={c.error}>
            This browser cannot read aloud. Try the AI voice, or another browser.
          </p>
        ) : browserVoices.length === 0 ? (
          <p className={c.note}>
            This device has not offered any voices yet; its default voice is used. On some phones,
            voices appear after a speech or language pack is installed in the system settings.
          </p>
        ) : (
          <label className={c.field}>
            Browser voice
            <select
              value={narration.browserVoice}
              onChange={(e) => updateNarration({ browserVoice: e.target.value })}
            >
              <option value="">Device default</option>
              {browserVoices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </label>
        ))}
      <p className={c.note}>
        Music and ambience dip while a passage is read. Reduced motion (in [DISPLAY]) also softens
        glitch and impact sounds.
      </p>
    </SystemWindow>
  )
}

/** [VOICE AI] window: the Voice AI slot, built from the provider registry like the others. */
export function VoiceSettingsWindow() {
  const voice = useAudio((s) => s.voice)
  const updateVoice = useAudio((s) => s.updateVoice)
  const testVoice = useAudio((s) => s.testVoice)
  const error = useAudio((s) => s.narrator.error)
  const mode = useAudio((s) => s.settings.narration.mode)
  return (
    <SlotSettingsWindow
      slot="voice"
      title="VOICE AI"
      settings={voice}
      update={updateVoice}
      testConnection={testVoice}
      noneLabel="None"
      error={mode === 'ai' ? error : null}
      note="Used when narration is set to AI voice. Each passage is recorded once and kept for the rest of the life, so it is paid for once; recordings are deleted when the life is closed. The connection test is free for OpenAI and ElevenLabs (a custom endpoint records one word)."
    />
  )
}
