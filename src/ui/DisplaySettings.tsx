import { SystemWindow } from './system/SystemWindow'
import c from './system/controls.module.css'
import { TEXT_SCALE_LABELS, TEXT_SCALES, useDisplay, type DisplaySettings } from './theme/display'

/**
 * [DISPLAY] window: text size and reduced motion (docs/ART_BIBLE.md,
 * Motion and Rules). Saved in this browser; no effect on the game.
 */
export function DisplaySettingsWindow() {
  const textScale = useDisplay((s) => s.textScale)
  const reducedMotion = useDisplay((s) => s.reducedMotion)
  const update = useDisplay((s) => s.update)
  return (
    <SystemWindow title="DISPLAY">
      <label className={c.field}>
        Text size
        <select
          value={String(textScale)}
          onChange={(e) =>
            update({ textScale: Number(e.target.value) as DisplaySettings['textScale'] })
          }
        >
          {TEXT_SCALES.map((s) => (
            <option key={s} value={String(s)}>
              {TEXT_SCALE_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className={c.check}>
        <input
          type="checkbox"
          checked={reducedMotion}
          onChange={(e) => update({ reducedMotion: e.target.checked })}
        />
        Reduce motion (no slides, pulses or glitches; still markers instead)
      </label>
      <p className={c.note}>Your device’s own reduced-motion setting is always followed as well.</p>
    </SystemWindow>
  )
}
