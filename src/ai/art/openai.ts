import { z } from 'zod'
import { AiError } from '../types'
import { checkImage, getJson, postJson, type FetchLike } from './http'
import type { ImageProvider, ImageRequest } from './types'

const ReplySchema = z.object({
  data: z.array(z.object({ b64_json: z.string() })).min(1),
})

const SIZES = { portrait: '1024x1536', landscape: '1536x1024' } as const

/**
 * OpenAI GPT Image adapter (images/generations), called straight from the
 * browser with the player's own key.
 */
export function createOpenAiImageProvider(options: {
  apiKey: string
  model: string
  fetch?: FetchLike
}): ImageProvider {
  const fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis)
  return {
    label: `OpenAI (${options.model})`,
    async checkModel() {
      await getJson(
        fetchFn,
        `https://api.openai.com/v1/models/${encodeURIComponent(options.model)}`,
        { authorization: `Bearer ${options.apiKey}` },
      )
    },
    async generateImage(request: ImageRequest) {
      const json = await postJson(
        fetchFn,
        'https://api.openai.com/v1/images/generations',
        { authorization: `Bearer ${options.apiKey}` },
        {
          model: options.model,
          prompt: request.prompt,
          n: 1,
          size: SIZES[request.aspect],
          quality: 'medium',
          output_format: 'jpeg',
          output_compression: 85,
        },
        request.signal,
      )
      const parsed = ReplySchema.safeParse(json)
      if (!parsed.success) throw new AiError('bad-output', 'The art service sent no picture.')
      return checkImage(parsed.data.data[0]!.b64_json)
    },
  }
}
