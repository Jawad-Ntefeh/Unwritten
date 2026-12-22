import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { AiError, type TextProvider, type TextRequest } from './types'

/**
 * Story AI adapter for Claude. Runs in the player's browser with the
 * player's own key, so the SDK's browser mode is on: the key is the
 * player's and never part of the build.
 */

/** Models that take server-side refusal fallbacks ("default" routing). */
const FALLBACK_MODELS = new Set(['claude-opus-5-6', 'claude-sonnet-5-6'])
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

export interface AnthropicProviderOptions {
  apiKey: string
  model: string
  /** For tests: replaces the network. */
  fetch?: typeof fetch
}

export function createAnthropicProvider(options: AnthropicProviderOptions): TextProvider {
  const client = new Anthropic({
    // Only the player's key and the public endpoint: never anything from the environment.
    apiKey: options.apiKey,
    authToken: null,
    baseURL: 'https://api.anthropic.com',
    dangerouslyAllowBrowser: true,
    maxRetries: 2,
    timeout: 120_000,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
  const model = options.model
  const fallbacks = FALLBACK_MODELS.has(model)

  return {
    label: `Claude (${model})`,
    async generateText<T>(request: TextRequest<T>): Promise<T> {
      let response
      try {
        response = await client.beta.messages.create(
          {
            model,
            max_tokens: request.maxTokens,
            system: request.system,
            messages: [{ role: 'user', content: request.prompt }],
            output_config: {
              effort: request.effort,
              format: betaZodOutputFormat(request.schema),
            },
            ...(fallbacks ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const } : {}),
          },
          { signal: request.signal },
        )
      } catch (err) {
        throw toAiError(err)
      }
      if (response.stop_reason === 'refusal') {
        throw new AiError('refused', 'The Story AI declined to write this passage.')
      }
      // Check the stop reason before reading: a refused or failed reply can hold cut-off JSON.
      const text = response.content.filter((b) => b.type === 'text').at(-1)?.text
      if (response.stop_reason !== 'end_turn' || !text) {
        throw new AiError(
          'bad-output',
          `The Story AI gave no usable reply (${response.stop_reason ?? 'no stop reason'}).`,
        )
      }
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        throw new AiError('bad-output', 'The Story AI reply was not valid JSON.')
      }
      const checked = request.schema.safeParse(json)
      if (!checked.success) {
        throw new AiError('bad-output', 'The Story AI reply did not match the expected shape.')
      }
      return checked.data
    },
  }
}

function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err
  if (
    err instanceof Anthropic.AuthenticationError ||
    err instanceof Anthropic.PermissionDeniedError
  ) {
    return new AiError('auth', 'The API key was rejected. Check it in the Story AI settings.')
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new AiError('rate-limit', 'Too many requests for now. The story will catch up later.')
  }
  if (err instanceof Anthropic.NotFoundError || err instanceof Anthropic.BadRequestError) {
    return new AiError('unavailable', `The request was not accepted: ${err.message}`)
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new AiError('network', 'Could not reach the Story AI. Check the connection.')
  }
  if (err instanceof Anthropic.APIError) {
    return new AiError('other', `Story AI error ${String(err.status ?? '')}: ${err.message}`)
  }
  return new AiError('other', (err as Error)?.message ?? 'Unknown Story AI error.')
}
