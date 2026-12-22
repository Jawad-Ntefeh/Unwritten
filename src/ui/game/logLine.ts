import { RARITIES, type Rarity } from '../../engine'

/**
 * Splits a log line into parts for display (docs/ART_BIBLE.md, Rarity):
 * - a leading System header, "[COMBAT]", shown as a label;
 * - "Name [Tier]": the name in its tier colour; Common stays a plain log
 *   line (its tag dropped), Uncommon and up keep a tier tag with pips.
 * The words themselves are never changed.
 */
export type LogPart =
  | { kind: 'text'; text: string }
  | { kind: 'header'; text: string }
  | { kind: 'name'; text: string; rarity: Rarity }
  | { kind: 'tier'; rarity: Rarity }

const HEADER_RE = /^\[([A-Z][A-Z' ]+)\]\s*/
// "Name [Tier]": up to four capitalised words (with of/the/'s) before the tag.
const TAG_RE = new RegExp(
  `((?:[A-Z][\\w'’-]*)(?:\\s+(?:of|the|[A-Z][\\w'’-]*)){0,3})?\\s?\\[(${RARITIES.join('|')})\\]`,
  'g',
)

export function logParts(line: string): LogPart[] {
  const parts: LogPart[] = []
  let rest = line
  const header = HEADER_RE.exec(rest)
  if (header) {
    parts.push({ kind: 'header', text: `[${header[1]}]` })
    rest = rest.slice(header[0].length)
  }
  let last = 0
  for (const m of rest.matchAll(TAG_RE)) {
    const rarity = m[2] as Rarity
    const before = rest.slice(last, m.index)
    if (before) parts.push({ kind: 'text', text: before })
    if (m[1]) parts.push({ kind: 'name', text: m[1], rarity })
    if (rarity !== 'Common') {
      if (m[1]) parts.push({ kind: 'text', text: ' ' })
      parts.push({ kind: 'tier', rarity })
    }
    last = m.index + m[0].length
  }
  const tail = rest.slice(last)
  if (tail) parts.push({ kind: 'text', text: tail })
  return parts
}
