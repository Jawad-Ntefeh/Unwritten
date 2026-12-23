import { characterLock } from './art/lock'
import { z } from 'zod'
import type { GameState, LogEntry } from '../engine'
import { fallbackBible } from './fallback'
import {
  endingPrompt,
  passagePrompt,
  storySystem,
  summaryPrompt,
  worldBiblePrompt,
} from './prompts'
import {
  clip,
  EndingReplySchema,
  EndingSchema,
  LIMITS,
  PassageReplySchema,
  SummaryReplySchema,
  WorldBibleReplySchema,
  WorldBibleSchema,
  type Ending,
  type WorldBible,
} from './schemas'
import type { StoryTone, TextProvider } from './types'

/**
 * The narrator turns the engine's life log into prose. It runs after each
 * saved action and stores its text beside the save, never inside GameState:
 * AI text cannot change the game, and replaying a life never needs it.
 *
 * Requests stay small: one World Bible per run, a rolling summary of older
 * events, and only the newest log entries in full.
 */

export const NarrativeRecordSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.string(),
    runId: z.string(),
    kind: z.literal('bible'),
    createdAt: z.number(),
    data: WorldBibleSchema,
  }),
  z.object({
    id: z.string(),
    runId: z.string(),
    kind: z.literal('summary'),
    createdAt: z.number(),
    /** The summary covers every log entry up to this seq. */
    uptoSeq: z.number().int(),
    data: z.object({ text: z.string() }),
  }),
  z.object({
    id: z.string(),
    runId: z.string(),
    kind: z.literal('passage'),
    createdAt: z.number(),
    fromSeq: z.number().int(),
    toSeq: z.number().int(),
    /** Game time of the last entry told. */
    at: z.number().int(),
    data: z.object({ text: z.string() }),
  }),
  z.object({
    id: z.string(),
    runId: z.string(),
    kind: z.literal('ending'),
    createdAt: z.number(),
    data: EndingSchema,
  }),
])
export type NarrativeRecord = z.infer<typeof NarrativeRecordSchema>
export type PassageRecord = Extract<NarrativeRecord, { kind: 'passage' }>

/** Where the narrator keeps its text (IndexedDB in the game, memory in tests). */
export interface NarrativeStore {
  get(id: string): Promise<NarrativeRecord | undefined>
  list(runId: string): Promise<NarrativeRecord[]>
  put(record: NarrativeRecord): Promise<void>
  deleteRun(runId: string): Promise<void>
  /** Removes the text of every run but this one (only one life exists at a time). */
  deleteOtherRuns(runId: string): Promise<void>
}

/** Log kinds that are turning points; a batch with one of them is told as a passage. */
export const KEY_KINDS: ReadonlySet<LogEntry['kind']> = new Set([
  'birth',
  'fated',
  'destiny',
  'chapter',
  // Every manga chapter is told as a passage of its own.
  'episode',
  'awakening',
  'title',
  'discovery',
  'death',
])
/** At most this many new entries are told in one passage. */
export const MAX_BATCH = 30
/** Entries already told, sent as context before a new passage. */
export const CONTEXT_ENTRIES = 8
/** Newest entries always sent in full rather than summarised. */
export const RAW_TAIL = 20
/** Unsummarised entries (beyond the raw tail) that trigger a new summary. */
export const SUMMARY_TRIGGER = 60

export const ids = {
  bible: (runId: string) => `${runId}:bible`,
  summary: (runId: string) => `${runId}:summary`,
  ending: (runId: string) => `${runId}:ending`,
  passage: (runId: string, toSeq: number) => `${runId}:passage:${String(toSeq).padStart(8, '0')}`,
}

export interface StoryDeps {
  store: NarrativeStore
  provider: TextProvider
  tone: StoryTone
  signal?: AbortSignal
  /** Called before each request, e.g. to show "Writing the ending…". */
  onStep?: (step: StoryStep) => void
  now?: () => number
}

export type StoryStep = 'bible' | 'summary' | 'passage' | 'ending'

/** A batch is told when it holds a turning point, or a fight that has ended. */
export function isKeyBatch(state: GameState, batch: readonly LogEntry[]): boolean {
  if (batch.some((e) => KEY_KINDS.has(e.kind))) return true
  return state.combat === null && batch.some((e) => e.kind === 'combat')
}

async function getTyped<K extends NarrativeRecord['kind']>(
  store: NarrativeStore,
  id: string,
  kind: K,
): Promise<Extract<NarrativeRecord, { kind: K }> | undefined> {
  const rec = await store.get(id)
  const parsed = NarrativeRecordSchema.safeParse(rec)
  if (!parsed.success || parsed.data.kind !== kind) return undefined
  return parsed.data as Extract<NarrativeRecord, { kind: K }>
}

export async function loadBible(
  store: NarrativeStore,
  state: GameState,
): Promise<WorldBible | null> {
  return (await getTyped(store, ids.bible(state.runId), 'bible'))?.data ?? null
}

/** Writes the World Bible once per run. Names stay the engine's; only descriptions are added. */
export async function ensureBible(state: GameState, deps: StoryDeps): Promise<WorldBible> {
  const existing = await loadBible(deps.store, state)
  if (existing) return existing
  const world = state.world
  deps.onStep?.('bible')
  const reply = await deps.provider.generateText({
    system: storySystem(world, null, deps.tone),
    prompt: worldBiblePrompt(world),
    schema: WorldBibleReplySchema,
    maxTokens: 8000,
    effort: 'low',
    signal: deps.signal,
  })
  const base = fallbackBible(world)
  const pick = (list: { id: string; description: string }[], known: Record<string, string>) =>
    Object.fromEntries(
      Object.keys(known).map((id) => {
        const text = clip(list.find((x) => x.id === id)?.description ?? '', LIMITS.description)
        return [id, text || known[id]!]
      }),
    )
  const bible: WorldBible = {
    premise: clip(reply.premise, LIMITS.premise) || base.premise,
    history: clip(reply.history, LIMITS.history),
    voice: clip(reply.voice, LIMITS.voice),
    regions: pick(reply.regions, base.regions),
    factions: pick(reply.factions, base.factions),
    character: characterLock(state),
  }
  await deps.store.put({
    id: ids.bible(state.runId),
    runId: state.runId,
    kind: 'bible',
    createdAt: (deps.now ?? Date.now)(),
    data: bible,
  })
  return bible
}

async function loadSummary(store: NarrativeStore, state: GameState) {
  return getTyped(store, ids.summary(state.runId), 'summary')
}

/**
 * Folds older log entries into the rolling summary, keeping the newest
 * RAW_TAIL entries out of it. `force` summarises whatever is waiting.
 */
export async function ensureSummary(
  state: GameState,
  bible: WorldBible,
  deps: StoryDeps,
  force = false,
): Promise<string | null> {
  const current = await loadSummary(deps.store, state)
  const upto = current?.uptoSeq ?? -1
  const log = state.log
  const cutoff = log.length - RAW_TAIL
  const waiting = log.slice(0, Math.max(0, cutoff)).filter((e) => e.seq > upto)
  if (waiting.length === 0 || (!force && waiting.length < SUMMARY_TRIGGER)) {
    return current?.data.text ?? null
  }
  deps.onStep?.('summary')
  const reply = await deps.provider.generateText({
    system: storySystem(state.world, bible, deps.tone),
    prompt: summaryPrompt(state, current?.data.text ?? null, waiting),
    schema: SummaryReplySchema,
    maxTokens: 8000,
    effort: 'low',
    signal: deps.signal,
  })
  const text = clip(reply.summary, LIMITS.summary)
  if (!text) return current?.data.text ?? null
  await deps.store.put({
    id: ids.summary(state.runId),
    runId: state.runId,
    kind: 'summary',
    createdAt: (deps.now ?? Date.now)(),
    uptoSeq: waiting[waiting.length - 1]!.seq,
    data: { text },
  })
  return text
}

export async function listPassages(store: NarrativeStore, runId: string): Promise<PassageRecord[]> {
  const all = await store.list(runId)
  return all
    .map((r) => NarrativeRecordSchema.safeParse(r))
    .filter((r) => r.success)
    .map((r) => r.data)
    .filter((r): r is PassageRecord => r.kind === 'passage')
    .sort((a, b) => a.toSeq - b.toSeq)
}

/** Tells the newest entries as a passage, if they hold a turning point. */
export async function tellNewest(
  state: GameState,
  bible: WorldBible,
  summary: string | null,
  deps: StoryDeps,
): Promise<PassageRecord | null> {
  const passages = await listPassages(deps.store, state.runId)
  const lastTold = passages.at(-1)?.toSeq ?? -1
  const fresh = state.log.filter((e) => e.seq > lastTold)
  if (fresh.length === 0 || !isKeyBatch(state, fresh)) return null
  const batch = fresh.slice(-MAX_BATCH)
  const context = state.log.filter((e) => e.seq < batch[0]!.seq).slice(-CONTEXT_ENTRIES)
  deps.onStep?.('passage')
  const reply = await deps.provider.generateText({
    system: storySystem(state.world, bible, deps.tone),
    prompt: passagePrompt(state, summary, context, batch),
    schema: PassageReplySchema,
    maxTokens: 8000,
    effort: 'low',
    signal: deps.signal,
  })
  const text = clip(reply.passage, LIMITS.passage)
  if (!text) return null
  const last = batch[batch.length - 1]!
  const record: PassageRecord = {
    id: ids.passage(state.runId, last.seq),
    runId: state.runId,
    kind: 'passage',
    createdAt: (deps.now ?? Date.now)(),
    fromSeq: batch[0]!.seq,
    toSeq: last.seq,
    at: last.at,
    data: { text },
  }
  await deps.store.put(record)
  return record
}

export async function loadEnding(store: NarrativeStore, runId: string): Promise<Ending | null> {
  return (await getTyped(store, ids.ending(runId), 'ending'))?.data ?? null
}

/** The forged ending, written once when the life is over. */
export async function forgeEnding(
  state: GameState,
  bible: WorldBible,
  deps: StoryDeps,
): Promise<Ending> {
  const existing = await loadEnding(deps.store, state.runId)
  if (existing) return existing
  const summary = await ensureSummary(state, bible, deps, true)
  deps.onStep?.('ending')
  const reply = await deps.provider.generateText({
    system: storySystem(state.world, bible, deps.tone),
    prompt: endingPrompt(state, summary, state.log.slice(-RAW_TAIL)),
    schema: EndingReplySchema,
    maxTokens: 16000,
    effort: 'medium',
    signal: deps.signal,
  })
  const ending: Ending = {
    title: clip(reply.title, LIMITS.title),
    ending: clip(reply.ending, LIMITS.ending),
    epitaph: clip(reply.epitaph, LIMITS.epitaph),
  }
  if (!ending.ending) throw new Error('The Story AI wrote an empty ending.')
  await deps.store.put({
    id: ids.ending(state.runId),
    runId: state.runId,
    kind: 'ending',
    createdAt: (deps.now ?? Date.now)(),
    data: ending,
  })
  return ending
}

/**
 * Brings the story up to date with the saved state: the World Bible, the
 * rolling summary, a passage for the newest turning point and, once the
 * life is over, the forged ending. Each step is stored as soon as it is
 * written, so a failure or a closed tab loses at most one request.
 */
export async function syncStory(state: GameState, deps: StoryDeps): Promise<void> {
  const bible = await ensureBible(state, deps)
  const summary = await ensureSummary(state, bible, deps)
  await tellNewest(state, bible, summary, deps)
  if (!state.life.alive) await forgeEnding(state, bible, deps)
}
