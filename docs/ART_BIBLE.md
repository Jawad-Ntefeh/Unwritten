# Unwritten Art Bible

All UI and image prompts follow this document. Code that implements it:

- UI tokens and fonts: `src/ui/global.css`, `src/ui/theme/` (text size, reduced motion, genre accent)
- Genre looks (accent, palette, light, tone): `src/content/genreLooks.ts`
- Rarity: `src/ui/system/rarity.module.css`, `src/ui/system/RarityText.tsx`, `src/ui/system/Reveal.tsx`,
  `src/ui/system/SystemNotices.tsx`
- Fate glitches: `src/ui/system/fate/` (preview every effect in #debug, "Effects preview")
- Image prompts: `src/ai/art/prompts.ts`, `src/ai/art/style.ts`, character lock in
  `src/ai/art/lock.ts`; illustration frames in `src/ui/art/`

## Pillars

- **The System is always there.** It has the same structure in every world.
- **Illustrations are events.** They appear only at key moments.
- **Rarity is visible at a glance.**
- **Fate glitches.** Glitch effects are used ONLY for fate pressure and Unwritten.
- **Each world has its own light:** a genre accent and an art palette.
- **Readable first.**

## UI tokens

All of these are CSS variables. The accent variable is swapped per genre.

| Token          | Value                                       |
| -------------- | ------------------------------------------- |
| Background     | `#07090D`                                   |
| Panel          | `rgba(10,16,24,0.80)` + 8px backdrop blur   |
| Panel edge     | 1px accent at 60% + 12px accent glow at 25% |
| Default accent | `#4FD8FF`                                   |
| Text           | `#E6EEF5`                                   |
| Quiet text     | `#8A9BB0`                                   |
| Danger         | `#FF5A5F`                                   |
| Success        | `#5BE49B`                                   |

## Type

Fonts are self-hosted via @fontsource. There are no external font requests.

- **Headers and System labels:** Rajdhani SemiBold, uppercase, 0.08em tracking, in brackets: `[STATUS]`.
- **Body:** Inter, 17px on desktop and 16px on phone, line-height 1.6, at most about 70 characters per line.
- **Numbers:** JetBrains Mono.

## Components

- **Status window:** core stats on the left, derived stats on the right, world stats below a divider, small bars.
- **System notification:** slides from the top, holds 3s, fades. Format: `[HEADER] Message - Tier`.
- **Story panel:** no edge, text on the background.
- **Choice list:** full-width rows with an index number, the text, and quiet metadata on the right. Accent edge on hover and focus.
- **Combat panel:** enemy at the top, player at the bottom, action grid between, turn order as small portraits.
- **Journal:** tabs Destiny, People, Knowledge, Book of Lives.

## Motion

- Fade + rise 8px over 180ms, no bounce.
- Glows pulse only for rarity or fate.
- Respect `prefers-reduced-motion` and an in-game reduced-motion setting.

## Rarity

| Tier      | Colour               | Frame                            | Pips                    | Reveal                                                             |
| --------- | -------------------- | -------------------------------- | ----------------------- | ------------------------------------------------------------------ |
| Common    | `#9AA3AD`            | thin square edge                 | 1                       | plain log line                                                     |
| Uncommon  | `#4ADE80`            | clipped corners                  | 2                       | log line with tier tag                                             |
| Rare      | `#3B9BFF`            | double edge                      | 3                       | notification with blue glow                                        |
| Epic      | `#B36BFF`            | double edge with glowing corners | 4                       | centred panel with purple pulse, ~1.2s                             |
| Legendary | `#FFC53D`            | ornate edge with light rays      | 5                       | screen dims, gold rays, panel scales in, click to continue, ~2.5s  |
| Mythic    | `#FF4D4D`            | ornate edge with burning shimmer | 6                       | brief shake, red shockwave, header types on, ~3.5s                 |
| Unwritten | shifting black/white | broken, self-redrawing edge      | a glyph instead of pips | UI glitches to monochrome; the tier name is typed, erased, retyped |

- Names are always in their tier colour.
- Every icon, slot and skill card has a frame and pips.
- Rarity colours are used for nothing else.

## Fate glitches

- **Omens:** rare single-letter flickers in System headers (under 150ms). Occasional half-second static before a notification.
- **Correction:** fate messages get a red-gold edge pulse. Headers flicker `[DESTINY]` behind `[QUEST]`.
- **Fracture:**
  - brief horizontal tear lines;
  - letters swap to symbols and back;
  - messages correct themselves;
  - a faint monochrome shimmer on off-fate choices.
- **Severance:** one full-screen event: freeze, glass crack, and the header rewrites `[DESTINY]` to `[UNWRITTEN]`. Afterwards every System window keeps a thin white second edge.
- **Unwritten items:**
  - the frame redraws every few seconds;
  - the colour cycles black/white;
  - stat lines are partly corrupted until hovered or tapped.
- Never corrupt story text.
- Reduced motion replaces glitches with static monochrome markers.

## Image prompts

A prompt is assembled in this order: master style, genre palette line, moment template, negative prompt. When the provider has no negative prompt, the negative prompt becomes "Avoid: ...".

**Master style:** "Modern Korean webtoon (manhwa) illustration. Clean, confident ink line art with varied line weight. Cel shading with two or three tone steps. Dramatic rim lighting and strong light sources. Cinematic composition with a clear focal point. High contrast, crisp details, expressive faces and dynamic poses. Glowing energy or technology effects where relevant. Single illustration, no text, no speech bubbles, no panel borders, no UI elements."

**Negative:** "photorealistic, 3D render, painterly oil texture, blurry, low detail, extra fingers, deformed hands, text, letters, logo, watermark, signature, frame, border, speech bubble, collage, multiple panels"

### Formats

| Use                                                                | Ratio | Size      |
| ------------------------------------------------------------------ | ----- | --------- |
| World reveal                                                       | 16:9  | 1344x768  |
| Scene panel (boss, major event, Severance)                         | 2:3   | 832x1216  |
| Portrait (player, major NPC)                                       | 1:1   | 1024x1024 |
| Item or skill (on a plain dark background inside its rarity frame) | 1:1   | 768x768   |

Use the nearest supported size, then crop. Never stretch.

### Moment templates

- **World reveal:** establishing shot, world hook, 2 or 3 landmarks, palette, tone.
- **Player portrait:** head and shoulders, appearance lock, age, chapter line, outfit, mood, soft palette background.
- **NPC first meeting:** portrait, role, appearance, attitude to the player, location.
- **Boss:** low angle, towering, fills the frame, location, light.
- **Item or skill:** a single object, centred, on a dark background, with glowing accents in its tier colour, no hands.
- **Major event:** the player at the peak moment of the action, location, others present.
- **Severance:** the player as glowing fate threads snap, the sky cracks like glass, black-and-white light breaks through the palette, defiant awe.

Never name or imitate any existing series, artist or character.

## Character lock

At birth, store these in the World Bible:

- species/race
- build
- skin
- hair
- eyes
- distinguishing marks
- colour motif
- signature item

Send them with every image of the player. Injuries and status changes are appended, never silently removed.

Make a new portrait at each life chapter, with an age line:

| Chapter   | Age line                |
| --------- | ----------------------- |
| Childhood | small child             |
| Youth     | teenager or young adult |
| Prime     | full strength           |
| Decline   | lines and greying       |
| Twilight  | elderly                 |

If the provider accepts reference images, send the latest portrait too.

## Genres

| Genre              | UI accent | Palette and light                                               | Tone                    |
| ------------------ | --------- | --------------------------------------------------------------- | ----------------------- |
| High fantasy       | `#F2E3C6` | sunlit greens, warm stone, gold trim, golden hour               | heroic, hopeful         |
| Cultivation        | `#2EC4B6` | ink-wash mist, jade, crimson, white robes, soft light, qi glows | bright, sometimes comic |
| Creature collector | `#FF8A65` | saturated meadows, clear skies, bold creature colours, midday   | playful                 |
| Cyberpunk          | `#FF3EA5` | night rain, neon magenta and cyan, wet reflections              | gritty, stylish         |
| Post-apocalypse    | `#E07A3F` | dust, rust, bleached sky, harsh low sun                         | bleak, resilient        |
| Dungeon tower      | `#C9F2FF` | dark stone, torchlight, deep shadows                            | tense                   |
| Cosmic horror      | `#C8E64B` | desaturated greys and greens, fog, wrong skies, dim             | dread                   |
| Space frontier     | `#4FD8FF` | cold blues, star fields, metal, white rim light                 | vast, lonely            |

**Grim story tone:** darker shadows, heavier weather, visible wear, 15% lower saturation.

## Rules

- Every illustration sits inside a thin accent edge.
- While an image is generating, show a styled placeholder: the genre gradient with a soft System pulse.
- If generation fails, show a clean text-only layout.
- Cache every image, and never regenerate one already seen.
- No text inside images.
- **Accessibility:**
  - Body text contrast is at least 4.5:1.
  - Rarity is shown by frame, pips and name, not by colour alone.
  - Text size is adjustable, and changing it never breaks the layout on desktop or phone.
