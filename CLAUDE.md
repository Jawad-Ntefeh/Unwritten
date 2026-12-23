# Unwritten - project memory

## What this is
Browser-based, text-driven isekai roguelite. Each run the player picks 1 of 3 generated worlds
(any genre), is reincarnated at birth, lives a whole life (30 to 100+ in-game years) and either
fulfils or breaks their destiny. Ironman permadeath. One life in progress at a time. Each run is
a clean slate; only a read-only Book of Lives memorial persists between runs.

## Golden rules
1. The engine owns every rule and number. AI only writes text and images, returned as JSON and
   validated with Zod. AI never sets stats, odds, damage, rarity or rewards.
2. src/engine is pure TypeScript: deterministic for a given seed, no React, no network, unit-tested.
3. All randomness goes through the seeded RNG with named streams. Never Math.random in game logic.
4. Every action is saved immediately (ironman). No reload, no undo, no manual saves.
5. Hidden mechanics stay hidden: defiance, fate pressure and hidden-path conditions are never
   shown. Hidden options simply do not appear until their conditions are met.
6. Rarity is heavy. Respect the odds table. No guaranteed high-rarity rewards outside soft pity.
7. The game must run without an AI key (templated fallback text) and without an art key (UI only).
8. Desktop first, responsive down to phone width.
9. Hosted on GitHub Pages: static files only, no server code, no secrets in the repo or the
   build. AI keys are typed in by each player and stay in their browser. Vite base is the
   repo path; no path-based routing; assets go through BASE_URL or imports.
10. The owner installs nothing locally and works through Claude Code on the web and GitHub.
   Every feature must be testable on the live GitHub Pages site. The debug panel is included
   in production builds but only opens when the URL ends with #debug. Finish every phase by
   committing to a branch and opening a pull request with a short test checklist.

## Core systems
- Time: three speeds. Scene (minutes), daily action (hours or days), time skip (seasons or years;
  events rolled during the skip; fated events interrupt it). The world clock never stops.
  Life chapters (shown as arcs): Childhood, Youth, Prime, Decline, Twilight, mapped onto the
  world's lifespan. Age changes growth rates and body stats.
- Pacing: the life plays as a manga (src/engine/saga.ts). Each chapter opens on a scene with 3-4
  big choices (train, study or meditate, hunt, journey or bond) derived from the state; the
  'saga/choose' action plays it as a montage of months or years by the normal hourly rules, sums
  the gains in one [LEVEL UP] line, and may end in a fight. Fated events still cut it short. A
  life is about 30-60 chapters. The sandbox actions stay for the other tabs, bots and debug.
- Character: core stats Body, Agility, Mind, Spirit, Presence, Luck. Derived HP, Stamina, Focus.
  1 to 3 world stats per genre. Skills have category, level and rarity, and can evolve at level
  milestones. Titles give small passives. Innate Talent rolled at birth. Companions in some worlds.
- Rarity: Common 60%, Uncommon 25%, Rare 10.5%, Epic 3.5%, Legendary 0.9%, Mythic 0.1%,
  Unwritten 0% unless severed or through defiance acts. Soft pity per roll category. Knowledge
  raises floors and ceilings. Material rarity caps crafting output. Refining can break items.
  Luck nudges odds slightly.
- Destiny: 4 to 7 Fate Threads with age windows; states Pending, Fulfilled, Bent, Severed.
  Choices carry hidden defiance tags that build a defiance pattern. Fate pressure stages:
  Omens, Correction, Fracture, Severance (the player becomes Unwritten). The destiny is never
  shown upfront; the journal's destiny page fills in as threads are discovered. The forged
  ending is written by the Story AI from the life log and defiance pattern.
- Combat: turn-based. Agility sets turn order. Actions: skill, item, defend, flee, talk, observe.
  Skill tags combine. Enemies are bound to regions, not scaled to the player. Lasting injuries.
  Death at 0 HP unless a skill or item intervenes.
- World: regions contain locations in a graph with travel time, danger, resources and NPCs.
  Hidden routes have conditions. NPCs persist, remember, age and die. 3 to 6 factions with
  reputation. Worlds come from genre templates + seed + AI dressing.
- AI: Story AI slot and optional Art AI slot behind generateText(request with a Zod schema) and
  generateImage(prompt, aspect). One World Bible per run. Rolling summaries keep requests
  small. Art only at key moments, cached in IndexedDB. Providers follow the rules below.
- Book of Lives: on run end, record world, role, age at death, ending type, threads fulfilled or
  severed, rarest find, final portrait and epitaph. No gameplay effect.
- UI: manhwa-style System windows: dark translucent panels, thin glowing edges, bracketed
  headers like [STATUS]. Rarity colours: Common gray, Uncommon green, Rare blue, Epic purple,
  Legendary gold, Mythic red, Unwritten shifting black and white with a glitch effect.
  Story tone setting: Standard (default) or Grim.

## AI providers
1. Provider registry (src/ai/providers/registry.ts). Each provider is one adapter declaring id,
   display name, capabilities (text, image or both), required settings (key, model, account
   ID, base URL...) and whether it needs the relay. The settings screen is built from the
   registry, so adding a provider needs no UI work. Adapters load on demand.
2. Built-in adapters: OpenAI (text and image); Anthropic Claude (text only; Claude cannot
   generate images); Google Gemini (text and image); Cloudflare Workers AI (text and image;
   image models such as FLUX and Leonardo; settings: account ID, API token, model).
3. Custom endpoint adapter: any OpenAI-compatible API, separately for text (chat completions)
   and images (image generations). Settings: base URL, model, key. Covers OpenRouter,
   Together, Groq, local-network tools and future providers.
4. Each slot (Story AI, Art AI) picks its provider independently (e.g. Claude for story and
   Cloudflare for art). A "Test connection" button sends a tiny request and shows a clear
   success or error message.
5. Optional relay for providers that block direct browser calls (Cloudflare's REST API sends
   no CORS headers, so Cloudflare needs it): relay/cloudflare-worker.js is a minimal Worker
   that forwards to an allow-listed provider host, adds CORS headers for the game's GitHub
   Pages origin only, and stores and logs nothing. Each player runs it on their own free
   Cloudflare account (docs/RELAY_SETUP.md, dashboard only); it is never part of the build.
   Settings have an optional "Relay URL" per slot; when set, requests go through it.
6. Keys stay in the player's browser only (memory, or localStorage if "remember" is ticked),
   one per slot and provider, are never logged, never included in error messages or reports
   (every adapter error passes through redact()), and are sent only to the chosen provider or
   the player's own relay.
7. Every image result is normalised to one format (a Blob plus metadata: type, size, source,
   provider, model) before caching, whatever the provider returns (URL, base64 or binary).
8. Saved settings from older versions must keep working: migrate them on load
   (src/ai/providers/slots.ts) and test the migration.

## Tech
Vite, React, TypeScript (strict), Zustand, Dexie (IndexedDB), Zod, Framer Motion, Vitest.
Own seeded PRNG. Hosting: GitHub Pages via GitHub Actions (deploy on push to main).
IndexedDB is shared by every Pages project on the same github.io account, so all database
and storage names are prefixed with 'unwritten'.

## Build phases
1 Engine core | 2 Character and rarity | 3 World and navigation | 4 Combat |
5 Gathering, study, crafting | 6 Destiny | 7 Story AI | 8 Full run loop |
9 Art AI and System UI | 10 Balance tools
Current phase: 10 (balance tools done; all phases built). Update this line at the end of every phase.

## Conventions
- All UI and image prompts follow docs/ART_BIBLE.md.
- Stat growth rules (potential, age caps, diminishing returns, training cost, fatigue,
  level-up gains) live in src/engine/growth.ts; every number is in src/engine/growthConfig.ts.
  Check pacing with the 500-life test in src/balance/pacing after changing them.
- Content is data-driven: typed objects in src/content. Genre templates live in
  src/content/genres (registered in genres/index.ts); generateWorld(template, seed) turns one
  into WorldRules. The handmade test world (src/content/testWorld) has a fixed map for tests.
- Bump SAVE_SCHEMA_VERSION in src/engine/state.ts whenever GameState changes shape; older saves
  are reported as outdated and can only be abandoned.
- Engine math stays browser-identical: integers where possible; on fractions use only + - * /
  and Math.floor/round (no Math.pow/exp/log/sin on non-integers).
- Saves live in src/save (Dexie, one 'current' run record plus action history); src/engine
  never touches storage. App state is a Zustand store in src/ui/gameStore.ts.
- Story AI text lives in src/ai and the 'narrative' IndexedDB table, never in GameState; the
  engine never waits for or reads it. Debug-panel log lines start with '[debug]' and are kept
  out of AI prompts.
- Art AI pictures live in src/ai/art and the 'art' IndexedDB table (shrunk data: URLs), never
  in GameState. Art prompts use only player-visible facts. The UI must look complete with
  empty frames when there is no art key.
- Audio lives in src/audio (AudioManager, synthesized System sounds, music, narration);
  engine code never plays sound. Music files are listed in src/content/audioManifest.ts
  and credited in docs/AUDIO_CREDITS.md (CC0 only). Narration takes NarrationItems built
  from story text only. Voice AI recordings live in the 'voice' IndexedDB table.
- Player screens live in src/ui (screens/ and game/) and show only what the player may know;
  debug-only tools and the hidden-fate inspector stay in src/debug.
- Balance tools live in src/balance (pure, deterministic; bots play through applyAction only).
  Design targets are in src/balance/targets.ts. After changing a rule or number, run the
  [BALANCE] window (#debug) and note what moved in docs/BALANCE.md.
- Tests of systems other than destiny use TEST_WORLD_UNFATED (no Fate Threads), because
  thread windows interrupt time skips.
- Every phase adds unit tests for its engine code.
- Add a short CHANGELOG.md entry at the end of every phase.
- Before starting any task, re-read this file.
