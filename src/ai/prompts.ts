import {
  ageInYears,
  destinyOutcome,
  formatDate,
  journal,
  locationById,
  npcById,
  skillDef,
  talentDef,
  titleDef,
  type EndingType,
  type GameState,
  type LogEntry,
  type WorldRules,
} from '../engine'
import type { WorldBible } from './schemas'
import type { StoryTone } from './types'

/**
 * Prompt builders. They turn engine state into plain facts for the Story AI.
 * Hidden numbers (defiance, odds, stats) are never sent; the ending gets
 * only plain-language words for how the life met its fate.
 */

const TONE_RULES: Readonly<Record<StoryTone, string>> = {
  Standard:
    'Tone: wonder, warmth and danger in balance, like a good fantasy novel. Violence is brief and never gory.',
  Grim: 'Tone: grim and weary. The world is harsh, loss weighs heavily and hope is hard-won. Violence is stark but never gratuitous.',
}

/** The fixed instructions sent with every request of a run. */
export function storySystem(world: WorldRules, bible: WorldBible | null, tone: StoryTone): string {
  const lines = [
    `You are the Story AI of Unwritten, a text roguelite. A soul from another world has been reborn as a newborn in ${world.name}, a ${world.genre} world, and lives one whole life there. You write the prose the player reads.`,
    '',
    'Rules:',
    '- The game engine decides everything that happens. Write only about the facts you are given. Never invent events, outcomes, rewards, items, skills, injuries, deaths or new abilities.',
    '- Never write numbers, statistics, levels, odds, rarities or game terms. Never mention fate pressure, defiance or any hidden rule.',
    '- Use names exactly as given. Do not invent new named people, places or factions.',
    '- Plain prose only: no markdown, headings, lists or quotation of these rules.',
    `- ${TONE_RULES[tone]}`,
  ]
  if (bible && (bible.premise || bible.history || bible.voice)) {
    lines.push('', 'World Bible (stay consistent with it):')
    if (bible.premise) lines.push(`Premise: ${bible.premise}`)
    if (bible.history) lines.push(`History: ${bible.history}`)
    if (bible.voice) lines.push(`Voice: ${bible.voice}`)
  }
  return lines.join('\n')
}

export function worldBiblePrompt(world: WorldRules): string {
  const regions = world.regions.map((r) => {
    const faction = world.factions.find((f) => f.id === r.factionId)
    const places = world.locations
      .filter((l) => l.regionId === r.id)
      .map((l) => `${l.name} (${l.kind})`)
      .join(', ')
    return `- id "${r.id}": ${r.name}. ${r.description}${faction ? ` Held by ${faction.name}.` : ''} Places: ${places}.`
  })
  const factions = world.factions.map((f) => `- id "${f.id}": ${f.name}. ${f.description}`)
  return [
    `Write the World Bible for ${world.name}, a ${world.genre} world. It guides every later passage of this life.`,
    '',
    `Calendar: ${world.calendar.seasonNames.join(', ')}; years are counted as "${world.calendar.yearLabel}".`,
    `Its powers: ${world.worldStats.map((s) => `${s.name} (${s.description})`).join('; ')}.`,
    '',
    'Regions:',
    ...regions,
    '',
    'Factions:',
    ...factions,
    '',
    'Reply with:',
    '- premise: two or three sentences on what this world is and what it feels like to be born into it (at most 80 words).',
    '- history: a short account of the age before this life began, using only the regions and factions above (at most 130 words).',
    '- voice: one or two sentences of style guidance for the narrator of this world.',
    '- regions: for every region id above, one or two sentences describing it (at most 40 words each). Keep the given names.',
    '- factions: for every faction id above, one or two sentences on what it wants (at most 40 words each). Keep the given names.',
  ].join('\n')
}

/** Debug-panel actions log '[debug]' lines; they are not part of the story. */
export function storyEntries(entries: readonly LogEntry[]): LogEntry[] {
  return entries.filter((e) => !e.text.startsWith('[debug]'))
}

export function formatEntries(state: GameState, all: readonly LogEntry[]): string {
  const entries = storyEntries(all)
  if (entries.length === 0) return '(nothing)'
  const cal = state.world.calendar
  return entries.map((e) => `- [${formatDate(e.at, cal)} · ${e.kind}] ${e.text}`).join('\n')
}

/** Where the life stands now, in plain words. */
export function situation(state: GameState): string {
  const world = state.world
  const here = locationById(world, state.location.current)
  const region = world.regions.find((r) => r.id === here.regionId)
  const skills = state.character.skills.map((s) => skillDef(world, s.defId).name)
  const titles = state.character.titles.map((t) => titleDef(world, t.defId).name)
  const companions = state.companions.map((id) => npcById(state, id).name)
  const lines = [
    `Age: ${Math.floor(ageInYears(state))} (life chapter: ${state.life.chapter}).`,
    `Where: ${here.name}, a ${here.kind} in ${region?.name ?? 'an unnamed land'}.`,
    `Born with: ${talentDef(world, state.character.talentId).name}.`,
  ]
  if (skills.length > 0) lines.push(`Skills: ${skills.join(', ')}.`)
  if (titles.length > 0) lines.push(`Titles: ${titles.join(', ')}.`)
  if (companions.length > 0) lines.push(`Travelling with: ${companions.join(', ')}.`)
  if (state.combat) lines.push('A fight is still going on.')
  if (!state.life.alive) lines.push(`Dead: ${state.life.causeOfDeath ?? 'unknown cause'}.`)
  return lines.join('\n')
}

export function passagePrompt(
  state: GameState,
  summary: string | null,
  context: readonly LogEntry[],
  batch: readonly LogEntry[],
): string {
  return [
    `The story so far: ${summary || 'This life has only just begun.'}`,
    '',
    'Earlier moments, already told (context only, do not retell):',
    formatEntries(state, context),
    '',
    'What just happened (tell this):',
    formatEntries(state, batch),
    '',
    'Now:',
    situation(state),
    '',
    'Write one passage of 60 to 140 words telling what just happened, as a scene. Address the player as "you", in the present tense. Keep every fact as given; add only sensory detail, feeling and atmosphere.',
  ].join('\n')
}

export function summaryPrompt(
  state: GameState,
  previous: string | null,
  entries: readonly LogEntry[],
): string {
  return [
    `Summary so far: ${previous || '(none yet)'}`,
    '',
    'New events since then:',
    formatEntries(state, entries),
    '',
    'Write an updated summary of the whole life so far, in at most 220 words, in the past tense, addressing the player as "you". Keep the turning points: fated moments and the choices made, people met, companions, places lived, fights won or fled, injuries, titles and discoveries. Drop routine detail.',
  ].join('\n')
}

const ENDING_SHAPES: Readonly<Record<EndingType, string>> = {
  Fulfilled: 'They walked the road fate laid out for them and met it well.',
  Bent: 'They followed fate only part of the way, bending what they could not break.',
  Broken: 'They turned from fate again and again, until it let them go.',
  Unwritten: 'They broke every thread that bound them and wrote the rest of their life alone.',
  Unfinished: 'Most of their fate was never taken up: still waiting, or slipped past them.',
}

/** Plain words for the hidden defiance pattern. Unknown tags are left out. */
const PATTERN_WORDS: Readonly<Record<string, string>> = {
  refusal: 'refused what fate offered',
  neglect: 'let fated moments pass by',
  haste: 'ran ahead of fate',
  flight: 'fled from fights',
  mercy: 'spared enemies with words',
  betrayal: 'betrayed those who trusted them',
  caution: 'chose caution',
  courage: 'chose courage',
  cunning: 'chose cunning',
  loyalty: 'kept faith with others',
  rebellion: 'rebelled against those above them',
  solitude: 'walked alone',
  trust: 'trusted others',
}

export function endingPrompt(
  state: GameState,
  summary: string | null,
  lastEntries: readonly LogEntry[],
): string {
  const outcome = destinyOutcome(state)
  const pattern = outcome.pattern
    .map((tag) => PATTERN_WORDS[tag])
    .filter(Boolean)
    .slice(0, 4)
  const threads = journal(state).map((t) => `- ${t.title}: ${t.state.toLowerCase()}`)
  return [
    `The whole life: ${summary || '(no summary)'}`,
    '',
    'The last moments:',
    formatEntries(state, lastEntries),
    '',
    'At the end:',
    situation(state),
    '',
    `How this life met its fate: ${ENDING_SHAPES[outcome.type]}`,
    pattern.length > 0 ? `Again and again, they ${pattern.join('; ')}.` : '',
    threads.length > 0 ? `Fated moments they came to know:\n${threads.join('\n')}` : '',
    '',
    'Write the forged ending of this life:',
    '- title: a title for this life, at most 8 words.',
    '- ending: 150 to 250 words in the past tense, addressing the soul as "you": what this life was, what it meant against the fate it was given, and how it ended. Use only the facts above.',
    '- epitaph: one line for a gravestone, at most 20 words, speaking of them as "they".',
  ]
    .filter((l, i, all) => l !== '' || all[i - 1] !== '')
    .join('\n')
}

export function pingPrompt(): string {
  return 'This is a connection test. Reply with ok set to true.'
}
