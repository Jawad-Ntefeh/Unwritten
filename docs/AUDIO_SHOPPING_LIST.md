# Audio shopping list

The game is ready for music and ambience, but no files could be downloaded from the build
environment. Until a genre has its files, it plays a synthesized pad in its own key. This
list says what to get for each genre and the exact file name each one needs.

**These are candidates, not checked picks.** They come from search results; nobody has
opened the pages or listened to them yet. Before you upload anything:

1. Open the page and check that the licence line says **CC0** (or "Public Domain"). If it
   says CC-BY, OGA-BY, GPL or NC, skip it: only CC0 is allowed.
2. Listen. If it does not suit the mood, any other CC0 track works. Search
   [OpenGameArt with the CC0 filter](https://opengameart.org/art-search-advanced?field_art_type_tid%5B%5D=12&field_art_licenses_tid%5B%5D=4)
   or the [HoliznaCC0 profile on Free Music Archive](https://freemusicarchive.org/music/holiznacc0).
   Pixabay music and Kevin MacLeod tracks are **not** CC0.

## How to add a file

1. Download it. If it is not MP3 (many are OGG or WAV), convert it to **MP3 at 128 kbps** in
   any browser-based converter. If it has an intro and a separate loop, use the loop.
2. On GitHub, open `public/audio/<folder>/`, choose **Add file > Upload files**, drop the
   file in, rename it to the exact name below **before** you upload (or upload, then edit
   the name), and commit.
3. Add one line for it to `docs/AUDIO_CREDITS.md` (Add file is not needed: open the file and
   press the pencil):
   ``- `audio/<folder>/<file>.mp3`: "<title>" by <author>, <page URL>, CC0 1.0``
   A test fails if a file has no credit line.
4. After the site redeploys (a few minutes), start a life in that genre, or use #debug >
   Sound board > pick the genre > a track type.

Files can be added one at a time, in any order. A missing file uses the synthesized pad,
and nothing needs a code change.

Each folder takes six files: `ambience.mp3` (sound bed, no music), `explore-1.mp3`,
`explore-2.mp3`, `combat.mp3`, `boss.mp3` and `sorrow.mp3`.

## High fantasy: `public/audio/high-fantasy/`

The only genre a life can start in today, so do this one first.

| File            | Candidate                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Forest Ambience](https://opengameart.org/content/forest-ambience) (TinyWorlds; seamless loop)                                                    |
| `explore-1.mp3` | [Medieval: The Bard's Tale](https://opengameart.org/content/medieval-the-bards-tale) (RandomMind)                                                 |
| `explore-2.mp3` | [Fairy Adventure](https://opengameart.org/content/fairy-adventure)                                                                                |
| `combat.mp3`    | [JRPG Pack 5: Action](https://opengameart.org/content/jrpg-pack-5-action) (SubspaceAudio / Juhani Junkala), the most orchestral track in the pack |
| `boss.mp3`      | [Boss Battle Music](https://opengameart.org/node/84428) (SubspaceAudio; loops seamlessly)                                                         |
| `sorrow.mp3`    | [Vampire's Piano](https://opengameart.org/content/vampires-piano) (TAD) or [Remembrance Loop](https://opengameart.org/content/remembrance-loop)   |

## Cultivation: `public/audio/cultivation/`

| File            | Candidate                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Park ambiences](https://opengameart.org/content/park-ambiences), the open-field recording with wind                                                                               |
| `explore-1.mp3` | [Chinese Game Music](https://bitemegames.itch.io/chinese-game-music) (BiteMe Games; guzheng, flute and drums; set the price to 0), the calmer of its two tracks, "looping" version |
| `explore-2.mp3` | [JRPG Pack 4: Calm](https://opengameart.org/content/jrpg-pack-4-calm) (SubspaceAudio), the most Eastern-sounding track                                                             |
| `combat.mp3`    | [Chinese Game Music](https://bitemegames.itch.io/chinese-game-music), the faster track, "looping" version                                                                          |
| `boss.mp3`      | [Samurai Nights](https://opengameart.org/content/samurai-nights) (erhu; check the licence, it was not shown in search)                                                             |
| `sorrow.mp3`    | [Catmint](https://opengameart.org/content/catmint) (Kistol; gentle, bittersweet piano)                                                                                             |

## Creature collector: `public/audio/creature-collector/`

| File            | Candidate                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| `ambience.mp3`  | [Birds and Wind / ambient sounds](https://opengameart.org/content/ambient-sounds) (meadow birds and breeze)  |
| `explore-1.mp3` | [JRPG Pack 1: Exploration](https://opengameart.org/content/jrpg-pack-1-exploration) (SubspaceAudio), track 1 |
| `explore-2.mp3` | [JRPG Pack 1: Exploration](https://opengameart.org/content/jrpg-pack-1-exploration), another track           |
| `combat.mp3`    | [5 Chiptunes (Action)](https://opengameart.org/comment/97025) (Juhani Junkala), "Level 1"                    |
| `boss.mp3`      | [4 Chiptunes (Adventure)](https://opengameart.org/comment/70103) (Juhani Junkala), "Boss Fight"              |
| `sorrow.mp3`    | [Happy Days (Sad Loop Music)](https://opengameart.org/node/171187) (IntelligentGene) or another CC0 sad loop |

## Cyberpunk: `public/audio/cyberpunk/`

| File            | Candidate                                                                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Rain on Window Loop](https://opengameart.org/content/rain-on-window-loop) (short; it loops). No CC0 city-traffic loop turned up; add one later if you find it |
| `explore-1.mp3` | [Synthwave 4k](https://opengameart.org/node/187016) (The Cynic Project)                                                                                        |
| `explore-2.mp3` | [Corrupt Data Stream](https://opengameart.org/content/corrupt-data-stream) (dark ambient, cyberpunk)                                                           |
| `combat.mp3`    | "Synthwave 421k" (The Cynic Project, OpenGameArt; search its title)                                                                                            |
| `boss.mp3`      | [Paranoid Truth](https://opengameart.org/content/paranoid-truth)                                                                                               |
| `sorrow.mp3`    | [Emotional piano loop](https://opengameart.org/content/emotional-piano-loop) (extenz)                                                                          |

## Post-apocalypse: `public/audio/post-apocalypse/`

The weakest list: search found no CC0 "wasteland" music. Search OpenGameArt (CC0) for
"wasteland", "desert", "industrial" or "western guitar".

| File            | Candidate                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Rain and thunders](https://opengameart.org/content/rain-and-thunders), or a CC0 desert-wind loop                             |
| `explore-1.mp3` | [The Edge of Nowhere](https://freemusicarchive.org/music/holiznacc0/a-small-town-on-pluto/the-edge-of-nowhere-2) (HoliznaCC0) |
| `explore-2.mp3` | [Orphaned Media](https://freemusicarchive.org/music/holiznacc0/orphaned-media) (HoliznaCC0), a sparse track                   |
| `combat.mp3`    | [Boss Battle #2](https://opengameart.org/node/192064) (symphonic metal; the files in its ZIP have swapped names)              |
| `boss.mp3`      | Any CC0 industrial or heavy-drum track                                                                                        |
| `sorrow.mp3`    | [The Empty Road (piano loop)](https://opengameart.org/content/theemptyroadpianoloop)                                          |

## Dungeon tower: `public/audio/dungeon-tower/`

| File            | Candidate                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Dark Cavern Ambient](https://opengameart.org/content/dark-cavern-ambient) (Paul Wortmann), the loop file     |
| `explore-1.mp3` | [Dungeon Ambience](https://opengameart.org/content/dungeon-ambience) (yd)                                     |
| `explore-2.mp3` | [Loopable Dungeon Ambience](https://opengameart.org/content/loopable-dungeon-ambience) (check the licence)    |
| `combat.mp3`    | [JRPG Pack 5: Action](https://opengameart.org/content/jrpg-pack-5-action), a darker track than high fantasy's |
| `boss.mp3`      | "Epic Boss Battle [Seamlessly Looping]" (Juhani Junkala, OpenGameArt; check the licence)                      |
| `sorrow.mp3`    | [Sadness](https://opengameart.org/content/sadness) (Kistol)                                                   |

## Cosmic horror: `public/audio/cosmic-horror/`

| File            | Candidate                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Ambience Pack 1: Sci-fi Horror](https://opengameart.org/content/ambience-pack-1-sci-fi-horror), the most muffled drone          |
| `explore-1.mp3` | [Gamer Soundtrack: Haunted Mansion](https://freemusicarchive.org/music/holiznacc0/gamer-soundtrack-haunted-mansion) (HoliznaCC0) |
| `explore-2.mp3` | [Grave Yard Magic](https://freemusicarchive.org/music/holiznacc0/depression/grave-yard-magic) (HoliznaCC0)                       |
| `combat.mp3`    | [Stranger Than Fiction](https://freemusicarchive.org/music/holiznacc0/stranger-than-fiction-halloween-sci-fi) (HoliznaCC0)       |
| `boss.mp3`      | [Lonely Witch](https://opengameart.org/content/lonely-witch-horrorpen-of-far-different-nature) (check the licence)               |
| `sorrow.mp3`    | [Remembrance Loop](https://opengameart.org/content/remembrance-loop) (beardalaxy), if high fantasy used Vampire's Piano          |

Skip anything from "HoliznaPATREON": those are not CC0.

## Space frontier: `public/audio/space-frontier/`

| File            | Candidate                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ambience.mp3`  | [Space Graveyard: Ambient Track](https://opengameart.org/content/space-graveyard-ambient-track) (TinyWorlds)                                                                |
| `explore-1.mp3` | [Outer Space Loop](https://opengameart.org/content/outer-space-loop) (wipics)                                                                                               |
| `explore-2.mp3` | [Cosmic Navigation](https://opengameart.org/content/cosmic-navigation)                                                                                                      |
| `combat.mp3`    | [Space Echo](https://opengameart.org/content/space-echo) (Centurion_of_war)                                                                                                 |
| `boss.mp3`      | [Tiny Plastic Video Games for Long Anxious Space Travel](https://freemusicarchive.org/music/holiznacc0/tiny-plastic-video-games-for-long-anxious-space-travel) (HoliznaCC0) |
| `sorrow.mp3`    | [Pondering the Cosmos](https://opengameart.org/content/pondering-the-cosmos)                                                                                                |
