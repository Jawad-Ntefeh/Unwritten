/**
 * Keys never appear in messages, logs or error reports. Every error that
 * leaves an adapter passes through here with the key it was made with.
 */

const HIDDEN = '[hidden]'

/** Common key shapes, hidden even when the exact key is unknown (e.g. echoed in part). */
const KEY_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_\-*.]{8,}/g,
  /\bsk_[A-Za-z0-9]{16,}/g,
  /\bAIza[A-Za-z0-9_-]{20,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=*-]{8,}/gi,
  /([?&](?:key|api_key|token)=)[^&\s]+/gi,
]

export function redact(text: string, secrets: readonly string[] = []): string {
  let out = text
  for (const secret of secrets) {
    const s = secret.trim()
    if (s.length >= 4) out = out.split(s).join(HIDDEN)
  }
  for (const pattern of KEY_PATTERNS) {
    out = out.replace(pattern, (match, prefix?: string) =>
      typeof prefix === 'string' && match.startsWith(prefix) ? `${prefix}${HIDDEN}` : HIDDEN,
    )
  }
  return out
}
