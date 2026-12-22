import { FATE_STAGES, RARITIES, type LogEntry, type Rarity } from '../engine'

/**
 * What the game tells the AudioManager, and which sound answers it
 * (docs/ART_BIBLE.md, Audio). The engine never plays sound: it writes log
 * entries and changes state, and these pure functions turn that into audio
 * events. The UI adds its own (hover, select, notices, reveals, glitches).
 */

/** Fate pressure stages that make a sound (every stage but None). */
export const FATE_SOUND_STAGES = FATE_STAGES.filter((s) => s !== 'None') as readonly Exclude<
  (typeof FATE_STAGES)[number],
  'None'
>[]
export type FateSoundStage = (typeof FATE_SOUND_STAGES)[number]

export type AudioEvent =
  | { type: 'hover' }
  | { type: 'select' }
  | { type: 'notice' }
  | { type: 'gain' }
  | { type: 'damage' }
  | { type: 'crit' }
  | { type: 'death' }
  | { type: 'rarity'; rarity: Rarity }
  | { type: 'fate'; stage: FateSoundStage }

/** Every synthesized sound in the game. */
export const SOUND_IDS = [
  'hover',
  'select',
  'notice',
  'gain',
  'damage',
  'crit',
  'death',
  'rarity:Uncommon',
  'rarity:Rare',
  'rarity:Epic',
  'rarity:Legendary',
  'rarity:Mythic',
  'rarity:Unwritten',
  'fate:Omens',
  'fate:Correction',
  'fate:Fracture',
  'fate:Severance',
] as const
export type SoundId = (typeof SOUND_IDS)[number]

/** The sound for an event; null when the bible asks for silence (a Common find). */
export function soundFor(event: AudioEvent): SoundId | null {
  switch (event.type) {
    case 'rarity':
      return event.rarity === 'Common' ? null : (`rarity:${event.rarity}` as SoundId)
    case 'fate':
      return `fate:${event.stage}`
    default:
      return event.type
  }
}

/** Sounds that only make sense in reduced form when motion is reduced (glitches, impacts). */
export const SOFTENED: ReadonlySet<SoundId> = new Set<SoundId>([
  'damage',
  'crit',
  'rarity:Mythic',
  'rarity:Unwritten',
  'fate:Omens',
  'fate:Fracture',
  'fate:Severance',
])

const RARITY_RE = new RegExp(`\\[(${RARITIES.join('|')})\\]`)
const GAIN_RE = /\+\d+\.|reaches level \d+|^You learn |^\[EVOLUTION\]|^\[TITLE\]/
const FATE_KINDS: ReadonlySet<LogEntry['kind']> = new Set(['fated', 'destiny'])

/**
 * The sounds of what one action wrote to the log.
 * - `shown`: entries the UI shows as a notification or reveal; those play their own
 *   sound when they appear, so they are skipped here.
 * - `fateLevel`: 0 none ... 3 Fracture, 4 Unwritten (the visual glitch level).
 * At most one of each sound per action, so a long time skip is not a cacophony.
 */
export function eventsFromEntries(
  entries: readonly LogEntry[],
  shown: ReadonlySet<number>,
  fateLevel: number,
): AudioEvent[] {
  const out: AudioEvent[] = []
  const seen = new Set<string>()
  const add = (e: AudioEvent) => {
    const key = soundFor(e) ?? e.type
    if (seen.has(key)) return
    seen.add(key)
    out.push(e)
  }
  for (const e of entries) {
    if (e.text.startsWith('[debug]')) continue
    if (e.kind === 'death') {
      // Death cuts everything: nothing else of this action plays.
      return [{ type: 'death' }]
    }
    if (e.kind === 'combat' || e.kind === 'injury') {
      if (e.text.includes('Critical!')) add({ type: 'crit' })
      else if (/ hits .* for \d+\./.test(e.text)) add({ type: 'damage' })
      continue
    }
    if (FATE_KINDS.has(e.kind) && fateLevel >= 2 && fateLevel <= 3) {
      add({ type: 'fate', stage: 'Correction' })
    }
    if (shown.has(e.seq)) continue
    const m = RARITY_RE.exec(e.text)
    const rarity = m ? (m[1] as Rarity) : null
    if (rarity && rarity !== 'Common') add({ type: 'rarity', rarity })
    else if (GAIN_RE.test(e.text)) add({ type: 'gain' })
  }
  return out
}
