import { describe, expect, it } from 'vitest'

// The balance tools run the engine and must stay as pure as it is.
const sources = import.meta.glob(['./**/*.ts', '!./**/*.test.ts', '!./worker.ts', '!./runJob.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const FORBIDDEN: [RegExp, string][] = [
  [/from ['"]react/, 'React'],
  [/from ['"]dexie/, 'Dexie'],
  [/from ['"]\.\.\/(?!engine['"])/, 'imports from outside src/engine and src/balance'],
  [/Math\.random/, 'Math.random'],
  [/Date\.now|new Date\(/, 'wall-clock time'],
  [/\bfetch\(|XMLHttpRequest|WebSocket/, 'network access'],
  [/\b(window|document|localStorage|indexedDB)\./, 'browser globals'],
]

describe('balance purity', () => {
  for (const [file, code] of Object.entries(sources)) {
    it(`${file} uses no forbidden APIs`, () => {
      for (const [pattern, what] of FORBIDDEN) {
        expect(pattern.test(code), `${file} uses ${what}`).toBe(false)
      }
    })
  }
})
