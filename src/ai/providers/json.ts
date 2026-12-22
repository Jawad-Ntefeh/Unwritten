import { z } from 'zod'
import { AiError, type TextRequest } from '../types'

/**
 * For adapters whose API cannot enforce a schema itself: the schema is put
 * in the instructions, the reply is read leniently (code fences and chatter
 * around the object are dropped), then checked with Zod as always.
 */

export function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>
  delete json.$schema
  return json
}

export function schemaInstruction(request: TextRequest<unknown>): string {
  return (
    `${request.system}\n\nReply with one JSON object only, no other text, ` +
    `matching this JSON Schema:\n${JSON.stringify(jsonSchemaOf(request.schema as z.ZodType))}`
  )
}

/** Finds the JSON object in a model's reply. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim()
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed)
  const body = fenced ? fenced[1]!.trim() : trimmed
  try {
    return JSON.parse(body)
  } catch {
    const start = body.indexOf('{')
    const end = body.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1))
      } catch {
        // fall through
      }
    }
  }
  throw new AiError('bad-output', 'The Story AI reply was not valid JSON.')
}

/** Checks a reply (text or an already-parsed object) against the request's schema. */
export function checkReply<T>(reply: unknown, request: TextRequest<T>): T {
  const json = typeof reply === 'string' ? extractJson(reply) : reply
  const checked = request.schema.safeParse(json)
  if (!checked.success) {
    throw new AiError('bad-output', 'The Story AI reply did not match the expected shape.')
  }
  return checked.data
}
