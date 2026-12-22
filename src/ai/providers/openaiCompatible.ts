import { z } from 'zod'
import { AiError, type TextProvider, type TextRequest } from '../types'
import type { ImageProvider, ImageRequest } from '../art/types'
import { getJson, postJson } from './http'
import { fromBase64, fromUrl } from './image'
import { checkReply, schemaInstruction } from './json'

/**
 * One adapter for every API that speaks the OpenAI shape: OpenAI itself,
 * Cloudflare's /ai/v1, and any custom endpoint (OpenRouter, Together, Groq,
 * local tools...). Text uses chat completions, pictures use image generations.
 */

export type JsonMode = 'json_object' | 'json_schema' | 'off'

export interface CompatibleTextOptions {
  /** e.g. https://api.openai.com/v1 (no trailing slash needed). */
  baseUrl: string
  model: string
  apiKey: string
  fetch: typeof fetch
  service: string
  jsonMode: JsonMode
  /** OpenAI's newer models want max_completion_tokens; most others take max_tokens. */
  tokenField: 'max_tokens' | 'max_completion_tokens'
  extraHeaders?: Record<string, string>
}

const ChatReplySchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: z.string().nullish(),
          refusal: z.string().nullish(),
        }),
      }),
    )
    .min(1),
})

export function trimBase(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

function authHeaders(apiKey: string, extra?: Record<string, string>): Record<string, string> {
  const key = apiKey.trim()
  return { ...(key ? { authorization: `Bearer ${key}` } : {}), ...extra }
}

export function createCompatibleTextProvider(options: CompatibleTextOptions): TextProvider {
  const base = trimBase(options.baseUrl)
  return {
    label: `${options.service} (${options.model})`,
    async generateText<T>(request: TextRequest<T>): Promise<T> {
      const responseFormat =
        options.jsonMode === 'json_object'
          ? { response_format: { type: 'json_object' } }
          : options.jsonMode === 'json_schema'
            ? {
                response_format: {
                  type: 'json_schema',
                  json_schema: {
                    name: 'reply',
                    schema: z.toJSONSchema(request.schema as z.ZodType),
                  },
                },
              }
            : {}
      const { json } = await postJson(
        `${base}/chat/completions`,
        authHeaders(options.apiKey, options.extraHeaders),
        {
          model: options.model,
          messages: [
            { role: 'system', content: schemaInstruction(request as TextRequest<unknown>) },
            { role: 'user', content: request.prompt },
          ],
          [options.tokenField]: request.maxTokens,
          ...responseFormat,
        },
        { fetch: options.fetch, service: options.service, signal: request.signal },
      )
      const parsed = ChatReplySchema.safeParse(json)
      if (!parsed.success) throw new AiError('bad-output', 'The Story AI gave no usable reply.')
      const choice = parsed.data.choices[0]!
      if (choice.message.refusal || choice.finish_reason === 'content_filter') {
        throw new AiError('refused', 'The Story AI declined to write this passage.')
      }
      if (choice.finish_reason === 'length') {
        throw new AiError('bad-output', 'The Story AI reply was cut off (length).')
      }
      if (!choice.message.content) throw new AiError('bad-output', 'The Story AI reply was empty.')
      return checkReply(choice.message.content, request)
    },
  }
}

export interface CompatibleImageOptions {
  baseUrl: string
  model: string
  apiKey: string
  fetch: typeof fetch
  service: string
  /** Registry id, kept with each picture. */
  providerId: string
  /** Picture sizes to ask for. */
  sizes: Readonly<Record<ImageRequest['aspect'], string>>
  /** Extra fields for the request body (quality, output format...). */
  extraBody?: Record<string, unknown>
  /** A free request that checks the key and model (GET <base>/models/<model>). */
  checkWithModelLookup: boolean
  /** Fetch for downloading a picture link (no key is sent). Defaults to fetch. */
  download?: typeof fetch
}

const ImageReplySchema = z.object({
  data: z.array(z.object({ b64_json: z.string().nullish(), url: z.string().nullish() })).min(1),
})

export function createCompatibleImageProvider(options: CompatibleImageOptions): ImageProvider {
  const base = trimBase(options.baseUrl)
  const meta = { provider: options.providerId, model: options.model }
  return {
    label: `${options.service} (${options.model})`,
    async checkModel() {
      const headers = authHeaders(options.apiKey)
      const http = { fetch: options.fetch, service: options.service }
      if (options.checkWithModelLookup) {
        await getJson(`${base}/models/${encodeURIComponent(options.model)}`, headers, http)
      } else {
        await getJson(`${base}/models`, headers, http)
      }
    },
    async generateImage(request: ImageRequest) {
      const { json } = await postJson(
        `${base}/images/generations`,
        authHeaders(options.apiKey),
        {
          model: options.model,
          prompt: request.prompt,
          n: 1,
          size: options.sizes[request.aspect],
          ...options.extraBody,
        },
        { fetch: options.fetch, service: options.service, signal: request.signal },
      )
      const parsed = ImageReplySchema.safeParse(json)
      const first = parsed.success ? parsed.data.data[0] : undefined
      if (first?.b64_json) return fromBase64(first.b64_json, meta)
      // A link is downloaded without the key: such links are pre-signed.
      if (first?.url)
        return fromUrl(first.url, options.download ?? options.fetch, meta, request.signal)
      throw new AiError('bad-output', 'The art service sent no picture.')
    },
  }
}
