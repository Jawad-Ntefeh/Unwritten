import { z } from 'zod'
import { AiError, type TextProvider, type TextRequest } from '../types'
import type { ImageProvider, ImageRequest } from '../art/types'
import { getJson, postJson, type HttpOptions } from './http'
import { fromBase64 } from './image'
import { checkReply, schemaInstruction } from './json'

/** Google Gemini (generateContent), for text and pictures, called from the browser. */

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'

const PartSchema = z.object({
  text: z.string().optional(),
  thought: z.boolean().optional(),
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
type Reply = z.infer<typeof ReplySchema>

export interface GeminiOptions {
  apiKey: string
  model: string
  fetch: typeof fetch
}

const modelUrl = (model: string) => `${GEMINI_BASE}/models/${encodeURIComponent(model)}`

function readReply(json: unknown, what: 'text' | 'picture'): Reply {
  const parsed = ReplySchema.safeParse(json)
  if (!parsed.success) throw new AiError('bad-output', `Gemini sent no ${what}.`)
  const reason = parsed.data.promptFeedback?.blockReason
  if (reason) throw new AiError('refused', `Gemini refused the request (${reason}).`)
  return parsed.data
}

const REFUSALS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY'])

async function check(options: GeminiOptions) {
  await getJson(
    modelUrl(options.model),
    { 'x-goog-api-key': options.apiKey },
    { fetch: options.fetch, service: 'Gemini' },
  )
}

export function createGeminiTextProvider(options: GeminiOptions): TextProvider {
  return {
    label: `Gemini (${options.model})`,
    async generateText<T>(request: TextRequest<T>): Promise<T> {
      const http: HttpOptions = { fetch: options.fetch, service: 'Gemini', signal: request.signal }
      const { json } = await postJson(
        `${modelUrl(options.model)}:generateContent`,
        { 'x-goog-api-key': options.apiKey },
        {
          systemInstruction: {
            parts: [{ text: schemaInstruction(request as TextRequest<unknown>) }],
          },
          contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: request.maxTokens,
          },
        },
        http,
      )
      const candidate = readReply(json, 'text').candidates?.[0]
      const reason = candidate?.finishReason
      if (reason && REFUSALS.has(reason)) {
        throw new AiError('refused', 'The Story AI declined to write this passage.')
      }
      if (reason === 'MAX_TOKENS') {
        throw new AiError('bad-output', 'The Story AI reply was cut off (length).')
      }
      const text = (candidate?.content?.parts ?? [])
        .filter((p) => p.text && !p.thought)
        .map((p) => p.text)
        .join('')
      if (!text) throw new AiError('bad-output', 'The Story AI reply was empty.')
      return checkReply(text, request)
    },
  }
}

/** Gemini image models take these ratios directly (docs/ART_BIBLE.md, Formats). */
const RATIOS = { wide: '16:9', tall: '2:3', square: '1:1', icon: '1:1' } as const

export function createGeminiImageProvider(options: GeminiOptions): ImageProvider {
  const meta = { provider: 'gemini', model: options.model }
  return {
    label: `Gemini (${options.model})`,
    // Gemini image models keep a face steady when shown the last portrait.
    referenceImages: true,
    checkModel: () => check(options),
    async generateImage(request: ImageRequest) {
      const reference = request.reference
        ? [
            {
              inlineData: { mimeType: request.reference.mimeType, data: request.reference.base64 },
            },
            {
              text: 'Reference: the latest portrait of the same person. Keep their face and look.',
            },
          ]
        : []
      const { json } = await postJson(
        `${modelUrl(options.model)}:generateContent`,
        { 'x-goog-api-key': options.apiKey },
        {
          contents: [{ role: 'user', parts: [...reference, { text: request.prompt }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: RATIOS[request.format] },
          },
        },
        { fetch: options.fetch, service: 'Gemini', signal: request.signal },
      )
      const candidate = readReply(json, 'picture').candidates?.[0]
      const image = candidate?.content?.parts?.find((p) => p.inlineData)?.inlineData
      if (!image) {
        const reason = candidate?.finishReason
        if (reason && reason !== 'STOP') {
          throw new AiError('refused', `The picture was refused (${reason}).`)
        }
        throw new AiError('bad-output', 'The art service sent no picture.')
      }
      return fromBase64(image.data, meta)
    },
  }
}
