import { AiError, type TextProvider, type TextRequest } from '../types'
import type { ImageProvider, ImageRequest } from '../art/types'
import type { SpeechProvider, SpeechRequest } from '../voice/types'
import { redact } from './redact'
import { providerById } from './registry'
import { relayFetch } from './relay'
import { resolvedValues, slotProblem, type SlotSettings } from './slots'
import type { AdapterConfig, Capability } from './types'

/**
 * Builds the adapter a slot's settings name. Every error that comes out of
 * an adapter is rebuilt here with the player's keys hidden, so no key ever
 * reaches an error message, the screen, a log or an error report.
 */

/** The browser's own fetch (bound, so it can be called detached). */
const browserFetch: typeof fetch = (input, init) => globalThis.fetch(input, init)

function secretsOf(settings: SlotSettings): string[] {
  return [settings.apiKey, ...Object.values(settings.keys)].filter((k) => k.trim() !== '')
}

/** The same failure, with every key hidden. Aborts pass through untouched. */
export function cleanError(err: unknown, secrets: readonly string[]): unknown {
  if ((err as Error | null)?.name === 'AbortError') return err
  if (err instanceof AiError) return new AiError(err.kind, redact(err.message, secrets))
  const message = (err as Error | null)?.message ?? 'Unknown error.'
  return new AiError('other', redact(String(message), secrets))
}

async function guard<T>(secrets: readonly string[], run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (err) {
    throw cleanError(err, secrets)
  }
}

function configFor(
  settings: SlotSettings,
  capability: Capability,
  base: typeof fetch,
): AdapterConfig {
  return {
    values: resolvedValues(settings, capability),
    apiKey: settings.apiKey.trim(),
    fetch: relayFetch(base, settings.relayUrl),
  }
}

export async function connectText(
  settings: SlotSettings,
  base: typeof fetch = browserFetch,
): Promise<TextProvider> {
  const secrets = secretsOf(settings)
  const problem = slotProblem(settings, 'story')
  if (problem) throw new AiError('auth', problem)
  const def = providerById(settings.provider)
  const factory = await def!.text!()
  const inner = await guard(secrets, async () => factory(configFor(settings, 'text', base)))
  return {
    label: inner.label,
    generateText: <T>(request: TextRequest<T>) => guard(secrets, () => inner.generateText(request)),
  }
}

export async function connectImage(
  settings: SlotSettings,
  base: typeof fetch = browserFetch,
): Promise<ImageProvider> {
  const secrets = secretsOf(settings)
  const problem = slotProblem(settings, 'art')
  if (problem) throw new AiError('auth', problem)
  const def = providerById(settings.provider)
  const factory = await def!.image!()
  const inner = await guard(secrets, async () => factory(configFor(settings, 'image', base)))
  return {
    label: inner.label,
    negativePrompt: inner.negativePrompt,
    referenceImages: inner.referenceImages,
    checkModel: () => guard(secrets, () => inner.checkModel()),
    generateImage: (request: ImageRequest) => guard(secrets, () => inner.generateImage(request)),
  }
}

export async function connectSpeech(
  settings: SlotSettings,
  base: typeof fetch = browserFetch,
): Promise<SpeechProvider> {
  const secrets = secretsOf(settings)
  const problem = slotProblem(settings, 'voice')
  if (problem) throw new AiError('auth', problem)
  const def = providerById(settings.provider)
  const factory = await def!.speech!()
  const inner = await guard(secrets, async () => factory(configFor(settings, 'speech', base)))
  return {
    label: inner.label,
    identity: inner.identity,
    check: () => guard(secrets, () => inner.check()),
    speak: (request: SpeechRequest) => guard(secrets, () => inner.speak(request)),
  }
}
