import {
  destinyOutcome,
  fallbackEnding,
  type EndingType,
  type GameState,
  type WorldRules,
} from '../engine'
import type { Ending, WorldBible } from './schemas'
import type { StoryTone } from './types'

/** Templated text, used whenever no Story AI is set up or a request fails. */

export function fallbackBible(world: WorldRules): WorldBible {
  return {
    premise: `${world.name}: a ${world.genre} world, where a soul from elsewhere is born again.`,
    history: '',
    voice: '',
    regions: Object.fromEntries(world.regions.map((r) => [r.id, r.description])),
    factions: Object.fromEntries(world.factions.map((f) => [f.id, f.description])),
  }
}

const TITLES: Readonly<Record<EndingType, string>> = {
  Fulfilled: 'The Written Road',
  Bent: 'A Bent Thread',
  Broken: 'The Turned Back',
  Unwritten: 'The Unwritten',
  Unfinished: 'An Unfinished Page',
}

const EPITAPHS: Readonly<Record<StoryTone, Readonly<Record<EndingType, string>>>> = {
  Standard: {
    Fulfilled: 'They walked the road that waited for them.',
    Bent: 'They went their own way, a little to the side of fate.',
    Broken: 'Fate called; they did not answer.',
    Unwritten: 'No story held them. They wrote their own.',
    Unfinished: 'Much was left to do.',
  },
  Grim: {
    Fulfilled: 'They did what was written, and it cost them everything.',
    Bent: 'They bent, and the world bent them back.',
    Broken: 'They broke every promise fate made, and fate forgot them.',
    Unwritten: 'Nothing was written for them. Nothing remains.',
    Unfinished: 'Their story stops mid-sentence.',
  },
}

export function templatedEnding(state: GameState, tone: StoryTone): Ending {
  const type = destinyOutcome(state).type
  return {
    title: TITLES[type],
    ending: fallbackEnding(state),
    epitaph: EPITAPHS[tone][type],
  }
}
