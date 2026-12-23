# Changelog

## Update: Manga pacing

- A life now plays as a manga: about 30 to 60 chapters instead of hundreds of small
  actions. Each chapter opens on a scene with 3 or 4 big choices (train your body, study or
  meditate, hunt, set out on a journey or spend time with someone), and the chosen one plays
  out as a montage of a season to three years. Training and exploring are choices inside
  scenes now, not a separate grind.
- Gains come in bursts: a chapter ends on one [LEVEL UP] line for everything it earned, and
  skill level-ups, awakenings and titles land together. Rarity odds are unchanged.
- Hunts end in a fight, and the next hunt seeks danger to match the strongest foe beaten.
  Fated events still interrupt a chapter, and Fate's questions now appear in the chapter
  panel instead of the journal.
- Arcs (Childhood, Youth, Prime, Decline, Twilight) and the chapter number in the top bar;
  each chapter starts on a title card in the story, and the Story AI tells each one as a
  passage.
- Faster System windows: notices hold 1.5s, at most three per moment, and a new chapter
  replaces them. Any tap or key finishes a reveal or the Severance; the next one closes it.
- The Time tab is replaced by the Chapter tab; the Place, Grow, Craft and Items tabs still
  offer the old step-by-step actions. A `saga` bot in the [BALANCE] window measures pacing.
- Save version 10. Lives saved before this load and carry on from Chapter 1.

## Update: Audio pass

- One AudioManager (src/audio) on the Web Audio API, with Master, Music, Ambience, System
  and Voice buses. The game emits events and the manager plays them; nothing plays before
  the first click, tap or key.
- System sounds are synthesized in code: hover tick, select click, notification chime,
  gain blip, damage thud, critical crack, death tone, a stinger per rarity tier (Uncommon
  to Unwritten), and one sound per fate pressure stage, Severance included.
- Music and ambience per genre: six files each in public/audio/<genre>/
  (src/content/audioManifest.ts), loaded only when a world of that genre starts, with 2s
  crossfades. No files are included yet (see docs/AUDIO_SHOPPING_LIST.md); until then each
  genre plays a synthesized pad in its own key. Credits go in docs/AUDIO_CREDITS.md.
- Narration reads story text only: Off, Browser voice or AI voice; press-to-read play
  buttons or auto-read; speed. Music and ambience dip by 60% while it speaks.
- Voice AI slot in the provider registry: OpenAI text to speech, ElevenLabs, or a custom
  OpenAI-compatible endpoint (relay supported). Each recording is cached in IndexedDB for
  the life, so it is paid for once, and deleted when the life is closed.
- [AUDIO] settings (five sliders, mute, narration), [VOICE AI] settings, a mute toggle in
  the top bar, and a #debug sound board. Reduced motion softens glitch and impact sounds.

## Update: Art pass

- docs/ART_BIBLE.md is the visual reference for all UI and image prompts.
- Tokens: new background, panel, edge, glow, text and accent colours; the accent follows the
  world's genre. Fonts are self-hosted: Rajdhani headers, Inter body text, JetBrains Mono
  numbers.
- [DISPLAY] settings: text size (Small to Largest) and Reduce motion, saved in this browser.
- Rarity: every tier has its own frame and pips (Unwritten has a glyph); names are always in
  tier colour. Epic and above get a centred reveal (purple pulse, gold rays, red shockwave,
  monochrome glitch); Rare gets a blue-glow notification.
- Notifications read "[HEADER] Message - Tier", slide from the top, hold 3 seconds and fade.
- Fate pressure shows only as visual glitches that grow stage by stage, plus a one-time
  Severance event; story text is never corrupted. #debug has an Effects preview.
- Status window: core stats left, derived right, world stats below, small bars. Choices are
  numbered full-width rows. Combat: enemies on top, actions in a grid, the player at the
  bottom, turn order as small portraits. Journal tabs: Destiny, People, Knowledge, Book of
  Lives. The story panel has no edge.
- Image prompts: master style, genre palette line, moment template, negative prompt (or
  "Avoid:"), in that order. New sizes: world 16:9, scene 2:3, portrait 1:1, item 1:1,
  cropped, never stretched. A character lock in the World Bible keeps the player's look the
  same in every picture; Gemini also gets the last portrait as a reference. A Severance
  picture is painted if a life breaks its fate.
- The art "style" setting is gone (one style for every picture); old saved settings still
  load.

## Update: AI providers

- Provider registry (src/ai/providers): each provider is one adapter that declares its id,
  name, capabilities, settings fields and whether it needs a relay. The [STORY AI] and
  [ART AI] windows are built from it.
- Built-in providers: OpenAI (text and pictures), Anthropic Claude (text), Google Gemini
  (text and pictures), Cloudflare Workers AI (text and pictures: FLUX.1 schnell, FLUX.2,
  Leonardo Lucid Origin and Phoenix), and a custom OpenAI-compatible endpoint (text and
  pictures: OpenRouter, Together, Groq, local tools...).
- Each slot picks its own provider, has a "Test connection" button and an optional Relay URL.
- relay/cloudflare-worker.js and docs/RELAY_SETUP.md: a free relay for providers that refuse
  browser calls (Cloudflare's REST API sends no CORS headers).
- Keys are kept per slot and provider, never sent to another provider, and hidden from every
  error message and log.
- Every picture is normalised to a Blob plus metadata before it is shrunk and cached.
- Settings saved before this update are converted on load (Google art becomes Gemini; a
  remembered key moves to its provider).

## Fix: debug panel after a deploy

- [BALANCE]: if the background worker cannot run (a tab left open across a new deploy, or a
  browser that refuses module workers), the simulation runs on the page instead and says so.
- [POTENTIAL] always shows in #debug; with no life in progress it says to begin one.

## Fix: progression pacing (balance fix)

- Stats now take a lifetime to grow. Every number is in src/engine/growthConfig.ts.
  - Scale: ordinary adult 10, trained professional 20, elite 30, legendary 45+ (hard max 65).
  - Hidden potential per stat, rolled at birth (typically 18 to 30) and shifted by the Innate
    Talent and its rarity. Players only see hints in words in [STATUS].
  - Age caps as a share of potential: Childhood 35%, Youth 75%, Prime on 100%. Body and
    Agility decline slowly in Decline and Twilight; the other stats do not.
  - Diminishing returns: gain = base x age multiplier x (1 - current / cap)^2. Youth grows
    fastest.
  - Training and practice cost Stamina or Focus every hour, rest when it runs out, and
    training tires: the same training gives less until the character rests.
  - Everyday life grows core stats a little each season, toward an ordinary adult.
  - Skill level-ups roll their stat gain on the rarity table (Common +0 to +1). Legendary and
    Mythic rolls, Epic+ talents and becoming Unwritten can raise potential.
- Saves from the previous version are migrated: stats are given potentials and clamped to the
  new age caps. Older saves stay outdated.
- Balance: a greedy-trainer bot and a 500-life pacing test (src/balance/pacing). [BALANCE]
  has a Stat pacing simulator; #debug has a [POTENTIAL] window.
- Bots: adventurers keep to safe roads and avoid fights until grown, train Body and Agility,
  and seek fights no deeper than their body can take.

## Phase 10: balance tools

- Balance tools (src/balance): pure and deterministic like the engine, and checked by a purity
  test. Bots play whole lives through the normal engine rules; every bot action is checked
  like a player's.
  - Bots: drifter (lets years pass), adventurer (explores, travels, trains, practises,
    talks, recruits), scholar (studies, gathers, crafts). Each answers fate's choices by
    following, defying or at random. Fight tactics: heal when low, flee when losing,
    strongest affordable attack otherwise.
  - Life simulator: a batch of lives, each in its own generated world. It reports age at
    death, causes of death, deaths in combat, destiny endings, thread outcomes, Unwritten
    rate, rarest finds, innate talents, skills, titles, awakening, fights, and engine
    refusals.
  - Design targets (src/balance/targets.ts): every life ends; lives last 30 to 100+ years;
    fewer than half of adventurers die in a fight; 3 in 4 reach 30; an active life fulfils
    1 in 5 threads; no ending takes over 80%; Mythic finds stay rare; bots are rarely
    refused. A missed target is a warning, not an error.
  - Fight simulator: one enemy against many people of a chosen age, raised idly or by the
    adventurer bot. It reports win, flee and death rates, rounds and HP left.
- Debug panel: [BALANCE] window with both simulators. They run in a Web Worker, so the page
  stays responsive, and show progress, a Stop button, the target checks and bar charts.
  Results download as CSV or JSON. The life in progress is never touched.
- Guard-rail tests: simulated lives end within the promised span, the weakest enemy is easy
  and the strongest deadly, and birth talents follow the odds table.
- docs/BALANCE.md: findings from the first sweep, and what the numbers suggest tuning.
- Destiny tuning, from the sweep:
  - A thread whose window closes unmet now Fades rather than being Severed, and counts as a
    missed chance, not a refusal. Broken is kept for lives that refuse their threads.
  - Every thread now offers a choice.
  - Fate pressure stages start sooner, so a life that refuses most of its threads can become
    Unwritten.
  - "A Master's Path" needs skill level 5; "Fire and Hammer" has a longer window.
  - Save schema 8: lives saved before this update are reported as outdated.
- Balance bots that follow fate now work toward revealed threads. The [BALANCE] window shows a
  per-thread table and the faded share, and the targets check endings for each way of
  answering fate.

## Phase 9: Art AI and System UI

- Art AI slot (src/ai/art): one adapter interface, `generateImage(request)`, with two
  providers called straight from the browser with the player's own key: OpenAI GPT Image
  (default gpt-image-1) and Google Gemini (default gemini-2.5-flash-image). The model can be
  changed. "Check key" uses a free model lookup, so it costs no picture.
- Pictures only at key moments, at most 7 per life: a wide view of the birthplace when a
  life begins, a portrait in each life chapter you are alive in, and a last portrait when
  the life ends. Art style setting: Manhwa (default), Painterly or Ink.
- Prompts use only what the player can see (world, place, origin, age, talent, titles,
  awakening, being Unwritten), never hidden fate, and never give the person a sex or race.
- Every reply is JSON checked with Zod, and every picture is checked to be a real png, jpeg or
  webp. It is shrunk to a small JPEG in the browser and cached in IndexedDB (table `art`,
  database version 3), never in GameState. A rejected key or a refused picture pauses
  painting until the settings change. Without a key the UI shows empty portrait frames.
- The final portrait goes into the Book of Lives. Closing the book clears the run's pictures.
- System UI:
  - Pop-up System notices for what an action brought: talent, titles, new skills,
    level-ups, evolutions, awakening, fate, discoveries, rare finds, new chapters and death.
    Legendary, Mythic and Unwritten finds glow in their colour.
  - System windows unfold like a line of light and have corner brackets.
  - Grid backdrop, flickering title, and an UNWRITTEN badge once fate lets go.
  - Animations respect reduced motion and load in their own chunk.
- Settings screen holds both [STORY AI] and [ART AI]. The debug panel adds an [ART] window
  with every picture and its prompt.

## Phase 8: full run loop

- Title screen: continue the life in progress, begin a new one, read the Book of Lives, or set
  up the Story AI. An outdated or broken save can be abandoned from here.
- World choice: three generated worlds, each showing its genre, regions, factions, birthplace,
  starting year and the origin you will be born to. Choosing one starts the life at birth;
  there is no going back.
- Origins: every life is born to someone (8 low-fantasy origins, from farmer's child to minor
  noble), rolled by weight on its own RNG stream. Each gives a small nudge (growth, a stat
  point or a keepsake) and is shown on [STATUS].
- Old age: from nine tenths of the world's lifespan, each season carries a growing chance of
  dying in your sleep, rolled on its own RNG stream, until death is certain. Every life now
  ends. A time skip stops at the moment of death.
- Game screen: [STORY] feed (the life log with the Story AI's passages woven in after the
  moments they tell), [STATUS], and [ACTIONS] with tabs: Time, Place (explore, roads,
  people), Grow (train, practise), Craft (study, gather, craft, gear), Items, Journal
  (destiny page and fate choices) and People (factions and everyone you know). A fight
  replaces the actions with [COMBAT]. Three columns on desktop; one pane at a time with a
  bottom bar on phones. No hidden numbers are shown (feelings and standing are words).
- End of a life: [LIFE'S END] shows the forged ending (or the templated one, or waits for the
  Story AI with a "use the plain ending" option) and the facts of the life. Closing the book
  writes the Book of Lives entry and clears the save and its story in one transaction.
- Book of Lives: read-only memorial of every closed life (world, origin, talent, dates, age
  and cause of death, destiny, threads found and how they ended, rarest find, titles, ending
  and epitaph). Nothing carries into the next life. Portraits come with the Art AI.
- Save format 7 (origins). Older saves are reported as outdated.

## Phase 7: Story AI

- Story AI slot (src/ai): one adapter interface, `generateText(request)` with a Zod schema for
  the reply. The Claude adapter calls the Messages API straight from the browser with the
  player's own key (default model Claude Opus 5.6; Sonnet 5.6 and Haiku 5.5 offered),
  structured JSON output and server-side refusal fallbacks. The SDK loads only once a key is
  set, so the main bundle does not grow.
- The AI only writes text. Every reply is checked against its schema, cleaned and clipped, and
  kept beside the save (IndexedDB table `narrative`), never in GameState: AI text cannot
  change a rule, a number or a replay.
- One World Bible per run (premise, history, narrator voice, region and faction descriptions;
  names always stay the engine's). Story passages are written at turning points (birth, fated
  events, destiny, chapters, awakening, titles, discoveries, the end of a fight, death).
- A rolling summary folds older log entries in, so requests stay small: the Bible, the summary
  and only the newest entries in full.
- The forged ending (title, ending and epitaph) is written from the life log and the hidden
  defiance pattern, in plain words: no numbers or mechanics reach the prompt.
- Story tone setting: Standard or Grim.
- Without a key, or when a request fails, play goes on with templated text: the life log, a
  templated World Bible and a templated ending with title and epitaph.
- The key is kept in memory only, unless the player ticks "remember" (then localStorage,
  prefixed 'unwritten'). A rejected key pauses requests until it changes.
- Debug panel: [STORY AI] settings window (provider, model, tone, key, connection test) and
  [CHRONICLE] window (passages, ending, World Bible, rolling summary).

## Phase 6: destiny

- Each life is woven 4 to 7 Fate Threads at birth from the world's pool (10 low-fantasy
  threads), each with an age window. Only threads the world can fulfil are picked.
- A thread's window opening is a fated event: it interrupts skips and reveals the thread in the
  journal. Some threads bring a choice (take it, bargain, refuse); choices carry hidden
  defiance values and tags.
- Threads resolve as Fulfilled (met inside the window), Bent (met early) or Severed (refused,
  or the window closes unmet). Fulfilling eases defiance; bending and lapsing add to it.
  Fleeing a fight and talking foes down leave marks in the hidden defiance pattern.
- Hidden fate pressure: Omens (watchful omens each season), Correction (-2 Luck and sudden
  misfortunes), Fracture (-4 Luck, the Unwritten rarity starts to appear at 0.03%) and
  Severance: every open thread snaps and the player becomes Unwritten for good (no Luck
  penalty, Unwritten rarity at 0.2% on loot and awakening).
- Unwritten-tier content: The Blank Page (skill) and Unwritten Ink (material).
- Endings: Fulfilled, Bent, Broken, Unwritten or Unfinished, plus a templated ending text for
  play without the Story AI (Phase 7 will write the forged ending).
- Debug panel: [JOURNAL · DESTINY] window (discovered threads and choices only), a debug-only
  hidden-fate inspector with defiance buttons, and the ending in the death notice.
- Save format 6. Phase 5 saves are reported as outdated.

## Phase 5: gathering, study, crafting

- Knowledge: six fields (Herb Lore, Mining Lore, Wild Lore, Arcana, Alchemy, Smithing), levels
  0-10. Knowledge raises rarity ceilings (Rare at 0, Epic at 2, Legendary at 5, Mythic at 8)
  and floors (Uncommon at 4, Rare at 7), but never above what is actually there.
- Study action at settlements: 4 + Mind/2 XP an hour, scaled by age, doubled in towns, cities
  and libraries. Gathering and crafting also teach a little.
- Gather action: pick a material kind found here; one rarity roll per 2 hours on the material
  table with soft pity. Better gathering skills bring back more. Dangerous places can ambush
  you. Materials beyond your knowledge cannot be found at all.
- Crafting: 6 recipes (healing brews, provisions, mind tea, Elixir of Renewal, blades, armour).
  You choose the materials; the commonest one caps the result. Craft rolls use the craft table
  with soft pity. Novices fail 35% of the time and lose the materials; skill and knowledge
  bring that to 0. Advanced recipes stay hidden until your knowledge allows them.
- Gear: weapons add attack, armour soaks damage, both used in combat. Each piece is kept
  separately and can be refined +1 to +10 with ore at a forge. Odds fall with each level;
  from +3 a failure can weaken the piece or shatter it.
- New skills: Mining and Alchemy. 27 new items (gathered materials, brews, 10 gear pieces).
- Debug panel: [KNOWLEDGE] (study, gather, +1 level), [CRAFTING] and [GEAR] windows.
- Save format 5. Phase 4 saves are reported as outdated.

## Phase 4: combat

- Turn-based combat. Each round everyone acts once in Agility order; enemies faster than you
  strike before your turn. Actions: attack (basic Strike or a combat skill), item, defend,
  flee, talk and observe. Other actions are locked during a fight.
- Damage: skill power (+10% per skill level) plus the scaling stat, minus enemy defence, with
  85-115% variance. Weakness +50%, resistance -50%, critical hits (Luck) for 150%.
- Skill tags combine: two tags on consecutive turns form a combo for +30% (Flurry, Spellfire,
  Flame Edge, Ambush, Counterstrike, Counterblow, Radiance). Defending sets the guard tag.
- Defend halves damage and restores a little Stamina. Flee odds depend on Agility. Thinking
  foes can be talked down (Presence and social skills); Beast Tongue lets you talk to beasts.
  Observe shows HP, weaknesses and resistances; Eagle Eye and Truesight make it free.
- HP, Stamina and Focus pools: skills spend Stamina or Focus; pools recover over time (HP in a
  day, Stamina and Focus in 8 hours), never during a fight.
- Lasting injuries from heavy hits (concussion, cracked ribs, broken arm, deep scar, lost eye)
  lower stats until they heal; scars and lost eyes are permanent. A Mending Salve cures
  healable ones.
- Death at 0 HP ends the life (cause and date recorded) unless Iron Will (once per fight) or a
  Phoenix Feather (used up) saves you.
- Enemies are bound to regions by tier, never scaled to the player: 10 low-fantasy enemies from
  Giant Rat (tier 1) to Wyvern (tier 9). Ambushes on dangerous roads; an Explore action
  (4-hour blocks) can find fights. No random fights in Childhood.
- Loot: drops roll on the loot rarity table with soft pity; 20 items (consumables and trophy
  materials). Rarest find tracks items. Each life starts with 2 Minor Healing Draughts.
- Debug panel: [COMBAT] window, [INVENTORY] with Use buttons, Explore buttons in [MAP],
  pools and injuries in [STATUS], start-fight / give-item / set-HP tools, and a death notice.
- Save format 4. Phase 3 saves are reported as outdated.

## Phase 3: world and navigation

- Geography: regions contain locations (kind, danger 0-10, resources, residents) joined by
  routes with travel hours and danger. Hidden routes stay invisible and unusable until their
  condition (stat, world stat, skill, title, reputation, chapter, visited place) is met, then
  announce themselves once with [DISCOVERY].
- Travel action (daily speed). Road events roll on dangerous routes. Children cannot leave
  their home region. Visited and known places tracked.
- NPCs: every resident slot filled at birth, with role minimum ages. NPCs age and may die each
  season; a replacement takes up the role. Deaths are logged only for people you know or where
  you are. Talk (Presence and social skills set the odds) changes disposition and faction
  reputation; NPCs remember up to 12 things and recall you after a year apart.
- Companions: recruit someone with disposition 60+ once out of childhood (up to 2); they
  follow you; dismiss sends them home.
- 3 to 6 factions per world with reputation (-100..100).
- World generation: `generateWorld(template, seed)` builds regions, a connected route graph,
  factions, a hidden place and hidden shortcuts from a genre template. First template: low
  fantasy. The handmade test world now has a fixed map (Ashmere, Kingsford, Greyhollow, ...).
- Debug panel: choose the handmade or a generated world, plus [MAP], [PEOPLE] and [FACTIONS]
  windows (travel, talk, recruit, dismiss, reputation +/-10).
- Save format 3. Phase 2 saves are reported as outdated.

## Phase 2: character and rarity

- Rarity system: Common 60%, Uncommon 25%, Rare 10.5%, Epic 3.5%, Legendary 0.9%, Mythic 0.1%,
  Unwritten 0% (only with a granted weight). Exact integer odds out of 100,000.
- Soft pity per roll category (talent, skill, loot, material, craft, event): ramps after a dry
  streak, caps well below a guarantee. Luck nudges Uncommon+ odds by 1.5% per point (-15%..+30%).
  Floors and ceilings fold odds into the boundary tier (for knowledge and material caps later).
- Character: core stats (3d5 at birth), age-scaled Body and Agility, derived HP, Stamina and
  Focus, world stats (test world: Aether), Innate Talent rolled on the rarity table at birth.
- Growth: `train` and `practice` daily actions; chapter growth rates and talent/title
  multipliers; rising costs; rarer skills learn slower.
- Skills with levels and hidden-requirement evolutions at milestones; Awakening (a skill rarity
  roll) when Youth begins; titles with small passives; rarest find tracked for the Book of Lives.
- Content: genre-neutral talents (Common to Mythic) and titles, test-world skills, content
  integrity tests.
- UI: rarity colours (Unwritten glitch effect), [STATUS] window; debug panel gains growth
  controls, an extra Awakening roll, and a rarity lab with 100,000-roll simulations.
- Save format 2. Phase 1 saves are reported as outdated and can be abandoned.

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
