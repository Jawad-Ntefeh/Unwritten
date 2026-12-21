# Changelog

## Phase 1: engine core

- Seeded PRNG (sfc32, seeded by cyrb128) with named streams (`birth`, `skip`, `combat`, `loot`,
  ...). Streams are independent and their state is saved, so runs resume exactly.
- World clock in minutes with a per-world calendar (seasons, years), date and duration formatting.
- Three time speeds: scene (minutes), daily (hours, up to a week), time skip (seasons, up to 10
  years) with a seasonal event roll. Fated events interrupt daily actions and skips.
- Life chapters (Childhood, Youth, Prime, Decline, Twilight) mapped onto the world lifespan, with
  growth and body multipliers for later phases.
- Pure `createRun` / `applyAction` / `replay` engine API, Zod-validated game state, life log.
- Ironman saves: every action is written to IndexedDB (`unwritten` database) before its result is
  shown; saves are validated and fingerprinted on load. One life in progress at a time.
- Debug panel (open with `#debug`): start a seeded test life, advance time, schedule fated events,
  replay check, RNG inspector, life log, abandon life.
- First System window component (`src/ui/system/SystemWindow.tsx`).
- 63 unit tests, including determinism, save round-trip and an engine purity check.

## Phase 0: setup

- Scaffolded Vite + React + TypeScript (strict) app in the repository root.
- Added runtime dependencies: zustand, dexie, zod, framer-motion. Dev tooling: vitest,
  fake-indexeddb, eslint, prettier. No third-party RNG library.
- Created folder structure: `src/engine`, `src/content`, `src/ai`, `src/ui`, `src/ui/system`,
  `src/debug`.
- Added `CLAUDE.md` project memory.
- Placeholder home screen: near-black background with a glowing cyan UNWRITTEN title.
- GitHub Pages: Vite base `/Unwritten/`, `public/.nojekyll`, and a GitHub Actions workflow that
  tests, builds and deploys `dist/` on every push to `main`.
