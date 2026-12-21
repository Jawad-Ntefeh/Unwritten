import { describe, expect, it } from 'vitest'

// Golden rules 2 and 3: the engine is pure, deterministic TypeScript.
const sources = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const FORBIDDEN: [RegExp, string][] = [
  [/from ['"]react/, 'React'],
  [/from ['"]dexie/, 'Dexie'],
  [/from ['"]\.\.\//, 'imports from outside src/engine'],
  [/Math\.random/, 'Math.random'],
  [/Date\.now|new Date\(/, 'wall-clock time'],
  [/\bfetch\(|XMLHttpRequest|WebSocket/, 'network access'],
  [/\b(window|document|localStorage|indexedDB)\./, 'browser globals'],
]

describe('engine purity', () => {
  it('finds the engine sources', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5)
  })

  for (const [file, code] of Object.entries(sources)) {
    it(`${file} uses no forbidden APIs`, () => {
      for (const [pattern, what] of FORBIDDEN) {
        expect(pattern.test(code), `${file} uses ${what}`).toBe(false)
      }
    })
  }
})
