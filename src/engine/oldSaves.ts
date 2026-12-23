import type { GameState } from './state'

/** Test helpers: turns a current state back into the shape older versions saved. */

/** A save as version 9 wrote it: no saga chapters. */
export function asVersion9(state: GameState): unknown {
  const old = structuredClone(state) as unknown as Record<string, unknown>
  delete old.saga
  old.log = (old.log as { kind: string }[]).filter((e) => e.kind !== 'episode')
  old.schemaVersion = 9
  return old
}

/** A save as version 8 wrote it: no potential, no fatigue, no migration mark. */
export function asVersion8(state: GameState): unknown {
  const old = asVersion9(state) as Record<string, unknown>
  const character = old.character as Record<string, unknown>
  for (const group of [character.stats, character.worldStats] as Record<string, object>[]) {
    for (const id of Object.keys(group)) {
      const { potential: _p, breakthrough: _b, ...rest } = group[id] as Record<string, unknown>
      void _p
      void _b
      group[id] = rest
    }
  }
  delete character.fatigue
  delete old.migratedFrom
  old.schemaVersion = 8
  return old
}
