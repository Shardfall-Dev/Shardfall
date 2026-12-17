# Gameplay audit II, item 6: 200-actor gameplay campaigns (2026-12-17)

Item 6 of the owner's review of PR #637 asked for testing to be extended to: mixed professions, advanced dungeon groups, magic PvP,
pets, gathering, housing and naval combat. This PR adds seven in-process campaigns of 200 actors each, plus one probe that is red
on purpose (GA2-W1). They are in the style of #637's probes and run with the project's own runner:

```
node --import tsx --test tests/qa/2026-12-17-ga2-<name>.test.ts
```

CI does not run `tests/qa/`. Every campaign drives the real `World` through the gateway's commands (`w.cast`, `w.party`, `w.pet`,
`w.gather`, `w.house`, `w.vendor`, `w.ship`, `w.shipHears`, `w.craft`, `w.counter`, `w.item`, `w.report`, `w.resurrect`, `w.input`)
and steps the tick. After each campaign the harness (`tests/qa/2026-12-17-ga2-lib.ts`) checks:

- **Gold per holder:** the census change equals that holder's journaled moves.
- **Realm gold:** the change equals the journal's sources minus its sinks.
- **Items per kind:** the change equals what the journal made minus what it destroyed. Houses, vendors and ships are treated as
  holders that turn a deed or contract into themselves and hand out keys.
- **Integrity:** no item id appears twice, no item has a bad shape, no World error, no failed undo.

It also measures the tick time through a `World.guard` wrapper (the #639 profiler, per system).

**What these numbers are, and are not.**

- They were measured once, in the sandbox container, in-process, with no network and no database. They are not staging numbers;
  item 5 (staging) belongs to the launch lead's slot.
- Test setup is stated at the top of each file. That covers skills, kit, given deeds, and characters set beside a station or a
  keeper (this harness has no pathing).
- The respawn tunic put on every ghost (`garment`) has no journal row. Each campaign expects exactly one per death. It is
  protected, cannot be traded and has no price.

## Results (last run)

| Campaign | What it does | Result | Ticks (avg / p99 / max ms) |
|---|---|---|---|
| `magic-pvp` | 100 mage duels; reports, loot, restore | pass | 1.67 / 4.05 / 11.7 |
| `dungeons` | 40 parties (4 warriors + healer), tiers 3-5 down to the boss, party loot | pass | 2.43 / 6.36 / 17.2 |
| `pets` | 100 tamers: tame, hunt, bond, defend vs 100 warriors, revive | pass | 4.47 / 10.2 / 41.0 |
| `gathering` | 70 nodes (ore, wood), 30 waters, 2 a node; empty, refill, again | pass | 2.80 / 6.96 / 37.2 |
| `housing` | 100 owners + 100 visitors: place, lock, secure, friends, vendors, transfer, upkeep, ruins | pass | 7.37 / 18.9 / 44.0 |
| `ships` | 40 sloops: boarding, deck PvP, loot at sea, deep-sea casts, sail back, dock | pass | 2.90 / 5.85 / 37.1 |
| `mixed` | 200 characters × 2 rounds: mine, smelt, forge, sell, fight, bank | pass | 2.05 / 8.75 / 37.7 |
| `findings` | GA2-W1 probe | **red (defect)** | n/a |

No campaign had a tick over 50 ms. Conservation was exact in every campaign, with one tunic per death and nothing else.

### Magic PvP (`magic-pvp`)

- **Casting:** 2,684 spells were prepared. 2,258 were held, 405 interrupted and 21 fizzled; 2,202 were released and 20 faded.
- **Reagents:** 5,009 were used, which equals the 5,009 reagent units in the 2,279 `spell.cast` rows.
- **Deaths:** 100, of which 79 were aggressors and 21 defenders. All 100 bodies were looted (25,000 gold) and all 100 ghosts restored.
- **Reports:** 13 murders were reported. **8 of the 21 killed defenders could not report their murder** (GA2-W1).

### Dungeon groups (`dungeons`)

- **Parties and progress:** 40 parties formed with party loot on. They took 663 stairs by real input and won 92 of 93 level fights.
- **Bosses:** raids of 3 parties killed 14 bosses (tier 3: 14/14, tier 4: 13/13, tier 5: 12/13). There was 1 raid wipe.
- **Deaths:** 77 members died. Party members looted 24 member bodies without a crime (0 members non-innocent afterwards), and all 77
  ghosts were restored.

### Pets (`pets`)

- **Taming and bonding:** 100 of 100 animals were tamed and 97 bonded.
- **Fighting:** in 94 fights, 89 pets fell and became spirits.
- **Reviving:** 81 of 129 revive tries succeeded; 44 got "You fail to call the spirit back.", which is a skill check.
- **Ownership and law:** no pet was lost or changed owner. Tamers stayed innocent and the attacking warriors went grey (94).

### Gathering (`gathering`)

- **Emptying:** all 70 nodes emptied after exactly their shared stock.
- **Refill:** all 70 regrew after the refill time. 67 of the 67 nodes worked again were a new generation.
- **Journal:** 2,317 yields made 2,317 gather rows. Tool wear was exact for 172 of 172 checked gatherers. 28 gatherers died to
  wild creatures.

### Housing (`housing`)

- **Building:** 100 houses were placed; 35 placements were refused as too close, then retried. Every door was refused to
  strangers (100). There were 100 lock-downs (a stool), 100 secured containers, 100 friends and 100 friend takes.
- **Vendors and transfers:** 20 vendors sold and were collected, and 20 houses were transferred. 90 owners prepaid upkeep.
- **Ruins:** 10 houses fell to ruins, and visitors took the 20 ruin items.
- **Persistence:** the house store holds 90 rows and 180 item rows, the same as the world.

### Combat aboard ships (`ships`)

No ship cannons exist, so nothing like them was invented. Each of the 40 sloops had a captain, two crew and two raiders.

- **Placing and boarding:** 40 sloops were placed from deeds. 40 of 40 raiders were refused at the locked plank. Then all 200
  boarded by the plank.
- **Deck PvP:** raiders attacked and defenders answered lawfully. 58 raiders, 35 crew and 23 captains died. 56 of 58 murdered
  defenders reported. The other 2 were refused with "You cannot report that one." The harness picks the killer by who was
  targeting the victim; those 2 were not investigated.
- **Law and loot:** afterwards 0 defenders had counts or a grey flag, and 80 raiders were grey. 116 bodies were looted on the decks,
  and 23 captains' keys went to the looters.
- **Sailing:** 40 of 40 sloops sailed out of a plank's reach of any shore by speech, and 36 came back. Nobody was ever off a deck or
  standing in open sea.
- **Deep-sea casts from the deck:** 708 casts gave 673 fish, 16 bottles, 8 rares and 11 "calm" results. **No serpent at sea.**
- **Docking:** **0 of 36 could dry-dock ("Clear her deck first.")**, because the looted bodies stay on the deck.

### Mixed professions (`mixed`)

Every character lived the same round twice: mine, smelt, forge daggers, sell, fight a boar, bank. The work was split over four
hubs: Harl at the Quay, Bertram at Abeerdoom, Tobias at the King's Mine and Brega at Mynoc.

- **Round 1:** 728 yields came from 728 strokes, made 714 bars and then 383 daggers. All 383 were sold (2,528 gold). 41 of 42 boars
  were killed and 200 deposits made.
- **Round 2:** 62 characters found their face still empty. Mynoc has only 16 grade 1 faces within 250 m for its 50 characters.
  158 sales were refused by empty shop purses ("I cannot afford that"), which is D-03 as designed.
- **Journal:** every round had one row per yield, smelt, dagger, sale and deposit.

## Findings

- **GA2-W1, defect (Medium), probe `tests/qa/2026-12-17-ga2-findings.test.ts`, red:** a realm's law keeps 96 aggression records
  (`LAW.DEFAULTS.maxRecords`, `shared/law.js`).
  - **Cause:** with more than about 96 fights under way, the oldest aggressor's record is evicted. The defender's lawful answer is
    then recorded as a new aggression, which gives the aggressor a right over the defender.
  - **Effect:** killing the defender is no longer a murder, so the ghost cannot report it.
  - **Where it showed:** 8 of 21 killed defenders in `magic-pvp` could not report. At 200 players this is reachable in ordinary play.
  - **Status:** the probe documents it; no fix is in this PR (the brief: report, don't fix design).
- **Observation, ships:**
  - **Docking:** a ship with a body on her deck cannot be dry-docked until the body decays. Players cannot clear an emptied
    corpse, so after any deck fight the owner waits.
  - **Serpents:** a serpent bite at sea turns into "calm", because a serpent only comes ashore after the angler
    (`gather.ts deepCatch`, by design). So nothing from the deep threatens a ship at sea.
  - **Owner question:** whether either should change is the owner's call. Neither is asserted.
- **Observation, tick time:** the spikes come from synchronized work in one tick, not from a sustained load.
  - **First-life creature pass:** tick 17 of every world, about 33-37 ms.
  - **Commands finishing together:** 200 gathering strokes about 20-24 ms, 200 crafts finishing in one tick about 27-35 ms, the
    first 100 tamings about 29 ms, about 15 ms of revives.
  - **Interest:** one spike of 19 ms.
  - Real players are not in step like the bots, so these are upper bounds. Average tick cost stays at 1.7-7.4 ms with 200 actors.
