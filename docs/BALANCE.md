# Balance notes

How to measure: open the live site with `#debug` and use the [BALANCE] window.

- **Life simulator:** bots play whole lives through the normal rules.
- **Fight simulator:** one enemy against many people of a chosen age.

The same settings always give the same numbers. Results download as CSV or JSON.
The design targets live in `src/balance/targets.ts`.

## Sweep 1 (Phase 10, low fantasy)

Seed `sweep`; every life in its own world. "Active" means the adventurer and scholar bots.

| Bot / fate choices  | Lives | Median age at death | Died in a fight | Threads fulfilled / bent / severed | Endings                             |
| ------------------- | ----- | ------------------- | --------------- | ---------------------------------- | ----------------------------------- |
| drifter / follow    | 100   | 76 (64–91)          | 0%              | 0 / 0 / 95%                        | Broken 100%                         |
| adventurer / follow | 60    | 71 (13–90)          | 38%             | 14 / 8 / 56%                       | Broken 68%, Unfinished 23%, Bent 8% |
| adventurer / defy   | 60    | 71 (13–90)          | 42%             | 2 / 8 / 72%                        | Broken 83%, Unfinished 15%, Bent 2% |
| scholar / follow    | 60    | 74 (12–90)          | 17%             | 18 / 5 / 69%                       | Broken 90%, Unfinished 8%, Bent 2%  |
| scholar / defy      | 60    | 74 (12–90)          | 18%             | 11 / 5 / 76%                       | Broken 93%, Unfinished 7%           |

Fights (30 people each; W/F/D = won / fled / died, in %):

| Enemy (tier)                                          | Untrained, 16 | Untrained, 40 | Adventurer-raised, 30 |
| ----------------------------------------------------- | ------------- | ------------- | --------------------- |
| Giant Rat, Wolf, Wild Boar, Bandit, Hill Raider (1–4) | 100 / 0 / 0   | 100 / 0 / 0   | 100 / 0 / 0           |
| Bog Wight (5)                                         | 97 / 0 / 3    | 100 / 0 / 0   | 100 / 0 / 0           |
| Cave Troll (6)                                        | 13 / 43 / 43  | 20 / 63 / 17  | 97 / 0 / 3            |
| Stone Golem (7)                                       | 50 / 43 / 7   | 57 / 33 / 10  | 63 / 37 / 0           |
| Shadow Stalker (8)                                    | 30 / 0 / 70   | 47 / 0 / 53   | 43 / 7 / 50           |
| Wyvern (9)                                            | 0 / 0 / 100   | 0 / 0 / 100   | 13 / 20 / 67          |

### What holds

- **Life length:** every life ends. Old age takes people at 64 to 91, with a median of 76, against
  70 to 90 year lifespans. That fits the 30 to 100+ promise.
- **Rarity is heavy:** in 340 lives the rarest find was Legendary twice and Mythic never. The
  Innate Talent spread matches the odds table (also checked by a test).
- **Bots play legally:** the engine refused 0 to 4% of bot actions, and every refusal was
  handled.

### What the numbers suggest (decisions for the owner)

1. **Destiny is almost always Broken.** No simulated life reached the Fulfilled or Unwritten
   ending.
   - Threads whose window closes unmet are Severed. Severed threads count toward Broken in the
     same way as threads the player refused.
   - So even a life that follows every choice ends Broken 68 to 90% of the time.
   - Options:
     - count threads that time ran out on as their own state (for example "Faded"), not toward
       Broken;
     - widen thread windows or lower their conditions;
     - hint the condition in the omen or journal text.
2. **Some thread conditions are out of reach.** "A Master's Path" needs a skill at level 6.
   Active bots reach a median best level of 4 (5 at most) by the end of their lives. Either
   lower the level to 4 or 5, or speed up skill growth past level 4.
3. **Unwritten is unreachable by choices alone.** Even bots that always pick the most defiant
   answer reached it 0% of the time. Defiance comes only from the choices threads offer, and
   most threads are missed before they ask. Raise the defiance per refusal, or add other
   defiance acts.
4. **The enemy curve is flat, then a cliff.**
   - Tiers 1 to 5 are near-certain wins, even for an untrained 16-year-old.
   - Tier 6 is a coin flip without training.
   - Tier 8 (Shadow Stalker) kills half of trained 30-year-olds.
   - Shadow Stalker and Wyvern cause most of the adventurers' 38 to 42% combat deaths.
   - Options: raise attack and HP for tiers 3 to 5; soften tier 8; or make fleeing more
     likely against much stronger enemies.
5. **Age barely matters for untrained people.** An idle 16-year-old and an idle 25-year-old
   fight identically. By 40 they are only slightly better. Growth comes almost entirely from
   training, which is fine if intended.

Re-run the same settings after any change and add a new sweep section here.
