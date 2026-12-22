import type { AudioEvent } from '../../audio/events'
import { RARITIES, rarityAtLeast, type LogEntry, type Rarity } from '../../engine'

/**
 * System notices: the manhwa-style pop-ups ("[TITLE] Earned …") for the
 * moments that matter in what an action just did. Built only from the life
 * log, so they never show anything the log does not.
 */

export interface Notice {
  /** The log entry it comes from. */
  seq: number
  header: string
  /** The message, with its tier tag taken out (the tier is shown after it). */
  body: string
  rarity: Rarity | null
  /** Big moments get a stronger glow. */
  major: boolean
  /**
   * How it is shown (docs/ART_BIBLE.md, Rarity): a top notification, or a
   * centred reveal for Epic and up.
   */
  show: 'notice' | 'reveal'
}

/** At most this many notices per action; the rest stay in the story. */
export const MAX_NOTICES = 4

const RARITY_RE = new RegExp(`\\[(${RARITIES.join('|')})\\]`)
const HEADER_RE = /^\[([A-Z][A-Z ]+)\]\s*(.*)$/s
/** Bracketed log lines that are not worth a pop-up. */
const QUIET_HEADERS = new Set(['ORIGIN'])
const MAJOR_HEADERS = new Set(['DEATH', 'SEVERANCE', 'AWAKENING', 'EVOLUTION', 'INNATE TALENT'])

function rarityOf(text: string): Rarity | null {
  const m = RARITY_RE.exec(text)
  return m ? (m[1] as Rarity) : null
}

function notice(e: LogEntry, header: string, body: string): Notice {
  const rarity = rarityOf(e.text)
  return {
    seq: e.seq,
    header,
    body: rarity
      ? body
          .replace(`[${rarity}]`, '')
          .replace(/\s+([.,;:!?])/g, '$1')
          .replace(/\s{2,}/g, ' ')
          .trim()
      : body,
    rarity,
    major: MAJOR_HEADERS.has(header) || (rarity !== null && rarityAtLeast(rarity, 'Legendary')),
    show: rarity !== null && rarityAtLeast(rarity, 'Epic') ? 'reveal' : 'notice',
  }
}

/**
 * Common and Uncommon finds stay in the log (a plain line, or a line with
 * its tier tag); only big moments of those tiers still pop up.
 */
function worthShowing(n: Notice): boolean {
  if (n.rarity === null || rarityAtLeast(n.rarity, 'Rare')) return true
  return MAJOR_HEADERS.has(n.header)
}

function toNotice(e: LogEntry): Notice | null {
  if (e.text.startsWith('[debug]')) return null
  const m = HEADER_RE.exec(e.text)
  if (m) {
    const header = m[1]!.trim()
    return QUIET_HEADERS.has(header) ? null : notice(e, header, m[2]!.trim())
  }
  switch (e.kind) {
    case 'chapter':
      return notice(e, 'NEW CHAPTER', e.text)
    case 'discovery':
      return notice(e, 'DISCOVERY', e.text)
    case 'skill':
      if (e.text.startsWith('You learn ')) return notice(e, 'SKILL ACQUIRED', e.text)
      if (/ reaches level \d+\.$/.test(e.text)) return notice(e, 'LEVEL UP', e.text)
      return null
    case 'gather': {
      const r = rarityOf(e.text)
      return r && rarityAtLeast(r, 'Rare') ? notice(e, 'RARE FIND', e.text) : null
    }
    default:
      return null
  }
}

/** The notices for the entries one action added, most important kept when trimming. */
export function systemNotices(entries: readonly LogEntry[]): Notice[] {
  const all = entries.flatMap((e) => {
    const n = toNotice(e)
    return n && worthShowing(n) ? [n] : []
  })
  if (all.length <= MAX_NOTICES) return all
  const major = all.filter((n) => n.major)
  const minor = all.filter((n) => !n.major)
  const keep = new Set(
    [...major, ...minor.slice(-Math.max(0, MAX_NOTICES - major.length))]
      .slice(-MAX_NOTICES)
      .map((n) => n.seq),
  )
  return all.filter((n) => keep.has(n.seq))
}

/** The sound of a batch of notifications: the rarest find's stinger, or the System chime. */
export function chimeFor(notices: readonly Notice[]): AudioEvent {
  if (notices.some((n) => n.rarity === 'Rare')) return { type: 'rarity', rarity: 'Rare' }
  if (notices.some((n) => n.rarity === 'Uncommon')) return { type: 'rarity', rarity: 'Uncommon' }
  return { type: 'notice' }
}
