# Optional quests online (MP-05-10)

Online, Abeerdoom's skill tutorials, (MP-05-10b) the Quay's guild quests and (MP-05-10c) the beacon errand are the server's, on the offline game's own rules:
`src/game.js` (`GQD`, `gqAccept`, `gqClaim`, `gqMore`, `questEvent`, `stepDone`, `tutTick` / `tutSpawn`, `killMon`, `gatherTool`,
`pickLoan`, `tongsLoan`; for the beacon `qaccept`, `qwick`, `questCrabKilled`, `useBeacon`, `qturn`). Code: `server/src/world/quests.ts` (the pure
rules), `World.questCounter`, `questHappened` and `drillStep` (`server/src/world/world.ts`), `Population.practiceAt`
(`server/src/world/creatures.ts`). Data: `server/data/resources.json` `quests`, exported by `tools/export-world.py` from the
build (`src/online.js` `onQuestSource`). Tests: `tests/server/unit/quests.test.ts`, `tests/server/quests.test.ts` (over the
gateway and PostgreSQL).

## The quests

Every quest also pays 10 black pearls and 10 nightshade to a character with Magery 30 or more when it is handed in (owner, 2026-12-31;
`SF.QUEST_REAG` and `SF.questGoods` in `src/rules.js`, used by the game and the server). Each quest pays once, so this never repeats. The first eight errands such a character hands in also pay 100 gold
more (2027-01-02; `SF.QUEST_MAGE_GOLD`, `SF.questGold`); RM1 and RM2 neither pay it nor count. A letter
kept (LT1 `keep`) is paid by nobody. The table shows the rewards without it.

| Id | Giver | Needs | Steps | Reward |
| --- | --- | --- | --- | --- |
| RM1 Rats at the Market | nobody (`auto`): the page of a new character asks for it on arrival and for its pay when it is done | a Greenhand with no work yet, in Abeerdoom | put down 3 market rats, by any blow or spell of yours | 15 gold and a leather cap |
| RM2 The Big One | nobody (`auto`): asked for as RM1 is paid | a Greenhand who has done RM1 and not met the king | put down the big grey rat in the lane to the castle | 25 gold and leather gloves |
| LT1 The Stolen Letter | Sergeant-at-arms Roderic Hale | nothing | the letter thief outside the North Gate, by any blow, spell or pet of yours; the letter from his body | returned to Hale 35 gold and 5 bandages, or sold to Nell Cutter 50 gold (act `sell`), or kept (act `keep`): one of the three, `docs/design/STOLEN_LETTER.md` |
| FI1 First Iron | Greta Delve, mine foreman | Mining 0 | (a pickaxe if none) 3 iron ore from the King's Mine face; smelt 1 iron bar; show a bar (you keep it) | 20 gold and a pickaxe |
| BW1 A Blade for the Watch | Sergeant-at-arms Roderic Hale | Swordsmanship 0 | a melee weapon in hand (Hale lends a practice sword to a recruit with none); 2 barracks rats in the yard by your own blade | 15 gold and 5 bandages |
| CG1 The Cemetery Gate | Hale, after BW1 | Swordsmanship 0 | the restless skeleton at the cemetery gate, by your own blade | a purse of 15 gold on its body, and 15 gold from Hale |
| ED1 An Edge for Hammer & Mail | Tobias Ironhand | Blacksmithy 10 | forge an iron dagger at an Abeerdoom anvil (3 bars, 3 straps and tongs if you have none are handed over); give Tobias that dagger | 20 gold and tongs |
| M1 A Vein by the Water | Dena, assaymaster (Saltmarsh Quay) | Mining 0 | 3 iron ore from a marked Quay face; smelt 1 iron bar; show a bar (you keep it) | 12 gold |
| S1 Holdfast | Mara, quay smith (Saltmarsh Quay) | Blacksmithy 0 | an iron bar in the pack; forge 8 iron rivets; give Mara 4 iron rivets | 15 gold and the supply ledger |
| LQ1 A Light for the Quay | Quaywarden Brann (Saltmarsh Quay) | nothing | the wreck crab at the Shore Beacon (your own, by any blow or spell of yours); the beacon lit with the dry wick he gives | 40 gold and 5 bandages |
| BK1 A Safe Place for Gold | Aldous Penwright, West Bank banker | none | deposit gold in the bank box (coins only: goods, worn pieces and bank notes do not count); take something out | 10 gold (20 gold handed over on Accept to deposit) |
| FP1 A Fair Price | Hal Brightwater, provisioner | none | buy anything at his counter; sell something back | 10 gold (20 gold on Accept) |
| BD1 Binding Wounds | Brother Cael, healer | none | carry 2 bandage treatments through (a cure or a raising does not count) | 10 gold and 5 bandages (3 bandages on Accept) |
| LS1 A Lesson Paid For | Sister Ilse, healer | none | buy one lesson from any teacher | 10 gold (20 gold on Accept) |
| MG1 A First Spell | Magister Vell Arrant, mage | Magery 1.1 | cast any spell (a released cast) | 15 gold, 10 black pearls and 10 nightshade (reagents on Accept) |
| TM1 A Gentle Hand | Rolf Tanager, stablemaster | none | tame a hare or a rat | 15 gold |
| WM1 Stand and Stand Down | Roderic Hale | none | enter war mode; return to peace | 10 gold |
| LW1 The King's Peace | Roderic Hale | none | open Brother Cael's counter (speak to him) | 10 gold |

| TJ1 Timber for the Hearth | Edwin Hartwood, joiner | none | fell 3 logs (a hatchet on Accept if you hold none) | 12 gold |
| FS1 A Line in the Water | Dunstan Reel, fishmonger | none | land 2 fish (a rod on Accept if you hold none) | 12 gold |
| CF1 A Fire in the Wild | Wendel Crane, outfitter | none | light a campfire; make camp by it (4 kindling, a bedroll if none); until the fire is lit the kindling always catches | 15 gold |
| HD1 Out of Sight | Nell Cutter, dock fixer | none | hide successfully (the first try works, whatever the skill: `World.hideStep`) | 10 gold |
| CR1 A Shepherd's Crook | Edwin Hartwood, joiner | after TJ1 | make a shepherd's crook at a bench (6 logs, a knife if none) | 12 gold |
| CK1 Fish on the Fire | Dunstan Reel, fishmonger | after FS1 | cook a fish at a fire (2 fish, 2 kindling) | 10 gold |
| NT1 A Note for the Road | Aldous Penwright, banker | after BK1 | write a bank note, cash a bank note | 10 gold |
| ST1 A Stall for a Friend | Rolf Tanager, stablemaster | after TM1 | board a pet in the stable, collect it again (30 gold fee) | 30 gold |
| RP1 Mend What Wears | Tobias Ironhand, smith | none | mend the worn practice dagger Tobias hands over (3 repair kits) | 15 gold |
| VY1 Roads of Light and Water | Magister Vell Arrant, mage | none | travel by moongate, boat or ferry twice (there and back) | 15 gold |
| NB1 Word on the Board | Aldous Penwright, banker | after BK1 | pin a notice on a bank's board | 10 gold |
| ES1 Safe Passage | Aldous Penwright, banker | after NB1 | take on a traveller; bring one safely and claim the fee | 20 gold |
| PT1 Shoulder to Shoulder (online only, offered while another player is within 40 m or you are in a party) | Roderic Hale, sergeant-at-arms | none | join a party, or have someone join yours | 15 gold |
| GD1 The Roll of Guilds (online only) | Aldous Penwright, banker | after BK1 | read the guild roll at a bank, or join (or found) a guild | 10 gold |
| HS1 A Plot of One's Own (online only) | Edwin Hartwood, joiner | none | survey land with a surveyor's rod (a rod if none); find land good for a house | 15 gold |
| VD1 Another's Stall (online only) | Hal Brightwater, provisioner | after FP1 | buy from a player's hired vendor | 10 gold |
| HL1 Where to Turn | Wendel Crane, outfitter | none | open Help (offline How to play; online the Help page) | 10 gold |
| MY1 Ore for the Forge | Brega, forgemistress (Mynoc) | Mining 10 | mine 6 iron ore; smelt 3 iron bars; give Brega 3 bars (a pickaxe if none) | 40 gold |
| MY2 Ratmen in the Old Workings | Tollin, mine stores (Mynoc) | Tactics 10 | put down 3 ratmen with your own weapon | 35 gold and 5 bandages |
| MY3 Supper for the Shift | Bess Kettleby, publican (Mynoc) | Cooking 10 | cook 4 slices of meat; give Bess 4 | 30 gold |
| TM2 A Horse of Your Own | Wat, stablehand (Mynoc) | Animal Taming 25 | tame a horse | 40 gold |
| RD1 Saddle Up | Bree Holloway, stablemistress (Vespar) | after TM2; Animal Taming 25 | ride a tamed horse; board a pet in the stable | 45 gold |
| VS1 Word for Moonglen | Adda, supplies (Vespar) | none | travel by boat, ferry or moongate; speak to Sela at the college bank | 30 gold |
| VS2 Cloth for the Wounded | Merrin, tailor (Vespar) | Tailoring 10 | make 10 bandages; give Merrin 5 (a sewing kit if none) | 35 gold |
| VS3 The Drowned Dead | Brother Lune, healer (Vespar) | Tactics 15 | put down 4 drowned skeletons with your own weapon | 40 gold and 5 bandages |
| BR1 Arrows for the Wardens | Ash, fletcher (Brackenwold) | Bowcraft 10 | make 20 arrows; give Ash 15 (a knife if none) | 40 gold |
| ML1 The Lamps of Moonglen | Magister Orrin (Moonglen) | Magery 20 | cast 3 spells; speak to Astronomer Iska | 45 gold, 10 black pearls and 10 nightshade |
| FT1 Footpads in the Outer Fields | Roderic Hale (Abeerdoom) | Tactics 10 (after CG1 until 2026-12-26: an archer never got there) | put down 3 footpads with your own weapon | 45 gold and 5 bandages |

RM1 is the first minute (2026-12-24). `counter { op: 'quest', at, quest: 'RM1', act }` needs no keeper (`at` is your own id); only a Greenhand
with no quests may accept, and the pay is journaled like any other. Its drill (`practice` `market`, `bold`) goes for its own character once
near or after 10 seconds (`BOLD`, world.ts; offline `TUT_BOLD`), stops wounding at 12 hit points, does not come back once put down, and is
ignored by guards and townsfolk.

RM2 (2026-12-27) follows it by itself, on the way to the castle: the walk from the rats to the king was
170 m with nothing on it. Its drill is `lane`. It does not count towards the three finished
pieces of work after which "Where next?" opens.

The four starter lessons (Stage 4 of the tutorial queue) count what the server did at a counter or at a bandage: `QEvent`
`{ type: 'trade', op: 'buy' | 'sell' | 'deposit' | 'withdraw' | 'train' }` from `World.counter` (a deposit of gold, an item or a worn piece
is `deposit`; its `gold` says how many coins went into the bank box, 0 for anything else, and BK1 counts only those) and `{ type: 'bandage', kind }` from `finishBandage` (game.js `finishFirstAid`). Their text teaches the rest: the bank is
safe on death, shops buy low and sell high from a purse, you choose how far a lesson goes (the cap is 33), and a dead character walks
as a ghost to a healer to be restored.

The welcome carries `givers`: every quest giver's name and place, so the arrow and the quest windows can name one who is out of view.
It also carries `teachers`, the same for everyone who gives lessons (the watch and outlaws left out), for the Skills window.

### Leads (2026-12-25, `src/leads.js`)

All on the page, nothing saved, nothing accepted for the player. `gqLead(done)`: a Greenhand who hands work in tracks the next giver
(`gqNextLead`: work in hand, the quest with `after: done`, the creation suggestions, other work in a town you travelled to, `LEAD_BY` for your best
skills in the city, `LEAD_BIG` for the same skills in other towns, the nearest of `LEAD_ANY`, the counters' lessons, `LEAD_WIDE`);
off after Stop tracking or Hide suggestions, and while the king has not been seen. For far work the line names the reason (`LEAD_WHY`), the pay
and the moongate. A returning Greenhand with nothing in hand is given the next lead too (`owRecAgain`).
**After the third piece of work** (2026-12-26): `leadCard()`, "Where next?", offers up to three ways to go on (`gqChoices`) under the work just
handed in, which then stands first in its giver's window (`leadFirst`), and in the journal while nothing is tracked. Its button `gqgo` is on the
online allow-list `OW_UI`. `giverWay(at)`: for a giver over the water or a long walk off, the arrow goes to the nearest moongate, ferry or boat.
**On the way** (`leadOnWay`, 2026-12-30): when tracked work becomes ready to hand in and other work in hand is within 110 m, the giver is over
30 m off and not much nearer, the arrow goes there first and a line says so. Once for each piece of work; not after Stop tracking or Hide suggestions.
**A few at a time** (`workHtml`, 2026-12-30): a giver's Work page shows what is in hand and enough offers to make three together, always one
(`workRank` puts what suits you first); `gqmoreall` shows the rest. The page only: Accept and the server's rules do not know of it. `WORK_COMPANY` (`PT1`)
is offered while `companyNear()`. A new button of that page goes on `OW_UI` or `OW_COUNTER_ACTS`, or it does nothing online.
**In hand** (`leadHeld`, 2026-12-26): work ready to hand in comes first, then the newest. `LEAD_COMPANY` (`PT1`, `VD1`) needs another player: it is
on offer and in the journal, but no lead points at it and it does not hold up the next one. `World.givers()` also names the people a step sends you
to who give no work themselves (`spokenTo`: Sela, Old Cray, the Chamberlain), or such a step has no arrow online. `grounds` looks 240 tiles far.
A new quest for a trade goes into `LEAD_BIG` or `LEAD_BY`, with a few words in `LEAD_WHY`. `haunt(types, n)` and `grounds(skill, n)` are for a step's
`at`: the nearest living place above ground of a creature, and the nearest tree, vein or water; both think at most once a second and
fall back to the giver. A new hunting or gathering step should use them instead of pointing at its giver. `teachMap()`: the nearest
teacher of each skill.
Also for a step's `at` (a full hour played, 2026-12-25): `crossing(giver, only)` for travel, `workplace(kinds, giver, n)` for making something,
`delve(types, x, y)` for a dungeon ((x, y) is its stair in the open; inside, the nearest such creature or the stair toward them; a room found empty is passed over for three minutes),
`escortBank(giver)` for a traveller in your care (the bank they asked for, by ferry or boat over the water; online the server says which town),
`openCountry(giver)` for outside the walls, `lacking(id, n)` for a `deliver` step whose goods are still to be found. `fit: n` on a quest is
the Tactics it is made for: nobody is refused, but below it the giver and the journal warn and `gqLead` does not point at it. `band: true` says "for company" at any skill; `fit` or `arms: true` adds the line about a smith's armour (`gqWarnText`).
**Ways** (every road quest played online, 2026-12-26): `giverWay(at)` weighs every moongate, boat and ferry (`wayHops`, from `ANN.gates` and
`ANN.routes`); `World.givers()` sends the crews' posts too, so the arrow leads to the captain. `placeWay(at)` does the same for a place more than
250 m off or over the water. `workplace` falls back to Abeerdoom when the giver's town has no such station (never for a fire). `patch(item, n)`: the
nearest ground a reagent grows on. `errandNode()`: the vein, tree or patch the arrow points at, once beside it; Interact takes that one first, and
before a keeper already dealt with (`errandHere`). A `voyage` event carries `to`, the name of the landing. `surfaceOf(x, y, to)` picks, of several
stairs out of a dungeon, the one that comes up nearest `to`. A step must never point back at a giver who cannot help: say in its text where to go.
The king's audiences are kept with the quests under `COURT`, a key no quest has: `p[0]` counts them.

Dena and Mara give work and nothing else: they keep a post of kind `quest` (`server/data/economy.json`, exported from
`src/online.js` `onGiver`), and their counter view is the game's guild panel (`kind: 'quest'`, the character's `quests`, the
purse). The supply ledger is a page of who sells what, drawn by the page once Holdfast is done (`P.cx.ledger`); nothing to save.

### Loans (MP-05-10b)

While A Vein by the Water or Holdfast is active, Dena lends a pick at the four marked Quay faces (`quests.quay.faces`, game.js
`QUAY_ROCKS`): a mining stroke there needs no pickaxe of yours, and nothing of yours wears. While Holdfast is active, Mara lends her
tongs at her own anvil (`quests.quay.anvil`, game.js `QUAY_ANVIL`): an attempt at that anvil needs no tongs of yours (your own are
used first). Anywhere else, or with the work done or not taken, your own tool is needed (`pickLoan`, `tongsLoan` in `quests.ts`).
The giver, minimum, materials, rewards and the number each step needs come from the build; what each step counts is
`STEP_RULES` / `STATE_RULES` in `quests.ts`, and a test fails if the build has a step the server does not know.

### A Light for the Quay (MP-05-10c)

The offline errand (`Q().beacon` 0–4) is quest `LQ1` online. Brann keeps a `quest` post; the page opens his own panel (game.js
`questPanel`) and maps `LQ1` back to `Q().beacon` (0 not taken, 1 taken with `crabDead` once its first step holds, 2 lit, 3 paid;
4, the notice past Brine Road Gate, is only the page's). Accept hands over a dry wick (`wick`, now in `src/rules.js` so the server
knows it; not tradeable). `more` gives a spare wick whenever the character has none and the beacon is not lit yet, as often as
asked (game.js `qwick`). The wreck crab is a practice drill (`tut:crab`, 34 health, the crab's own blows) that rises at
`QUEST_CRAB` for the character on step 0 within 30 m and comes back 10 s after it is lost; unlike Hale's drills a spell of the
character's own counts too (offline any death of the quest crab does). Lighting is item `{ op: 'use', item }` on the wick within
2.4 m (plus half a metre for lag) of the beacon (`quests.beacon`): refused while the crab stands, once lit, or with the errand not
taken; otherwise the wick is used up and step 1 counted in one write, journaled as `item.use`. The claim is the usual one.
Offline's owed reward (`Q().owed`, collected from Brann later) is not used online: a claim that does not fit is refused.

## Commands

At the giver (a keeper within reach, the counter's rule), `counter { op: 'quest', at, quest, act }`:

- `accept`: the skill minimum, the quest before it, and the practice materials go into the pack all together or not at all
  ("Your pack is too full…"). The quest becomes active.
- `claim`: every step must hold. Delivered items leave the pack (for ED1 only the dagger made for the quest), the reward goes
  in, and the quest is done. **Unlike offline there is no owed reward**: a reward that does not fit is refused ("Make room,
  then claim it") and nothing changes, so nothing waits to be collected or can be lost.
- `more` (ED1): one top-up of two bars and two straps, when the iron is spent and no dagger came of it.

They are value commands: confirmed with `combat { k: 'saved' }` after the write commits, retried by key, journaled. The
character hears `combat { k: 'quest', ph: 'accepted' | 'done' | 'more' | 'step', id, msg?, i?, n?, need?, done?, ready?, quests }`
and a giver's counter view carries `quests`; the welcome's `character.quests` is the same state.

## Progress

Only what the server resolved for that character counts: an ore stroke on a tile of the King's Mine (`abMineAt`), a bar
smelted, an iron dagger forged where the nearest anvil is one of Abeerdoom's (the piece's id is kept, so a bought dagger or one
made elsewhere is never taken), and a practice creature put down by the character's own melee blow (sword, mace or spear
families; not a bow, a pet, a spell or a bleed).

## Practice drills

Hale's two yard rats (14 health, blows of 2-4) rise beside a character on BW1's rat step within 30 m of the yard south of the
barracks; the restless skeleton (30 health, blows of 4-8) at the cemetery gate for a character on CG1, within 26 m. They stand
on town ground, belong to that character (anyone may fight them; the blade of anyone who is on that drill's step earns the step, whoever the creature was raised for, since the closed beta of 12-23: in a full yard the rats all look alike, and when every place is taken a drill rises beside other recruits rather than not at all), leave empty bodies,
are never saved, and come back after 6 s (rats) or 20 s (skeleton) when lost. When the character leaves the step, goes more
than two and a half times that far, or leaves the world, they go, unless still fighting that character. Each drill has a
spawner that never fills by itself (`tut:yard`, `tut:grave`, max 0) for its species.

The letter thief (LT1, `tut:letter`) is the one practice creature with something on him (`loot`), and only for the character whose step his
fall moves.

## Saving

`game.characters.quests` (migration `20261205170000_character_quests.sql`, additive: every character starts with `{}`). Accept,
claim, more and the forge and mine steps are written in the same transaction as the items (the progress of
`saveInventory`), so a reward is paid once and practice iron never arrives without its quest. A practice kill's count is
written with the character's next progress save (the 30 s window, like combat gains). Rows are read back to the build's
quests and the known shape only (`cleanQuests`).

## Not online yet

The creator's quest suggestions, the journal panel and map
pins beyond what the claim adds on the page.

Batch 2 adds `QEvent` `cast { spell }` (a spell released by `release`), `tame { mon }` (a taming that succeeded), `war { on }` (the stance changed by `setWar` or by arming) and `talk { npc }` (a counter `open` at that keeper). Their rules are in `STEP_RULES` (`MG1.0`, `TM1.0`, `WM1.0`, `WM1.1`, `LW1.0`).

Batch 3 adds `QEvent` `camp { op }` (`lit` from `lightKindling`, `made` from `campUse`) and `hide` (a successful `hideStep`); lumber and fishing use the existing `harvest`. Rules `TJ1.0`, `FS1.0`, `CF1.0`, `CF1.1`, `HD1.0`.

Batch 4 (Stage 7) adds `QEvent` `stable { op: 'in' | 'out' }` (a pet boarded by `stableIn` / `World.stableCounter` op `stable`, collected by `stableOut` / op `claim`) and `repair` (a successful repair with a kit: the `repair` task offline, `World.repairCommand` online, saved with the write); notes ride on `trade { op: 'note' | 'cash' }` and the crook and cooked fish on `make`. Rules `CR1.0`, `CK1.0`, `NT1.0`, `NT1.1`, `ST1.0`, `ST1.1`, `RP1.0`. Rewards are modest (10 to 15 gold); ST1 pays 30 only to refund the stable fee.

Batch 5 (Stage 8) adds `QEvent` `voyage { kind }` (`World.voyage`: a captain's route kind or `gate`), `board { op: 'pin' }` (`World.board` op `post`), `escort { op: 'take' | 'done' }` (`escortCounter`: a traveller taken on, a fee claimed), `party { op: 'join' }` (an accepted invitation, for the joiner and the inviter), `guild { op: 'roll' | 'join' }` (op `dir`, an accepted invitation, a charter founded), `house { op: 'survey', ok }` (`houseSurvey` once the rod or deed and the plan check out; `ok` is good land), `vendor { op: 'buy' }` (`vendorBuy`) and `help` (`World.helpOpened`, called by the gateway's `help { op: 'status' }`, which the Help page sends when it opens). Rules `VY1.0`, `NB1.0`, `ES1.0`, `ES1.1`, `PT1.0`, `GD1.0`, `HS1.0`, `HS1.1`, `VD1.0`, `HL1.0`. PT1, GD1, HS1 and VD1 carry `online: true` in `GQD`: the offline game shows them but never accepts them, because parties, guilds, houses and hired vendors exist only online. Anyone may now read the guild roll from the bank's Guild charter section.

Hearthwake (the winter event, [../design/HEARTHWAKE.md](../design/HEARTHWAKE.md)) adds Maud Ashgrove's `HW1`–`HW3` with `season: 'hearthwake'`: `accept` refuses them while the realm's feast is not running (`World.hearthwakeOn`, the calendar or a GM's mode); taken ones still count and pay. Rules `HW2.0`–`HW2.2` (`talk`), `HW3.0` (`kill` of the restless dead, `SF_HEARTHWAKE.UNDEAD`); `HW1.0` is a delivery. A kill by the character's own weapon is now a `kill` event for any creature (`practice: null`), not only a drill's. Since 2026-12-26 a kill by a spell (`by: 'spell'`) or by the weapon's second hit, wide swing, bleed or venom (`by: 'wound'`) is one too, with an empty `wskill`: no drill and no board hunt takes it, a wound counts wherever a weapon does, and a spell only for the steps in `ANY_KILL` (game.js `steps[].any`), those that do not ask for your own weapon. A kill by the character's own pet or summon within 20 m (`by: 'pet'`) counts only for `PARTY_KILL` (game.js `steps[].pet`); a companion's or a provoked creature's counts for nobody. A party member's kill within `PARTY.questNear` (20 m) is told to the other living members as `shared` and counts only for `PARTY_KILL`, the Winter Ledger's dungeon steps.

Batch 6 (Stage 9, road quests) is the first pack for towns other than Abeerdoom and the Quay: quests with a `town` are exported whatever the town, and a giver is matched by role, town and name (`givesAt`). It adds one event, `ride { op: 'up' }` (a horse mounted: `World.rideOp`; offline `src/mounts.js`). The rest count existing events: `kill` of a creature type (`ratman`, `skeleton`, `footpad`; any kill by the character's own weapon, `practice: null`), `harvest`, `smelt`, `make`, `tame`, `stable`, `voyage`, `cast` and `talk`. Rules `MY1.0`, `MY1.1`, `MY2.0`, `MY3.0`, `TM2.0`, `RD1.0`, `RD1.1`, `VS1.0`, `VS1.1`, `VS2.0`, `VS3.0`, `BR1.0`, `ML1.0`, `ML1.1`, `FT1.0`. Every one asks for a skill minimum, so a new character meets them only after the starter lessons; rewards are 30 to 45 gold (one-off payouts; no recurring faucet).
