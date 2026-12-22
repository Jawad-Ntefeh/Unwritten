import { z } from 'zod'
import { AiError } from '../types'
import { checkImage, getJson, postJson, type FetchLike } from './http'
import type { ImageProvider, ImageRequest } from './types'

const PartSchema = z.object({
  text: z.string().optional(),
  inlineData: z.object({ mimeType: z.string(), data: z.string() }).optional(),
})

const ReplySchema = z.object({
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z.object({ parts: z.array(PartSchema).optional() }).optional(),
      }),
    )
    .optional(),
})

const RATIOS = { portrait: '3:4', landscape: '16:9' } as const

/**
 * Google Gemini image adapter (generateContent with an image reply), called
 * straight from the browser with the player's own key.
 */
export function createGoogleImageProvider(options: {
  apiKey: string
  model: string
  fetch?: FetchLike
}): ImageProvider {
  const fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis)
  return {
    label: `Google (${options.model})`,
    async checkModel() {
      await getJson(
        fetchFn,
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(options.model)}`,
        { 'x-goog-api-key': options.apiKey },
      )
    },
    async generateImage(request: ImageRequest) {
      const model = encodeURIComponent(options.model)
      const json = await postJson(
        fetchFn,
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { 'x-goog-api-key': options.apiKey },
        {
          contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: RATIOS[request.aspect] },
          },
        },
        request.signal,
      )
      const parsed = ReplySchema.safeParse(json)
      if (!parsed.success) throw new AiError('bad-output', 'The art service sent no picture.')
      const reply = parsed.data
      if (reply.promptFeedback?.blockReason) {
        throw new AiError(
          'refused',
          `The picture was refused (${reply.promptFeedback.blockReason}).`,
        )
      }
      const candidate = reply.candidates?.[0]
      const image = candidate?.content?.parts?.find((p) => p.inlineData)?.inlineData
      if (!image) {
        const reason = candidate?.finishReason
        if (reason && reason !== 'STOP') {
          throw new AiError('refused', `The picture was refused (${reason}).`)
        }
        throw new AiError('bad-output', 'The art service sent no picture.')
      }
      return checkImage(image.data)
    },
  }
}
