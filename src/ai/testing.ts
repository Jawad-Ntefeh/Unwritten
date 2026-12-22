import type { z } from 'zod'
import { AiError, type TextProvider, type TextRequest } from './types'

/** A fake Story AI for tests: answers each request from a function of its schema keys. */
export interface ScriptedProvider extends TextProvider {
  calls: TextRequest<unknown>[]
  failNext(error: Error): void
}

export function scriptedProvider(
  answer: (keys: string[], request: TextRequest<unknown>) => unknown = defaultAnswer,
): ScriptedProvider {
  const calls: TextRequest<unknown>[] = []
  let failure: Error | null = null
  return {
    label: 'Scripted',
    calls,
    failNext(error) {
      failure = error
    },
    async generateText<T>(request: TextRequest<T>): Promise<T> {
      calls.push(request as TextRequest<unknown>)
      if (failure) {
        const err = failure
        failure = null
        throw err
      }
      const keys = Object.keys((request.schema as unknown as z.ZodObject).shape ?? {})
      const reply = request.schema.safeParse(answer(keys, request as TextRequest<unknown>))
      if (!reply.success) throw new AiError('bad-output', 'scripted reply did not parse')
      return reply.data
    },
  }
}

function defaultAnswer(keys: string[]): unknown {
  if (keys.includes('premise')) {
    return {
      premise: 'A world of ash.',
      history: 'Long ago.',
      voice: 'Spare.',
      regions: [],
      factions: [],
    }
  }
  if (keys.includes('passage')) return { passage: 'Something happens to you.' }
  if (keys.includes('summary')) return { summary: 'You lived.' }
  if (keys.includes('epitaph'))
    return { title: 'A Life', ending: 'You lived and died.', epitaph: 'Here.' }
  if (keys.includes('ok')) return { ok: true }
  return {}
}
