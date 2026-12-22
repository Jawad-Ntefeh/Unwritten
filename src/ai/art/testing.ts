import { AiError } from '../types'
import { fromBase64 } from '../providers/image'
import type { ImageProvider, ImageRequest } from './types'

/** A real 1×1 PNG, base64. */
export const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

/** A fake image model for tests: records requests, answers with a tiny PNG. */
export function scriptedImageProvider() {
  const calls: ImageRequest[] = []
  let failNext: AiError | null = null
  const provider: ImageProvider & {
    calls: ImageRequest[]
    failNext(err: AiError): void
  } = {
    label: 'Scripted art',
    calls,
    failNext(err) {
      failNext = err
    },
    async checkModel() {},
    async generateImage(request) {
      calls.push(request)
      if (failNext) {
        const err = failNext
        failNext = null
        throw err
      }
      return fromBase64(TINY_PNG, { provider: 'scripted', model: 'test' })
    },
  }
  return provider
}
