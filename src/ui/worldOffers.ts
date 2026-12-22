import { GENRES } from '../content/genres'
import {
  generateWorld,
  locationById,
  previewOrigin,
  Rng,
  type GenreTemplate,
  type OriginDef,
  type WorldRules,
} from '../engine'

/**
 * The three worlds offered at the start of a run. Each offer is a world
 * (genre template + its own seed) and the origin that seed will roll, so
 * the player knows whose child they will be before choosing.
 */

export const OFFER_COUNT = 3

export interface WorldOffer {
  seed: string
  genre: GenreTemplate
  world: WorldRules
  origin: OriginDef
  birthplace: string
}

export function makeOffers(
  baseSeed: string,
  genres: readonly GenreTemplate[] = GENRES,
): WorldOffer[] {
  if (genres.length === 0) throw new Error('No genres to offer')
  const rng = Rng.fromSeed(`${baseSeed}/offers`)
  return Array.from({ length: OFFER_COUNT }, (_, i) => {
    const seed = `${baseSeed}-${i + 1}`
    const genre = rng.pick(genres)
    const world = generateWorld(genre, seed)
    return {
      seed,
      genre,
      world,
      origin: previewOrigin(world, seed),
      birthplace: locationById(world, world.startLocationId).name,
    }
  })
}
