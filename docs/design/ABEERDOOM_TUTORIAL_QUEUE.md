# Abeerdoom tutorials: queue and coverage matrix (Stage 0)

Design inputs: [ABEERDOOM_SKILL_TUTORIALS.md](ABEERDOOM_SKILL_TUTORIALS.md) and [ABEERDOOM_TUTORIAL_CLAUDE.md](ABEERDOOM_TUTORIAL_CLAUDE.md) (copied unchanged from `docs/abeerdoom-skill-tutorials` @ b882428). This file is the queue; update it at the end of every stage. Everything below was checked against **main v0.106 @ 60ac796** (2026-12-02) by running the real build in a browser, not read from PR text.

## Implementation table

| Stage | Task | Depends on | Branch / owner | Base SHA | Status | Next action |
|---|---|---|---|---|---|---|
| 0 | Queue + coverage matrix (this file) | none | `claude/project-thread-novg3b` | 60ac796 | PR open | merge (docs only) |
| 1 | Shared quest definitions, Abeerdoom-only offline creation, recommendations, `!`, journal, tracking; First Iron | 0 | #152 via #197 | | merged (v0.123) | |
| 2 | Sword/rat, cemetery follow-up, smith/dagger | 1; a practice encounter (see Findings 3) | `claude/project-thread-palagl` | 8e1ea8a (v0.123) | PR open | merge; then Stage 4 (Hale's wrestling and archery tracks, other givers) |
| 3 | Server-owned creation, quest state, claims | 1; server has no mining/crafting/quests | new | after 1 | not started | Opus medium |
| 4 | Remaining skills in batches by giver | 1, 2; 11 skills have no teacher (below) | new, one per batch | | not started | |
| 5 | Wiki Getting Started + tutorial index from shipped data | 1+ | new | | not started | |
| 6 | Integration playtest | all | new | | not started | |

Open PRs checked: none touch quests, trainers or the creator. #143 (urban masterplan) will move Abeerdoom's square, so key every giver by role/actor name, never by coordinate. Existing quest code: `GQD`/`gq*` guild quests (`src/game.js` ~3187), the Saltmarsh beacon (`P.quest.beacon`), the Abeerdoom audience (`abObjective`, `P.cx.abAud`).

## Stage 2 as built (v0.123 base)

- **A Blade for the Watch** (`BW1`, Hale): equip a sword (mace or spear also count; a recruit with none is lent a starter sword), kill 2 rats with your own weapon in war mode. Two quest-flagged **barracks rats** (14 hp, 2 to 4 damage) rise in the grass yard south of the barracks (`TUT_SPOT.yard`, barracks door − 7, + 3.6) only for a character on the step and near it; guards ignore them (`npcThreat`). Kill credit is `questEvent({ type: 'kill' })` from `killMon` when the killing blow is your own physical weapon blow, so guard, pet and spell kills give none. 15 gold + 5 bandages.
- **The Cemetery Gate** (`CG1`, after `BW1`): one quest-flagged **restless skeleton** (30 hp, 4 to 8 damage) just inside the east-fence gate; any skeleton you kill with your weapon counts. 8 of 8 fresh swordsmen won (Findings 4: an ordinary skeleton won 10 of 10). Retreat: guarded ground starts a few tiles east; ordinary dead cannot stand there, the practice skeleton can (the watch then fights it, which gives no credit; it rises again 20 s later). Text tells day from night. 10 gold.
- **An Edge for Hammer & Mail** (`ED1`, Tobias, Blacksmithy 10): Accept grants 3 iron bars + 3 straps (+ tongs if none), all or nothing; forge 1 iron dagger at the mine-forge anvil; deliver a non-starter iron dagger. One top-up of 2 sets when the bars or straps run out. Below 10 the panel offers his lesson and labels the dagger for later. 20 gold + fresh starter tongs.
- Not in this stage: wrestling (unequipped) and archery tracks, online (the server has no quest state; Stage 3).

## Stage 4, batch 1: starter lessons (no skill asked)

Four short errands that teach the town's services, each from a keeper who already stands in the capital, working offline and online (`GQD` BK1, FP1, BD1, LS1 in `src/game.js`; `docs/server/QUESTS.md`):

- **A Safe Place for Gold** (`BK1`, Aldous Penwright, West Bank): 20 gold on Accept, deposit gold (coins only), take something out; 10 gold. Teaches that the bank is safe on death and shared by every bank. The bank panel carries the quest block like a shop's.
- **A Fair Price** (`FP1`, Hal Brightwater): 20 gold on Accept, buy one thing, sell one thing back; 10 gold. Teaches the buy/sell gap and the shopkeeper's till.
- **Binding Wounds** (`BD1`, Brother Cael): 3 bandages on Accept, carry 2 bandage treatments through; 10 gold and 5 bandages. Needs you hurt (the barracks rats will oblige).
- **A Lesson Paid For** (`LS1`, Sister Ilse): 20 gold on Accept, buy one lesson from any teacher (you choose the points; the cap is 33); 10 gold. Her speech also explains ghosts and restoration at a healer.

New hooks (small): `questEvent({ type: 'trade', op })` from the counter acts and `questEvent({ type: 'bandage', kind })` from a finished treatment, offline and in `World.counter` / `finishBandage`. Not yet: magic basics (reagents, spellbook, Mark/Recall), taming, the PvP law and Greenhand, war mode drills.

## Coverage count

- 49 skills exist; **47 are selectable** at creation (`CR.CREATABLE`). Stealth and Remove Trap are barred by `SF.SKILL_NOCREATE`; Remove Trap and Stealth have no tutorial.
- **36 of 47** have at least one teacher standing in Abeerdoom today.
- **11 of 47 have no teacher in Abeerdoom**: Lumberjacking, Carpentry, Tinkering, Poisoning, Hiding, Detecting Hidden, Tracking, Lockpicking, Snooping, Stealing, Begging. The roles that teach them (`workshop`, `tinker`, `outlaw`, `ranger`, `apothecary`) have no NPC in the capital. `carpenter` (Edwin Hartwood) is a shopkeeper whose role is not in `SK.TRAINERS`. Stage 4 must add a teacher or give the lesson to an existing role.
- Only mining, smelting/crafting and (in the Saltmarsh code) harvest/survey emit quest events today. There is no kill, equip, cast, bandage, hide, tame or similar event: Stage 1 adds the generic event hook, later stages add each predicate.
- Online: the server owns movement, creatures, combat, items, economy and trainer lessons. It has **no mining, crafting, magic, skill actions or quests** (`README.md`, `server/src/world/`). So all tutorials are offline-only now; weapon-skill kill quests are the first that could go online. Server creation still accepts all five starting towns (`CR.TOWNS`), so "Abeerdoom only" needs a server change in Stage 3.

## Findings (all measured on v0.106)

1. **Routes from spawn** (Exchange Square, 414.5, 1051.7; full stick, no sprint, walked through the real input): Hale 36 to 44 s (165 tiles), Tobias 75 to 85 s (346 tiles), Greta 83 to 94 s (380 tiles). All three are reachable on foot. The range is two walkers: one cuts corners, one follows a strict half-tile path. NPCs are static posts (no schedules in Abeerdoom), so "off duty" only applies to dead or moved teachers. Posts: Hale in the Royal Barracks (356, 953), Tobias at the mine forge (567.5, 856.8), Greta at the mine mouth (595.5, 849.6). Mine forge: forge (565, 853), anvil (567, 853).
2. **Skill and kit.** A pure miner and a pure smith both start with a starter pickaxe and starter tongs. The tutorial's "fresh pickaxe" reward is therefore a second pickaxe, not the first one; starter items carry `starter: true` (no resale), reward items should too.
3. **No safe rat spot.** The nearest rat spawner is at (694.5, 974.5), 65 tiles outside the East Gate, 54 tiles beyond guarded ground, with a hound spawner 16 tiles away and wolves, deer and horses nearby. No rats anywhere near the capital. The sword quest needs its own bounded practice encounter. Seam: monsters flagged `quest` are exempt from protected-ground blocking (`src/game.js` line ~273, the wreck crab uses it), so a few `quest` practice rats can live in the barracks yard.
4. **Cemetery gate is not beginner safe.** The Abeerdoom cemetery spawners sit at (326, 842): skeleton radius 22 (max 3 by day, 6 by night), zombie 2/3, ghoul 1/2, skeletal knight 0/1 at night, lich after a delay; the guarded ground starts at x=356. Ten fresh Swordsman (Swordsmanship 50, starter sword, 72 hp, no bandages, no retreat) fought one skeleton (55 hp, hits for 14 to 22) at the east edge: **10 of 10 died, none won** (average 17 s). An earlier hand run saw 1 death in 7; either way it is a coin-flip at best. The follow-up needs a weakened or practice skeleton, or stays locked until the player has bandaging and armour. The night counts are from the spawner table; I did not observe a night population.
5. **Pure miner and First Iron.** Mining a King's Mine face (tier 0, difficulty 15) at Mining 50: 95% per stroke, 3 ore per stroke, 11 strokes per face before it needs to refill. Smelting uses **Blacksmithy, not Mining** (`ironbar`: min 0, difficulty 15, 3 ore, 1.5 s). A pure miner has Blacksmithy 0: **38% per attempt**, and every failure consumes **1 ore**. After a failure 2 ore remain, so the player must mine another stroke (3 ore) to try again; expect about 2.6 attempts and about 6 ore in total. Do not raise the player's skill. Show the 38% on the objective, and refill by pointing back to the same face (it is cheap at 95%).
6. **Pure smith and the dagger.** Dagger: Blacksmithy minimum 10, anvil, tongs, **1 iron bar + 1 strap**, difficulty 25. A pure smith at Blacksmithy 50: **87% per attempt**, a failure loses the bar and the strap. At exactly 10 it is 38%, below 10 it is refused ("needs Blacksmithy 10") and still shows 26%. Smelting for a pure smith is 98%. The strap recipe is Tailoring and needs hide, so Tobias must supply straps (not ore-only). Supply at least 3 bar+strap sets.
7. **Seams for the quest code.** `GQD` quests keep state in `P.quest.guild[id] = {s, p[], at, pending}`, tracking in `P.cx.track`, pins in `P.cx.pins`, all already saved and defaulted at load (`src/game.js` ~3492): First Iron can use the same dictionary, so **no save-format change** for Stage 1. Events arrive through `questEvent` (harvest with `qty`, smelt, make). `harvest` carries a `quay` flag; the King's Mine needs its own flag (`abMineNode`). `simEmit` already publishes `ResourceGathered`, `ItemCrafted`, `ActorKilled`. Claim pays once (`gqClaim` marks `done` before paying and `payPending` retries when the pack is full).
8. **Arrival.** A new Abeerdoom character starts at (414.5, 1051.7) on Exchange Square, bound to the Abeerdoom shrine, and is first sent to the court (`abObjective`). The audience must stop being the only first objective: the tutorial objective should coexist with it.

## Coverage matrix (all 47 selectable skills)

"Teacher today" is who in Abeerdoom sells lessons for the skill (`SK.TRAINERS` by NPC role). "Design giver" is the design file's assignment. "Seam" is the real runtime handler a quest predicate would observe.

| Skill | Key | Teacher today | Design giver | Seam | Online |
|---|---|---|---|---|---|
| Swordsmanship | `swordsmanship` | Sergeant-at-arms Roderic Hale | Hale | war-mode swing → `swingAt`/`damageMon`; kill via `ActorKilled` (not yet a quest event) | Possible next: server owns combat and kills, but not quest state |
| Mace Fighting | `macefighting` | Sergeant-at-arms Roderic Hale | Hale | same | Possible next: server owns combat and kills, but not quest state |
| Fencing | `fencing` | Sergeant-at-arms Roderic Hale | Hale | same | Possible next: server owns combat and kills, but not quest state |
| Wrestling | `wrestling` | Sergeant-at-arms Roderic Hale | Hale | same, weapon unequipped (`ACT.uneq`) | Possible next: server owns combat and kills, but not quest state |
| Archery | `archery` | Sergeant-at-arms Roderic Hale | Ewart (design); only Hale teaches it | same, bow + arrows; needs ranged range check | Possible next: server owns combat and kills, but not quest state |
| Tactics | `tactics` | Sergeant-at-arms Roderic Hale | Hale / Cael (design) | passive damage modifier: credit qualified strikes | Possible next: server owns combat and kills, but not quest state |
| Anatomy | `anatomy` | Brother Cael, Sister Ilse | Hale / Cael | ABIL `anatomy` (assess a creature) | Offline only: server has no skill action for it |
| Parrying | `parrying` | Sergeant-at-arms Roderic Hale | Hale / Cael | passive block roll in combat; needs a practice attacker | Offline only: server has no skill action for it |
| Healing | `healing` | Brother Cael, Sister Ilse | Cael | `bandageTick` on a wounded target | Offline only: server has no skill action for it |
| Mining | `mining` | Bertram Stoneharrow, Tobias Ironhand, Greta Delve | Greta | `finishStroke` mining → `questEvent harvest` | Offline only: server has no skill action for it |
| Blacksmithy | `blacksmithy` | Bertram Stoneharrow, Hester Vane +2 more | Tobias | `finishCraft` → `questEvent smelt/make` | Offline only: server has no skill action for it |
| Lumberjacking | `lumberjacking` | **none** | Carpenter (design) | `finishStroke` lumberjacking → `harvest`; needs hatchet | Offline only: server has no skill action for it |
| Carpentry | `carpentry` | **none** | Carpenter (design) | `finishCraft` (club:2, crook:0 are the cheapest recipes) | Offline only: server has no skill action for it |
| Fishing | `fishing` | Old Brine Tess, Dunstan Reel | Fishmonger | `finishStroke` fishing, needs rod | Offline only: server has no skill action for it |
| Cooking | `cooking` | Hal Brightwater, Maud Ashgrove +6 more | Kitchen keeper | `finishCraft` (cookedmeat/cookedfish, min 0) | Offline only: server has no skill action for it |
| Tailoring | `tailoring` | Brisk Morrow, Lisbet Thorne, Corisande Gale | Corisande | `finishCraft` (strap:0 needs hide; cloth_cap/shirt min 0) | Offline only: server has no skill action for it |
| Bowcraft & Fletching | `bowcraft` | Ewart Yarrow | Ewart | `finishCraft` (bolts:0; arrows:10) | Offline only: server has no skill action for it |
| Tinkering | `tinkering` | **none** | Tinker (design) | `finishCraft` (lockpick:0, trapkit:0) | Offline only: server has no skill action for it |
| Magery | `magery` | Magister Vell Arrant | Vell | `prepTick`/`magicStrike` cast | Offline only: server has no skill action for it |
| Evaluating Intelligence | `evaluatingintelligence` | Magister Vell Arrant | Vell | `evalUse` | Offline only: server has no skill action for it |
| Meditation | `meditation` | Magister Vell Arrant | Vell | `meditate` | Offline only: server has no skill action for it |
| Resisting Spells | `resistingspells` | Magister Vell Arrant | Vell | passive resist roll vs a supervised spell | Offline only: server has no skill action for it |
| Alchemy | `alchemy` | Nim Halloway | Apothecary (design) | `finishCraft` (poison_lesser:0, antidote:15) | Offline only: server has no skill action for it |
| Poisoning | `poisoning` | **none** | Apothecary | `poisonApply` | Offline only: server has no skill action for it |
| Taste Identification | `tasteidentification` | Nim Halloway | Apothecary | `ITEM_SKILL.taste` | Offline only: server has no skill action for it |
| Animal Taming | `animaltaming` | Rolf Tanager | Rolf | `tameStart` | Offline only: server has no skill action for it |
| Animal Lore | `animallore` | Rolf Tanager | Rolf | `loreUse` | Offline only: server has no skill action for it |
| Veterinary | `veterinary` | Rolf Tanager | Rolf | `vetStart` on an injured pet | Offline only: server has no skill action for it |
| Herding | `herding` | Rolf Tanager | Rolf | `herdPick`/`herdUse` | Offline only: server has no skill action for it |
| Musicianship | `musicianship` | Maud Ashgrove, Hugh Laurel +4 more | Music tutor | `playMusic`, needs instrument | Offline only: server has no skill action for it |
| Peacemaking | `peacemaking` | Maud Ashgrove, Hugh Laurel +4 more | Music tutor | `peaceUse` | Offline only: server has no skill action for it |
| Provocation | `provocation` | Maud Ashgrove, Hugh Laurel +4 more | Music tutor | `provokeStart`/`provokeUse` | Offline only: server has no skill action for it |
| Enticement | `enticement` | Maud Ashgrove, Hugh Laurel +4 more | Music tutor | `enticeUse` | Offline only: server has no skill action for it |
| Hiding | `hiding` | **none** | Scout tutor | `hide`/`finishHide` | Offline only: server has no skill action for it |
| Detecting Hidden | `detectinghidden` | **none** | Scout tutor | ability `search` | Offline only: server has no skill action for it |
| Tracking | `tracking` | **none** | Scout tutor | `trackStart`/`trackFollow` | Offline only: server has no skill action for it |
| Lockpicking | `lockpicking` | **none** | Guild tutor | `lockUse` on a chest | Offline only: server has no skill action for it |
| Snooping | `snooping` | **none** | Guild tutor | `snoopUse` | Offline only: server has no skill action for it |
| Stealing | `stealing` | **none** | Guild tutor | `stealStart` | Offline only: server has no skill action for it |
| Item Identification | `itemidentification` | Archivist Benedek Rhee, Linus Ambry | Appraiser | `itemSkill` | Offline only: server has no skill action for it |
| Arms Lore | `armslore` | Bertram Stoneharrow, Hester Vane +2 more | Armourer | `itemSkill` | Offline only: server has no skill action for it |
| Forensic Evaluation | `forensicevaluation` | Brother Cael, Sister Ilse | Cemetery attendant (design) | `forensicUse` on a corpse | Offline only: server has no skill action for it |
| Camping | `camping` | Hal Brightwater, Silas Saltrope, Ottilie March | Ranger (design) | `campUse`/`makeCamp` | Offline only: server has no skill action for it |
| Cartography | `cartography` | Archivist Benedek Rhee, Linus Ambry | Linus | `finishCraft` (map_local:0) | Offline only: server has no skill action for it |
| Inscription | `inscription` | Magister Vell Arrant, Archivist Benedek Rhee, Linus Ambry | Linus | `finishCraft` (insc_magery_01:0) | Offline only: server has no skill action for it |
| Begging | `begging` | **none** | Willing NPC | `begUse` | Offline only: server has no skill action for it |
| Spirit Speak | `spiritspeak` | Brother Cael, Sister Ilse | Chapel | `spiritUse` | Offline only: server has no skill action for it |

## First runnable slice

**First Iron** (Stage 1): Greta, mine foreman, at the King's Mine. Everything it needs already exists (mining, smelting at the mine forge, `GQD` state, journal, tracking, pins, claim-once reward). Missing: the Abeerdoom mine flag on `harvest`, the generic `!` marker over Greta, the creator recommendation chips, and the reward (second pickaxe flagged starter, 20 gold).

## Prompt for the next thread (Stage 1)

```
Model: Sonnet, effort medium (switch to Opus medium only if a save migration turns out to be needed; the plan needs none).
Repo Shardfall-Dev/Shardfall. Start a new branch from main (fetch first; do not pick a version, build under main's current number and head the README section "## vNEXT"). Read docs/design/ABEERDOOM_TUTORIAL_QUEUE.md, ABEERDOOM_SKILL_TUTORIALS.md and ABEERDOOM_TUTORIAL_CLAUDE.md in docs/design/. Execute Stage 1 only, First Iron end to end, offline only.
Paths: src/game.js (GQD, gq*, questEvent, guildObjective, abObjective, talk), src/abeerdoom.js (Greta Delve, AB_PLAN.mine, mine forge), src/creation.js and src/creation-ui.js (creator, snapshot), tests/abeerdoom-smoke/run.py.
Build: a shared versioned quest definition (id FI1), Greta's gold ! with Accept or Leave, journal steps one at a time (mine 3 iron ore at the King's Mine, smelt 1 iron bar at the mine forge, show the bar to Greta), reward one second pickaxe (starter flag) and 20 gold, claim once. Reuse P.quest.guild; no save-format change. Greta also keeps her shop and lessons. Do not touch the court quest.
Acceptance test: a fresh pure miner (Mining 50 only) mines at the King's Mine, smelts one bar at the mine forge (38% per try, each failure costs 1 ore; verify the retry path), turns in, gets exactly one pickaxe and 20 gold, reloads and the quest stays done; a second claim pays nothing; a character who ignores Greta and walks to court is unaffected. Add the check to tests/abeerdoom-smoke/run.py. Stop when the PR is open and CI is green.
```

## Stage 5, batch 2: magic, taming, war mode and the law (no PvP needed)

Four more errands from keepers who already stand in the capital, offline and online (`GQD` MG1, TM1, WM1, LW1 in `src/game.js`):

- **A First Spell** (`MG1`, Magister Vell Arrant, Magery 1.1): reagents for Lesser Mend and Arcane Arrow on Accept, cast any spell; 15 gold. Teaches mana, the spellbook, reagents, prepare/hold/release, Meditation; names Mark Rune and Rune Recall as later circles (no step for them: they need far more Magery).
- **A Gentle Hand** (`TM1`, Rolf Tanager): tame a hare or a rat (minimum 0, no skill needed); 15 gold. Teaches taming, loyalty and feeding.
- **Stand and Stand Down** (`WM1`, Sergeant Hale): enter war mode, then return to peace; 10 gold. Teaches Tab / the War button, Q to cycle targets, that peace is the default.
- **The King's Peace** (`LW1`, Hale): explains blue, grey and red names, murder counts, full loot, Greenhand and renouncing it; step: speak to Brother Cael; 10 gold.

New hooks (small): `questEvent` types `cast` (magic.js `releaseHeld`; `World.castOp`), `tame` (the tame task; `World.tameStep`), `war` (`setWar`; `World.setWar`/`warOn`) and `talk` (`talk(n)`; counter `open`).

## Stage 6, batch 3: timber, fish, a fire and a camp, and hiding (no skill needed)

Four more errands from keepers already standing in the capital, offline and online (`GQD` TJ1, FS1, CF1, HD1 in `src/game.js`):

- **Timber for the Hearth** (`TJ1`, Edwin Hartwood, joiner): a hatchet if you hold none; fell 3 logs outside the walls; 12 gold.
- **A Line in the Water** (`FS1`, Dunstan Reel, Fish Hall): a rod if you hold none; land 2 fish; 12 gold.
- **A Fire in the Wild** (`CF1`, Wendel Crane, outfitter): 4 kindling and a bedroll if you hold none; light a campfire, then make camp by it; 15 gold. The giver's text teaches the D-05 logout rule (own secure camp or an inn leaves at once; elsewhere the body lingers).
- **Out of Sight** (`HD1`, Nell Cutter, dock fixer): hide successfully; 10 gold. Explains what reveals you.

New hooks (small): `questEvent` `camp { op: 'lit' | 'made' }` (`lightKindling` / `makeCamp`; `World.lightKindling` / `campUse`), `hide` (`finishHide`; `World.hideStep`), and offline fishing now emits `harvest` (lumber and online fishing already did). Not covered yet: cooking, bank notes, boats, parties, the Help menu, stables (their PRs were not all on main).

## Stage 7, batch 4: the bench, the fire, notes, the stable and worn gear

Five more errands from keepers already in the capital, offline and online (`GQD` CR1, CK1, NT1, ST1, RP1 in `src/game.js`; `STEP_RULES` in `server/src/world/quests.ts`). Each one follows an earlier lesson with the same keeper or trade:

- **A Shepherd's Crook** (`CR1`, Edwin Hartwood, after Timber for the Hearth): 6 logs and a knife if you hold none; make a crook at a workbench; 12 gold. Teaches the crafting window and that a failed try eats the wood.
- **Fish on the Fire** (`CK1`, Dunstan Reel, after A Line in the Water): 2 fish and 2 kindling; cook a fish at any cooking fire; 10 gold.
- **A Note for the Road** (`NT1`, Aldous Penwright, after A Safe Place for Gold): write a bank note, then cash one; 10 gold. Teaches that notes are carried value.
- **A Stall for a Friend** (`ST1`, Rolf Tanager, after A Gentle Hand): board a tamed pet in the stable (30 gold fee), then collect it; 30 gold, which refunds the fee.
- **Mend What Wears** (`RP1`, Tobias Ironhand): a chipped practice dagger (starter, not sellable, condition 55%) and 3 repair kits; mend the dagger at an anvil or forge; 15 gold. Grants take a new `worn` fraction.

Still without a lesson: ferries and boats, notice boards and escorts, parties and guilds, housing deeds, hired vendors and the Help menu. Each needs a new counting event or an online-only quest.

## Stage 8, batch 5: gates and boats, the board, escorts, parties, guilds, house land, vendors and Help

Eight more errands from keepers already in the capital (`GQD` VY1, NB1, ES1, PT1, GD1, HS1, VD1, HL1; rules in `server/src/world/quests.ts`). Four are online-only (`online: true`): offline they are listed with "online realm only" and cannot be taken.

- **Roads of Light and Water** (`VY1`, Magister Vell Arrant): travel by moongate, boat or ferry twice, there and back (the Abeerdoom gate is east of the East Gate); 15 gold.
- **Word on the Board** (`NB1`, Aldous Penwright, after A Safe Place for Gold): pin a notice on the bank's board; 10 gold.
- **Safe Passage** (`ES1`, Aldous Penwright, after Word on the Board): take on a traveller at a board, bring one safely and claim the fee; 20 gold on top of the traveller's own fee.
- **Shoulder to Shoulder** (`PT1`, Roderic Hale, online): join a party, or have someone join yours; 15 gold. Needs a second player.
- **The Roll of Guilds** (`GD1`, Aldous Penwright, after A Safe Place for Gold, online): read the guild roll at a bank (new button for anyone not in a guild), or join or found a guild; 10 gold.
- **A Plot of One's Own** (`HS1`, Edwin Hartwood, online): a surveyor's rod if you hold none; survey land, then find land good for a house; 15 gold. Teaches where houses may stand before anyone buys a deed.
- **Another's Stall** (`VD1`, Hal Brightwater, after A Fair Price, online): buy something from a player's hired vendor; 10 gold. Needs a vendor to exist in the realm.
- **Where to Turn** (`HL1`, Wendel Crane): open Help (offline How to play; online the Help button on the bar); 10 gold.

The batch 3 and 4 errands are now also listed under their keepers in the journal (`GUILDS[].q`). Still without a lesson: Mark Rune and recall (circle 6, too high for a starter), placing a house from a deed (it costs thousands), hiring a vendor (needs a house).
