# Effects audit (2026-12-23)

Owner decision (Asmax, 2026-12-23, on the first pixelfx set, PR #841): "Wow it's amazing. We have to audit whole game and add this
effect for literally everything". This is the list, most often seen first. Drawing only: no rule, timing or server message changes.
Found by reading every call that draws or sounds an event (`FX.push`, `VFX.*`, `sndAt`, server news in `src/online.js`).

State: **good** (approved or already strong), **weak** (a ring, an arc, a dot), **none** (words or sound only). Lane A and B are the
two builders, split by files at the bottom.

## What is drawn first and what is dropped

A phone or a Steam Deck cannot show everything in a crowd. `VFX.px(..., { pri })` ranks each effect; when the list is full the lowest
rank makes room.

| `pri` | What | When it goes |
| --- | --- | --- |
| 4 | Danger: ground warnings, creature slams, breath, your own spells | Never dropped for anything below |
| 3 | Your blows, blows on you, your blood | Only for rank 4 |
| 2 | Other people's spells, arrivals | After ranks 0 and 1 |
| 1 | Other people's blows | At most 14 at once, 7 when frames are slow |
| 0 | Crafts, gathering, scenery, weather extras | First; not started at all when frames are slow |

Reduced effects drops ranks 0 and extra particles. Reduced gore turns blood to dark water, always.

## 1. Every fight

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Hit, wound, death, soul | good (#841) | keep | A |
| Weapon swing, miss, parry | weak offline, none online | steel arc, thrust; sparks for a parry | A |
| Bites and claws | wrong: steel sparks | claw marks, blood | A |
| Weapon specials (15) | none: a word | heavy dust, binding roots, sparks, blood, second arc | A |
| Poison on somebody | none: a number | bubbles and drips at each tick | A |
| Held, stunned, slowed, bleeding | none, or a brown rectangle | roots, drips | A |
| Creature slams and bosses | weak: one generic boom | the ground jumps over the whole circle | A |
| Creature missiles | weak: an orb | fire, poison and frost shots | A |
| Creature ward | weak: an ellipse | the player's ward look | A |
| Dragon breath | none | fire, frost, venom (`VFX.breath`) | A |

## 2. Magic and healing

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Fireball, heal | good, approved | keep | – |
| Lightning, moongate | good (#841) | keep; the other gate colours | A |
| Area cure, area ward, mark, recall, unlock, trap, banish, mirror | weak: rings | own looks | A |
| Summons | weak: ring | a dark gate on the ground | A |
| Potions, bandage, food, cures | none | short glow or drip in the potion's colour | A |
| Cinder flask | weak: red dot | thrown fire, burst | A |
| Raised from death | weak: ring | the raise light | A |
| Hiding, stealth | none | a wisp of dust | A |
| Bard songs, calming, taming | weak or none | notes on the air, a calm shimmer | A |
| Skill gain | none | none on purpose: too frequent | – |

## 3. Gathering and crafting

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Mining, chopping | done | stone chips, wood chips, dust | B |
| Fishing cast and catch | done | splash, ripples | B |
| Foraging, skinning | done | leaves; blood | B |
| Smithing, smelting, sawing | done | hammer sparks, embers, sawdust | B |
| Cooking, alchemy, tailoring | done | steam, coloured bubbles, thread | B |
| Townsfolk at the same work | done | the same, rank 0 | B |

## 4. Places

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Campfires, braziers, torches, hearths | still pictures | a moving flame over the painted prop (`VFX.FIRES`) | A |
| Forges | glow and smoke | the same flame | A |
| Candles, lanterns | still | a slow flicker | A |
| Doors, chests, locks | done | dust, a glint | B |
| Traps | done | spikes, gas, fire | B |
| Fountains, shore, water | done | drops; the surf is `src/water.js` | B |
| Ships | done | bow spray, rings in the wake (ships take no damage, so no sail tear) | B |
| Stairs, teleports | done | dust or gate light | B |
| House placed | done | dust along the walls | B |

## 5. Weather and season

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Rain, snow, fog, storm flash | done | rain splashes, puddle ripples, a far bolt; snow and fog keep their own look | B |
| Quiet weather | done | falling leaves, fireflies at night | B |

## 6. Events

| Event | Now | Plan | Lane |
| --- | --- | --- | --- |
| Altar champions, raids | weak: boom | the dark gate | A |
| Camps breaking, carts robbed | done | dust | B |
| Treasure dug up, rare find | done | flying earth, a quiet gleam | B |
| Quest done | done | a quiet gleam | B |
| Banner war standards taken | done | light in the side's colour | B |
| Hearthwake | done | muted fireworks | B |

## Spells, one by one (2026-12-23, second pass)

Every spell was filmed at the same six moments (`node tools/spellfx/gallery.js`, `tools/spellfx/sheet.py`). What was weak or alike, and what it has now.
A spell is told by its **shape** first and its colour second, and by **where** on the body it works.

| Spells | Was | Now |
| --- | --- | --- |
| Casting (all 64) | one thin ring, the same for every spell | the painted seal draws itself under the feet as the words are spoken, larger by circle; a charge grows at the hands and flares when ready; each school gathers its own motes |
| Arcane Arrow, Aether Bolt, Mindburst | one comet in three colours | a dart, a ball of force with arcs, a run of waves (`dart`, `orbit`, `pulse`); a flash at the hand on release |
| Stumble, Cloud Mind, Sap Strength, Threefold Curse | the same sinking smoke | ankles caught by roots; fog on the head; drops running out of the body; all of it on a seal |
| Fleet Agility, Fox Cunning, Giant Strength, Threefold Blessing, Night Sight | a thin ribbon, hard to see | wind round the feet; light at the brow; the ground thumps; a shaft of light from above |
| Rebounding Armor, Ward of Protection, Mirror Ward, Circle of Protection | 07 and 15 identical | a fire-coloured shell that spits sparks; a gold shell on a seal; a doubled shell; a large shell on the circle |
| Cure Venom, Circle of Cure | a ribbon | the venom is shaken out in green drops |
| Greater Mend | the lesser heal, slightly larger | the heal with a shaft of light and a seal |
| Inflict Poison, Inflict Harm | small | larger, with a cloud and bubbles; blood and red drops |
| Flame Pillar | flat code-drawn tongues | a painted column (`column`) |
| Delayed Explosion, Meteor Shower | code-drawn boom | a painted fire blast (`blast`); meteors fall as fireballs and each one bursts |
| Wall of Flame | flat tongues | the campfire's painted flame, two to a tile |
| Summons (8) | the same seal and gate | blades cut the air, the vortex arcs, air whirls, the daemon comes in a red shaft, earth breaks the ground, fire stands up as a column, water falls in drops |
| Mana drain and siphon, Recall, Mark, Blink, Borrowed Form, chest spells | thin | larger, with a second part each; the siphon is seen to arrive at the caster |

Kept on purpose: Cinderball, Forked Lightning, Chain Lightning, Earthshaker, the heal (approved), the walls of stone, venom, paralysis and aether, the moongate.
Cost: a spell plays two to four sheets, inside the same limits (`PXMAX` 40, ranks above). `column` and `blast` are `lazy` and are decoded while the spell is being cast (`WARM` in `src/spellfx.js`).
Memory, counted from the sheet sizes in `src/pixelfx-art.js` (width x height x 4 bytes): the three bolt sheets add 0.3 MB to what is always decoded (19.4 to 19.7 MB);
`column` and `blast` add 2.8 MB to what is decoded on first use (6.9 to 9.7 MB). With the world set (10.5 MB, all on first use) the most that can ever be decoded is
about 40 MB, which is the limit under "Files": the next large sheet has to replace one or be smaller. The "combat uses 23 MB" there dates from stage 2 and is out of date.

## Files

- **Lane A**: `src/spellfx.js`, `tools/pixelfx/sheets/combat.mjs`, `src/pixelfx-art.js` (generated), `envDraw` in `src/game.js`, the combat and spell hooks.
- **Lane B**: new `src/worldfx.js`, `tools/pixelfx/sheets/world.mjs`, `src/pixelfx-art-world.js` (generated), its own `own/*.js`; one-line hooks
  in `src/game.js` and `src/online.js` beside the gathering, crafting, door, chest, trap, ship and weather code. It calls `VFX.px` and never edits `src/spellfx.js`.
- Shared rules: ranks above; no pixelfx ground layers (they are drawn side-on); no star, ring, plus sign or confetti looks; world sheets `lazy: true`;
  both lanes together stay under 40 MB decoded (combat uses 23 MB, so world gets 12 MB).

Lane B's **done** rows are drawn by `src/worldfx.js`. Online the strokes of *other players* show too: the server says who began or ended
which work (`docs/server/GATHERING.md` "Seen at work") and the page keeps the rhythm itself (`others`).
