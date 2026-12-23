import type { LifeChapter } from './chapters'
import { effectiveStat, skillDef } from './character'
import { enemiesFor } from './combat'
import { journal } from './destiny'
import { MAX_COMPANIONS, npcsHere, RECRUIT_MIN_DISPOSITION } from './npcs'
import { exitsFrom, locationById } from './navigation'
import type { CoreStat, GameState, SkillCategory } from './state'
import { seasonsPerYear } from './time'

/**
 * The life told as a manga: a run of chapters. Each chapter opens on a scene
 * with three or four big choices; the one taken plays out as a montage that
 * jumps months or years ahead (training, study, a journey, a bond) or ends in
 * a fight. Fated events still cut a montage short, and their choices come
 * first.
 *
 * Everything here is derived from the state alone, so the scene on screen is
 * always the scene the engine will check the choice against. The montages
 * themselves run in engine.ts with the same rules as every other action.
 */

/** How long a training, study or bond chapter lasts, by life stage, in years. */
export const SCENE_YEARS: Readonly<Record<LifeChapter, number>> = {
  Childhood: 3,
  Youth: 1,
  Prime: 2,
  Decline: 3,
  Twilight: 3,
}

/** Hours a day the hero works during a montage (Stamina and Focus permitting). */
export const MONTAGE_HOURS_PER_DAY = 6
/** Study hours a teacher gives in a season (a year of study is a few knowledge levels). */
export const STUDY_HOURS_PER_SEASON = 25
/** Conversations with the chosen person over a bond chapter. */
export const BOND_TALKS = 4

export type SceneKind = 'body' | 'mind' | 'study' | 'play' | 'hunt' | 'journey' | 'bond' | 'recruit'

export interface SceneOption {
  /** Stable id, checked when the choice is made. */
  id: string
  kind: SceneKind
  /** The chapter's title once chosen ("Iron and Sweat"). */
  title: string
  /** The choice as the player reads it. */
  label: string
  /** Quiet detail on the right: what it trains and how long it takes. */
  detail: string
  /** Montage length in seasons (0 = no montage). */
  seasons: number
  /** Stats trained during the montage, in turn. */
  stats: CoreStat[]
  /** Skill practised (learned first if new). */
  skillId?: string
  /** Knowledge studied. */
  fieldId?: string
  /** Person the chapter is spent with. */
  npcId?: string
  /** Where the chapter takes the hero (a neighbouring place). */
  locationId?: string
}

export interface Scene {
  /** The number the next chapter will have. */
  episode: number
  options: SceneOption[]
}

const TITLES: Readonly<Record<SceneKind, readonly string[]>> = {
  body: ['Iron and Sweat', 'Blood in the Training Yard', 'Breaking Point', 'The Hundredth Swing'],
  mind: ['Stillness', 'The Inner Sea', 'A Quiet Fire', 'Between Breaths'],
  study: ['Ink and Lamplight', 'What the Books Remember', 'The Long Night of Study'],
  play: ['Small Feet, Wide World', 'The Summer That Lasted', 'Scraped Knees'],
  hunt: ['The Hunt', 'Teeth in the Dark', 'First Blood', 'The Beast Waits'],
  journey: ['The Road Opens', 'Beyond the Next Hill', 'A Stranger in Town'],
  bond: ['Old Friends', 'Words by the Fire', 'Someone to Trust'],
  recruit: ['A Hand Offered', 'Two Shadows on the Road'],
}

function title(kind: SceneKind, episode: number): string {
  const list = TITLES[kind]
  return list[episode % list.length]!
}

/** A span of seasons in words: "2 seasons", "1 year", "3 years". */
export function years(seasons: number, state: GameState): string {
  const perYear = seasonsPerYear(state.world.calendar)
  if (seasons < perYear) return seasons === 1 ? '1 season' : `${seasons} seasons`
  const y = Math.round(seasons / perYear)
  return y === 1 ? '1 year' : `${y} years`
}

/** The scene's main montage length, in seasons. */
export function sceneSeasons(state: GameState): number {
  return SCENE_YEARS[state.life.chapter] * seasonsPerYear(state.world.calendar)
}

/** The best skill the hero knows in some categories, or a learnable one to start. */
function skillFor(state: GameState, categories: readonly SkillCategory[]): string | undefined {
  const known = state.character.skills
    .map((s) => ({ s, def: skillDef(state.world, s.defId) }))
    .filter(({ s, def }) => categories.includes(def.category) && s.level < def.maxLevel)
    .sort((a, b) => b.s.level - a.s.level || a.def.id.localeCompare(b.def.id))
  if (known[0]) return known[0].def.id
  // A skill the hero has evolved past is not learned again.
  const outgrown = new Set(
    state.world.skills
      .filter((d) =>
        d.evolutions.some((e) => state.character.skills.some((s) => s.defId === e.into)),
      )
      .map((d) => d.id),
  )
  return state.world.skills
    .filter((d) => d.learnable && categories.includes(d.category) && !outgrown.has(d.id))
    .filter((d) => !state.character.skills.some((s) => s.defId === d.id))
    .sort((a, b) => a.id.localeCompare(b.id))[0]?.id
}

function skillName(state: GameState, id: string | undefined): string | null {
  if (!id) return null
  const def = skillDef(state.world, id)
  return state.character.skills.some((s) => s.defId === id) ? def.name : `learn ${def.name}`
}

function detail(state: GameState, seasons: number, parts: (string | null)[]): string {
  return [...parts.filter((p): p is string => !!p), years(seasons, state)].join(' · ')
}

/**
 * Where the next hunt is: here or a neighbouring place with something to
 * hunt, nearest in danger to one step past the strongest foe beaten so far.
 * Every win raises the stakes, as a manga does.
 */
function huntingGround(state: GameState) {
  const here = locationById(state.world, state.location.current)
  const hasPrey = (danger: number, regionId: string) => {
    const r = state.world.regions.find((x) => x.id === regionId)
    return danger > 0 && !!r && enemiesFor(state, r, danger).length > 0
  }
  const challenge = state.deeds.maxTierDefeated + 1
  const places = [
    { location: here, travel: false, hours: 0 },
    ...exitsFrom(state, here.id).map((e) => ({
      location: e.to,
      travel: true,
      hours: e.route.hours,
    })),
  ].filter((p) => hasPrey(p.location.danger, p.location.regionId))
  places.sort(
    (a, b) =>
      Math.abs(a.location.danger - challenge) - Math.abs(b.location.danger - challenge) ||
      a.location.danger - b.location.danger ||
      a.hours - b.hours,
  )
  return places[0] ?? null
}

/**
 * The scene the next chapter opens on, or null while the life cannot move
 * on: in a fight, after death, or while Fate waits for an answer.
 */
export function currentScene(state: GameState): Scene | null {
  if (!state.life.alive || state.combat) return null
  // Fate's questions come first (the same ones the journal shows).
  if (journal(state).some((t) => t.choice)) return null
  const episode = state.saga.episode + 1
  const child = state.life.chapter === 'Childhood'
  const span = sceneSeasons(state)
  const half = Math.max(1, Math.floor(span / 2))
  const here = locationById(state.world, state.location.current)
  const options: SceneOption[] = []

  // 1. The body: Body and Agility, with the best fighting skill.
  const fighting = child ? undefined : skillFor(state, ['combat'])
  options.push({
    id: 'body',
    kind: 'body',
    title: title('body', episode),
    label: child ? 'Grow strong: climb, run and carry' : 'Train your body until it breaks',
    detail: detail(state, span, ['Body, Agility', skillName(state, fighting)]),
    seasons: span,
    stats: ['Body', 'Agility'],
    ...(fighting ? { skillId: fighting } : {}),
  })

  // 2. The mind: study where there are teachers, otherwise meditation.
  const canStudy = here.settlement || state.world.studyBonusKinds.includes(here.kind)
  const fields = state.world.knowledge
  if (canStudy && fields.length > 0 && !child) {
    const field = [...fields].sort(
      (a, b) =>
        (state.knowledge[a.id]?.level ?? 0) - (state.knowledge[b.id]?.level ?? 0) ||
        a.id.localeCompare(b.id),
    )[episode % Math.min(2, fields.length)]!
    options.push({
      id: `study:${field.id}`,
      kind: 'study',
      title: title('study', episode),
      label: `Study ${field.name} in ${here.name}`,
      detail: detail(state, span, ['Mind', field.name]),
      seasons: span,
      stats: ['Mind'],
      fieldId: field.id,
    })
  } else {
    const inner = child ? undefined : skillFor(state, ['arcane'])
    options.push({
      id: 'mind',
      kind: 'mind',
      title: title('mind', episode),
      label: child ? 'Listen to the old stories' : 'Turn inward: meditate and sharpen your mind',
      detail: detail(state, span, ['Mind, Spirit', skillName(state, inner)]),
      seasons: span,
      stats: ['Mind', 'Spirit'],
      ...(inner ? { skillId: inner } : {}),
    })
  }

  // 3. Danger: a hunt (never for children, who play instead).
  if (child) {
    options.push({
      id: 'play',
      kind: 'play',
      title: title('play', episode),
      label: `Run wild with the other children of ${here.name}`,
      detail: detail(state, span, ['Agility, Presence']),
      seasons: span,
      stats: ['Agility', 'Presence'],
    })
  } else {
    const ground = huntingGround(state)
    if (ground) {
      const where = ground.location
      options.push({
        id: `hunt:${where.id}`,
        kind: 'hunt',
        title: title('hunt', episode),
        label: ground.travel
          ? `Hunt beyond ${here.name}, in ${where.name}`
          : `Hunt in ${where.name}`,
        detail: detail(state, half, [`danger ${where.danger}`, 'a fight']),
        seasons: half,
        stats: ['Body', 'Agility'],
        ...(fighting ? { skillId: fighting } : {}),
        locationId: where.id,
      })
    }
  }

  // 4. People or the road, in turn.
  const people = npcsHere(state)
    .filter((n) => !state.companions.includes(n.id))
    .sort((a, b) => b.disposition - a.disposition || a.id.localeCompare(b.id))
  const friend = people[0]
  const road = exitsFrom(state, here.id)
    .filter((e) => !state.location.visited.includes(e.to.id))
    .concat(exitsFrom(state, here.id).filter((e) => state.location.visited.includes(e.to.id)))
    .filter((e) => !child || e.route.danger === 0)[0]
  const bondOption = (): SceneOption | null => {
    if (!friend) return null
    const canRecruit =
      !child &&
      state.world.allowCompanions &&
      state.companions.length < MAX_COMPANIONS &&
      friend.disposition >= RECRUIT_MIN_DISPOSITION
    if (canRecruit) {
      return {
        id: `recruit:${friend.id}`,
        kind: 'recruit',
        title: title('recruit', episode),
        label: `Ask ${friend.name} to come with you`,
        detail: 'a companion',
        seasons: 0,
        stats: [],
        npcId: friend.id,
      }
    }
    return {
      id: `bond:${friend.id}`,
      kind: 'bond',
      title: title('bond', episode),
      label: `Spend your days with ${friend.name}, ${friend.role}`,
      detail: detail(state, half, ['Presence', 'trust']),
      seasons: half,
      stats: ['Presence'],
      npcId: friend.id,
    }
  }
  const roadOption = (): SceneOption | null => {
    if (!road) return null
    const first = !state.location.visited.includes(road.to.id)
    return {
      id: `journey:${road.to.id}`,
      kind: 'journey',
      title: title('journey', episode),
      label: first ? `Set out for ${road.to.name}` : `Return to ${road.to.name}`,
      detail: detail(state, half, [
        road.route.danger > 0 ? `road danger ${road.route.danger}` : 'a safe road',
        'Agility, Luck',
      ]),
      seasons: half,
      stats: ['Agility', 'Luck'],
      locationId: road.to.id,
    }
  }
  const turn = episode % 2 === 0 ? [bondOption, roadOption] : [roadOption, bondOption]
  const fourth = turn[0]!() ?? turn[1]!()
  if (fourth) options.push(fourth)
  return { episode, options }
}

/** The hero's core stats, as the player sees them (to sum up a montage). */
export function statSnapshot(state: GameState): Record<CoreStat, number> {
  const out = {} as Record<CoreStat, number>
  for (const s of ['Body', 'Agility', 'Mind', 'Spirit', 'Presence', 'Luck'] as const) {
    out[s] = effectiveStat(state, s)
  }
  return out
}
