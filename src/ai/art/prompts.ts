import {
  ageInYears,
  locationById,
  originDef,
  talentDef,
  type GameState,
  type LifeChapter,
} from '../../engine'
import type { WorldBible } from '../schemas'
import type { ArtStyle } from './types'

/**
 * Picture prompts, built only from what the player can see: the world, the
 * place, the origin, the age and chapter, titles and the talent. Hidden fate
 * never reaches a prompt. The person is never given a sex or a race: the
 * game does not decide those, so the art does not either.
 */

const STYLE_TEXT: Readonly<Record<ArtStyle, string>> = {
  Manhwa:
    'Korean webtoon (manhwa) illustration, clean confident line art, cel shading, dramatic rim light, cool cyan accent glow',
  Painterly: 'digital oil painting, soft visible brushwork, muted natural colours, gentle light',
  Ink: 'monochrome ink wash illustration, expressive sumi-e brushwork, paper texture',
}

const RULES =
  'No text, no letters, no captions, no logos, no watermark, no frame, no user interface.'

const PERSON: Readonly<Record<LifeChapter, string>> = {
  Childhood: 'a small child',
  Youth: 'a young person on the edge of adulthood',
  Prime: 'an adult in the prime of life',
  Decline: 'a weathered, greying adult',
  Twilight: 'an elderly person, deeply lined with age',
}

function place(state: GameState, bible: WorldBible | null) {
  const here = locationById(state.world, state.location.current)
  const region = state.world.regions.find((r) => r.id === here.regionId)
  const regionText = (region && bible?.regions[region.id]) || region?.description || ''
  return { here, region, regionText }
}

function clipText(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

/** A wide view of the land where the life begins. */
export function worldArtPrompt(
  state: GameState,
  style: ArtStyle,
  bible: WorldBible | null,
): string {
  const { here, region, regionText } = place(state, bible)
  return [
    `A wide establishing view of ${here.name}, a ${here.kind} in ${region?.name ?? 'the wilds'},`,
    `in the ${state.world.genre} world of ${state.world.name}.`,
    clipText(`${here.description} ${regionText}`, 400),
    bible ? clipText(bible.premise, 300) : '',
    'No people in the foreground; the land itself is the subject.',
    `Style: ${STYLE_TEXT[style]}.`,
    RULES,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Head-and-shoulders portrait of the player as they are now. */
export function portraitPrompt(
  state: GameState,
  style: ArtStyle,
  bible: WorldBible | null,
  final = false,
): string {
  const { world, character } = state
  const age = Math.floor(ageInYears(state))
  const origin = originDef(world, character.originId)
  const talent = talentDef(world, character.talentId)
  const { region } = place(state, bible)
  const titles = character.titles
    .map((t) => world.titles.find((d) => d.id === t.defId)?.name)
    .filter(Boolean)
  return [
    final
      ? `A memorial portrait of ${PERSON[state.life.chapter]}, aged ${age}, as they were at the end of their life.`
      : `A head-and-shoulders portrait of ${PERSON[state.life.chapter]}, aged ${age}.`,
    `Born as ${origin.name.toLowerCase()} in the ${world.genre} world of ${world.name}; ${clipText(origin.description, 160)}`,
    `Clothing and look fit for ${region?.name ?? 'their homeland'}.`,
    `Their innate gift: ${talent.name}, ${clipText(talent.description, 140)} Hint at it subtly.`,
    titles.length ? `Known as: ${titles.slice(-3).join(', ')}.` : '',
    character.awakened ? 'A faint inner light in the eyes shows awakened power.' : '',
    state.destiny.unwritten
      ? 'A faint black-and-white glitching aura, as if fate cannot hold them.'
      : '',
    final ? 'Calm, dignified, softly lit.' : 'Looking toward the viewer, plain dark background.',
    `Style: ${STYLE_TEXT[style]}.`,
    RULES,
  ]
    .filter(Boolean)
    .join(' ')
}
