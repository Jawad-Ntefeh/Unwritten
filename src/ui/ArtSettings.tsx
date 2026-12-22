import { useArt } from './artStore'
import { SlotSettingsWindow } from './SlotSettings'

/**
 * [ART AI] window: the Art AI slot. Optional: without it the game shows
 * empty frames. Every picture uses the one style in docs/ART_BIBLE.md.
 */
export function ArtSettingsWindow() {
  const settings = useArt((s) => s.settings)
  const status = useArt((s) => s.status)
  const error = useArt((s) => s.error)
  const updateSettings = useArt((s) => s.updateSettings)
  const testConnection = useArt((s) => s.testConnection)
  return (
    <SlotSettingsWindow
      slot="art"
      title="ART AI"
      settings={settings}
      update={updateSettings}
      testConnection={testConnection}
      noneLabel="None (no pictures)"
      error={status === 'error' ? error : null}
      note="Pictures are made only at key moments: the world when a life begins, a portrait in each chapter of life, the moment fate breaks (if it ever does), and a last portrait for the Book of Lives (at most 8 per life). All of them share one webtoon style, lit in the colours of the world. Each picture is billed to your account; the connection test is free."
    />
  )
}
