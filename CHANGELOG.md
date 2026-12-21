# Changelog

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
