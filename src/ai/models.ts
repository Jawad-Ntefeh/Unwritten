/** Claude models offered for the Story AI; the first is the default. */
export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-6', label: 'Claude Opus 5.6 (best writing)' },
  { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6 (faster, cheaper)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
] as const
export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0].id
