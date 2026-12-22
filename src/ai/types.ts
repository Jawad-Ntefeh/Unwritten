import type { z } from 'zod'

/**
 * Story AI contracts. The AI only ever writes text: every reply is JSON,
 * checked against a Zod schema, and nothing it returns reaches the engine.
 */

export const STORY_TONES = ['Standard', 'Grim'] as const
export type StoryTone = (typeof STORY_TONES)[number]

export type AiEffort = 'low' | 'medium' | 'high'

export interface TextRequest<T> {
  /** Fixed instructions (rules, tone, the World Bible). */
  system: string
  /** The facts for this request and what to write. */
  prompt: string
  /** Shape of the reply. Keep it plain: objects, arrays and strings. */
  schema: z.ZodType<T>
  maxTokens: number
  effort: AiEffort
  signal?: AbortSignal
}

/** A text model behind one adapter. Swappable; the game never needs one. */
export interface TextProvider {
  /** Shown in the UI, e.g. "Claude (claude-opus-5-6)". */
  readonly label: string
  generateText<T>(request: TextRequest<T>): Promise<T>
}

export type AiErrorKind =
  'auth' | 'rate-limit' | 'network' | 'refused' | 'bad-output' | 'unavailable' | 'other'

/** Any failure of a Story AI request. The game falls back to templated text. */
export class AiError extends Error {
  readonly kind: AiErrorKind
  constructor(kind: AiErrorKind, message: string) {
    super(message)
    this.name = 'AiError'
    this.kind = kind
  }
}
