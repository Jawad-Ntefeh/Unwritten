import { createAnthropicProvider } from '../anthropic'
import type { AdapterConfig } from './types'

/** Registry entry point for the Claude adapter (loaded on demand with the SDK). */
export const anthropicText = (config: AdapterConfig) =>
  createAnthropicProvider({
    apiKey: config.apiKey.trim(),
    model: config.values.model ?? '',
    fetch: config.fetch,
  })
