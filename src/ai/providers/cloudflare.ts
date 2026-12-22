import { z } from 'zod'
import { AiError, type TextProvider } from '../types'
import type { ImageProvider, ImageRequest } from '../art/types'
import { ART_FORMATS } from '../art/style'
import { getJson, request, type HttpOptions } from './http'
import { fromBase64, fromBinary } from './image'
import { createCompatibleTextProvider } from './openaiCompatible'

/**
 * Cloudflare Workers AI through its REST API. Text uses the
 * OpenAI-compatible chat completions endpoint; pictures use /ai/run/<model>,
 * whose shape depends on the model:
 * - FLUX.1 schnell, Leonardo Lucid Origin: JSON in, JSON { image: base64 } out;
 * - Leonardo Phoenix: JSON in, the JPEG bytes out;
 * - FLUX.2 models: multipart form in, JSON { image: base64 } out.
 * The REST API does not answer calls from web pages, so this provider is
 * used through the player's relay (docs/RELAY_SETUP.md).
 */

export const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4'

export interface CloudflareOptions {
  accountId: string
  apiToken: string
  model: string
  fetch: typeof fetch
}

const accountUrl = (accountId: string) =>
  `${CLOUDFLARE_API}/accounts/${encodeURIComponent(accountId.trim())}`

/** Models are named like @cf/vendor/name; the @ and slashes stay as they are in the path. */
const modelPath = (model: string) =>
  model
    .trim()
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/^%40/, '@'))
    .join('/')

const auth = (token: string) => ({ authorization: `Bearer ${token.trim()}` })

export function createCloudflareTextProvider(options: CloudflareOptions): TextProvider {
  return createCompatibleTextProvider({
    baseUrl: `${accountUrl(options.accountId)}/ai/v1`,
    model: options.model,
    apiKey: options.apiToken,
    fetch: options.fetch,
    service: 'Cloudflare',
    jsonMode: 'off',
    tokenField: 'max_tokens',
  })
}

/** Workers AI image models take any size in steps of 64; the bible's sizes fit. */
const SIZES = ART_FORMATS

/** Stable Diffusion models take a separate negative prompt; FLUX and the others do not. */
export const takesNegative = (model: string) => /stable-diffusion|dreamshaper/.test(model)

const RunReplySchema = z.object({
  result: z.object({ image: z.string().min(1) }),
})

const SearchReplySchema = z.object({
  result: z.array(z.object({ name: z.string() })),
})

/** FLUX.2 models take a multipart form; the others take JSON. */
export const takesMultipart = (model: string) => /\/flux-2-/.test(model)

export function createCloudflareImageProvider(options: CloudflareOptions): ImageProvider {
  const meta = { provider: 'cloudflare', model: options.model.trim() }
  return {
    label: `Cloudflare (${options.model})`,
    negativePrompt: takesNegative(options.model),
    async checkModel() {
      // Free: looks the model up in the account's catalogue (also checks the token).
      const url =
        `${accountUrl(options.accountId)}/ai/models/search?search=` +
        encodeURIComponent(options.model.trim())
      const json = await getJson(url, auth(options.apiToken), {
        fetch: options.fetch,
        service: 'Cloudflare',
      })
      const parsed = SearchReplySchema.safeParse(json)
      if (!parsed.success || !parsed.data.result.some((m) => m.name === options.model.trim())) {
        throw new AiError('unavailable', `Cloudflare has no model named ${options.model.trim()}.`)
      }
    },
    async generateImage(req: ImageRequest) {
      const size = SIZES[req.format]
      const url = `${accountUrl(options.accountId)}/ai/run/${modelPath(options.model)}`
      const http: HttpOptions = { fetch: options.fetch, service: 'Cloudflare', signal: req.signal }
      let init: RequestInit
      if (takesMultipart(options.model)) {
        const form = new FormData()
        form.append('prompt', req.prompt)
        form.append('width', String(size.width))
        form.append('height', String(size.height))
        init = { method: 'POST', headers: auth(options.apiToken), body: form }
      } else {
        // FLUX.1 schnell has a fixed size and ignores width and height.
        const body = /flux-1-schnell/.test(options.model)
          ? { prompt: req.prompt.slice(0, 2048), steps: 4 }
          : {
              prompt: req.prompt,
              ...size,
              ...(req.negativePrompt && takesNegative(options.model)
                ? { negative_prompt: req.negativePrompt }
                : {}),
            }
        init = {
          method: 'POST',
          headers: { ...auth(options.apiToken), 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }
      }
      const { res, json } = await request(url, init, http)
      if (json === null) return fromBinary(await res.arrayBuffer(), meta)
      const parsed = RunReplySchema.safeParse(json)
      if (!parsed.success) throw new AiError('bad-output', 'The art service sent no picture.')
      return fromBase64(parsed.data.result.image, meta)
    },
  }
}
