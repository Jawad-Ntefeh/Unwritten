# Balance notes

How to measure: open the live site with `#debug` and use the [BALANCE] window.

- **Life simulator:** bots play whole lives through the normal rules.
- **Stat pacing:** a greedy trainer's lives, measured against hidden potential.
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

1. _(Done in sweep 2.)_ **Destiny is almost always Broken.** No simulated life reached the Fulfilled or Unwritten
   ending.
   - Threads whose window closes unmet are Severed. Severed threads count toward Broken in the
     same way as threads the player refused.
   - So even a life that follows every choice ends Broken 68 to 90% of the time.
   - Options:
     - count threads that time ran out on as their own state (for example "Faded"), not toward
       Broken;
     - widen thread windows or lower their conditions;
     - hint the condition in the omen or journal text.
2. _(Done in sweep 2.)_ **Some thread conditions are out of reach.** "A Master's Path" needs a skill at level 6.
   Active bots reach a median best level of 4 (5 at most) by the end of their lives. Either
   lower the level to 4 or 5, or speed up skill growth past level 4.
3. _(Done in sweep 2.)_ **Unwritten is unreachable by choices alone.** Even bots that always pick the most defiant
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

## Sweep 2 (destiny tuning)

Seed `sweep`, low fantasy.

### What changed

- **New thread state, Faded.** A thread whose window closes unmet now Fades instead of being
  Severed.
  - Severed now means refused, or cut when the player becomes Unwritten.
  - Fading adds 3 hidden defiance (was 8), tagged "neglect".
  - The journal shows "faded"; the Book of Lives shows "slipped past".
  - The save schema goes to version 8.
- **Ending rules:**
  - Unwritten: the player was severed from fate.
  - Fulfilled: at least half of the threads fulfilled, none refused.
  - Broken: at least half refused.
  - Unfinished: at least half still pending or faded, and fewer than half met.
  - Bent: everything else.
- **Every thread now offers a choice.** Before, only 4 of 10 did, so defying fate had little to
  act on. Each new choice has an accept, a delay and a refusal option, with refusals at 14
  hidden defiance.
- **Fate pressure starts sooner.** Omens 12 (was 15), Correction 28 (35), Fracture 45 (60),
  Severance 65 (90).
- **"A Master's Path"** needs skill level 5 (was 6).
- **"Fire and Hammer"** has a longer window: 25% to 85% of the lifespan (was 30% to 70%).
- **Bots that follow fate now work toward revealed threads.** They spend up to 6 steps a
  season on a thread's goal, as a player reading the journal would.
  - Without this, the first sweep measured bots that never tried. That made threads look
    unreachable when most were not.
  - Fights are approached one tier at a time, and only with an attack skill to match.

### Results

| Bot / fate choices  | Lives | Endings                                            | Threads fulfilled / bent / severed / faded | Unwritten |
| ------------------- | ----- | -------------------------------------------------- | ------------------------------------------ | --------- |
| drifter             | 60    | Unfinished 100%                                    | 0 / 0 / 0 / 96%                            | 0%        |
| adventurer / follow | 40    | Fulfilled 75%, Bent 13%, Unfinished 13%            | 61 / 15 / 0 / 10%                          | 0%        |
| adventurer / random | 40    | Bent 35%, Unfinished 33%, Broken 33%               | 11 / 10 / 35 / 31%                         | 0%        |
| adventurer / defy   | 40    | Unwritten 48%, Broken 43%, Unfinished 10%          | 0 / 10 / 80 / 0%                           | 48%       |
| scholar / follow    | 40    | Fulfilled 68%, Unfinished 23%, Bent 10%            | 59 / 6 / 0 / 15%                           | 0%        |
| scholar / random    | 40    | Unfinished 40%, Bent 30%, Broken 28%, Fulfilled 3% | 14 / 5 / 33 / 38%                          | 0%        |
| scholar / defy      | 40    | Unwritten 60%, Broken 40%                          | 0 / 4 / 94 / 0%                            | 60%       |

Every design target passes. Each ending now matches how the life answered fate:

- Following fate and working toward it is usually Fulfilled.
- Mixed choices give a spread of Bent, Unfinished and Broken.
- Defying at every turn gives Unwritten or Broken.
- Letting the years pass gives Unfinished.

### Still open

- **"Fire and Hammer" (craft a Rare item) is the hardest thread.** It is fulfilled about 1 time
  in 4 by adventurers who pursue it, and never by scholars in this sweep.
  - The cause is in crafting: a craft cannot come out rarer than its least rare material, so
    it needs Rare materials in every slot and then a Rare roll.
  - Options: lower the goal to Uncommon, or let knowledge lift the material cap.
- **Scholars who follow fate still die in fights about half the time.** This comes from the
  enemy curve (finding 4 of sweep 1), not from destiny: Cave Trolls wait in danger-5 places,
  including places scholars go to gather.

## Sweep 3 (progression pacing)

Seed `pacing` for the pacing table; seed `sweep` for the bots. Low fantasy (the only genre).

### What changed

- **Stats take a lifetime.** On the old rules, "Train a week" had no cost but time, and
  Childhood grew fastest (x1.5). About 100 clicks took a newborn to the +50 training cap by
  age 5 or 6: raw Body about 60, six times an ordinary adult.
- **New growth rules** (src/engine/growthConfig.ts):
  - Hidden potential per stat.
  - Age caps of 35%, 75% and 100% of potential.
  - Diminishing returns.
  - Training costs Stamina or Focus and tires.
  - Everyday growth toward an ordinary adult.
  - Rarity-rolled level-up gains.
- **Bots play like sensible people.** Adventurers keep to safe roads until Body and Agility
  reach 8, train Body and Agility, and seek fights no deeper than their body can take. Before
  these changes they died in fights in 42 to 57% of lives, because they wandered into danger
  as children.

### Pacing (greedy trainer: a week on its best stat every season, 500 lives)

| Lives            | n   | Childhood, highest stat | End of Youth, trained stat | Prime peak, trained stat | Peak 85–95% | 100% | Past potential |
| ---------------- | --- | ----------------------- | -------------------------- | ------------------------ | ----------- | ---- | -------------- |
| All              | 500 | 33% (max)               | 63% (p10 62, p90 65)       | 88% (p10 87, p90 90)     | 99.6%       | 0%   | 0%             |
| Common talent    | 273 | 33%                     | 63%                        | 89%                      | 100%        | 0%   | 0%             |
| Uncommon talent  | 134 | 33%                     | 63%                        | 88%                      | 100%        | 0%   | 0%             |
| Rare talent      | 62  | 33%                     | 64%                        | 89%                      | 100%        | 0%   | 0%             |
| Epic talent      | 26  | 33%                     | 62%                        | 88%                      | 92%         | 0%   | 0%             |
| Legendary/Mythic | 5   | 32%                     | 63%                        | 88%                      | 100%        | 0%   | 0%             |

- Training every week without pause (a probe, 4 lives): about 32% of potential at age 4,
  70% at 20, 93% in Prime. Rest matters, but constant work still pays.
- No training at all: stats sit at 7 to 14 at age 60, around an ordinary adult.
- Past birth potential: 0 of 150 adventurer lives and 0 of 150 scholar lives.
  Breakthroughs (Legendary or Mythic level-up rolls, Epic+ talents, Unwritten) raise the
  ceiling, but the stat must still grow into it.

### Bots (40 lives each, drifter 60)

| Bot / fate choices  | Median age | Died in combat | Endings                                  | Unwritten |
| ------------------- | ---------- | -------------- | ---------------------------------------- | --------- |
| drifter / follow    | 77         | 0%             | Unfinished 100%                          | 0%        |
| adventurer / follow | 67         | 47.5%          | Fulfilled 78%, Unfinished 18%, Bent 5%   | 0%        |
| adventurer / random | 72         | 32.5%          | Unfinished 50%, Broken 25%, Bent 20%     | 5%        |
| adventurer / defy   | 72         | 40%            | Unwritten 63%, Broken 38%                | 62.5%     |
| scholar / follow    | 74         | 27.5%          | Fulfilled 63%, Unfinished 30%, Bent 8%   | 0%        |
| scholar / random    | 77         | 5%             | Unfinished 50%, Broken 30%, Bent 18%     | 0%        |
| scholar / defy      | 77         | 10%            | Unwritten 65%, Broken 33%, Unfinished 3% | 65%       |

Every design target passes.

### Still open

- Adventurers who follow fate are just under the "fewer than half die in a fight" line
  (47.5%). The enemy curve (sweep 1, finding 4) is still the main cause.
- Skill growth still uses the old Childhood-fastest multiplier (chapters.ts growthRate).
  Practice now costs Stamina or Focus, which slows skills by about a third.

After any change, re-run the same settings and add a new sweep section here.

## Sweep 4: manga pacing (the saga bot)

The life now plays as manga chapters (src/engine/saga.ts): each choice is a montage of a
season to three years under the same hourly growth rules, so no growth number changed. A
new `saga` bot plays one chapter at a time, choosing among the scene's options at random
(no hunts while below half HP). Low fantasy, 12 lives, fate answered at random:

| Measure                                                    | Result             |
| ---------------------------------------------------------- | ------------------ |
| Median age at death                                        | 79                 |
| Actions per life (chapters, fight turns, fate's questions) | median 72 (63–102) |
| Fights per life                                            | median 11          |
| Died in combat                                             | 0%                 |
| Refused actions                                            | 0%                 |

Under the old sandbox flow a life took hundreds of clicks. New targets: `saga-chapters`
(median 20 to 90 actions) and `saga-deaths` (fewer than half die in a fight), both passing.

### Still open

- Nobody dies in a fight yet: hunts move only one danger step past the strongest foe beaten.
  A Grim tone or a riskier hunt choice could raise the stakes later.
