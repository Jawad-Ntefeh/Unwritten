import type { LogEntry } from '../engine'

/**
 * What narration may read (docs/ART_BIBLE.md, Audio, Narration): story text
 * only, never System windows, numbers or menus. A NarrationItem can only be
 * made by the builders below, which drop every System line, so nothing else
 * can reach a voice.
 */

declare const story: unique symbol

export interface NarrationItem {
  /** Stable id: the cache key of an AI voice recording, and the play button's key. */
  readonly id: string
  readonly text: string
  readonly [story]: true
}

/** Log kinds that tell the story (the rest are System bookkeeping). */
const STORY_KINDS: ReadonlySet<LogEntry['kind']> = new Set<LogEntry['kind']>([
  'birth',
  'scene',
  'daily',
  'event',
  'fated',
  'chapter',
  'travel',
  'discovery',
  'npc',
  'death',
])

/** Bracketed System labels and tags: [STATUS], [TITLE], [Rare], [COMBO: …]. */
const SYSTEM_MARK = /\[[^\]]*\]/
/** A templated line with numbers is a System line (damage, stats, times, dates). */
const DIGIT = /\d/

/** True when a text is System text that narration must never read. */
export function isSystemText(text: string): boolean {
  return SYSTEM_MARK.test(text) || text.trim() === ''
}

function item(id: string, text: string): NarrationItem {
  return { id, text: text.trim().replace(/\s+/g, ' ') } as NarrationItem
}

/** The narratable lines of the life log (the story as the game tells it without a Story AI). */
export function logItems(entries: readonly LogEntry[]): NarrationItem[] {
  const out: NarrationItem[] = []
  for (const e of entries) {
    if (!STORY_KINDS.has(e.kind) || e.text.startsWith('[debug]')) continue
    // A death is told as a sentence, without its [DEATH] label.
    const text = e.kind === 'death' ? e.text.replace(/^\[DEATH\]\s*/, '') : e.text
    if (isSystemText(text)) continue
    // Dates, hours and counts are System figures: their sentences are left out
    // ("You are born in Ashmere. Day 30 of Thaw, Year 1012." reads the first).
    const words = text
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => !DIGIT.test(sentence))
      .join(' ')
      .trim()
    if (words) out.push(item(`log:${e.seq}`, words))
  }
  return out
}

/** A Story AI passage (prose; numbers written in it are part of the story). */
export function passageItem(id: string, text: string): NarrationItem | null {
  return isSystemText(text) ? null : item(`passage:${id}`, text)
}

/** The ending of a life: its title and text (the epitaph stays on the page). */
export function endingItem(runId: string, title: string, text: string): NarrationItem | null {
  if (isSystemText(text)) return null
  const head = isSystemText(title) ? '' : `${title.trim().replace(/[.!?]?$/, '.')} `
  return item(`ending:${runId}`, `${head}${text}`)
}

/** Several log lines read as one passage. */
export function joinItems(items: readonly NarrationItem[]): NarrationItem | null {
  if (items.length === 0) return null
  const id = items.length === 1 ? items[0]!.id : `${items[0]!.id}..${items.at(-1)!.id}`
  return item(id, items.map((i) => i.text).join(' '))
}
