# Player housing (design, UOR-3a)

Stage UOR-3 of [UOR_AUDIT_AND_PLAN.md](UOR_AUDIT_AND_PLAN.md): the audit ranked housing the largest gap between Shardfall and
the Renaissance-era sandbox. This document is the housing contract: what a house is, where it may stand, who may use it, how
it keeps its contents and how it falls, and how it fits the online server, the offline game, phones and the art pipeline.
The build backlog is in section 12 and, as rows, in [docs/server/MP_BACKLOG.md](../server/MP_BACKLOG.md) (MP-08h).

Old-school spirit, Shardfall's own names: a house is bought as a **deed** from an **architect**, placed on open land,
kept by paying its upkeep and visiting it now and then, and lost to anyone who wants its contents when it falls. No classic names, text or art.

## 1. Decisions

| # | Decision | Where it came from |
| --- | --- | --- |
| H-1 | **Land**: a house may stand on any open wild land of the main continent and its islands that passes the placement rules (section 4), not on marked plots. Never in a town's guarded ground, the starter grounds, dungeon pockets, storey pockets or the old starter island | owner, 2026-12-11: "take the recommended answers" to the audit's housing question; this is the recommended answer |
| H-2 | **Limit**: one house per account (any one of its characters owns it) | same |
| H-3 | **Upkeep and decay**: a weekly **maintenance fee** from the owner's bank (about 4 % of the deed price, section 7). A house falls only after **4 weeks unpaid**, or **90 days** with no visit by its owner or a co-owner, with warning stages before either | owner, 2026-12-11: "7 days is not good. Need maintenance fee and longer time to collapse" (replaces a 7-day draft) |
| H-4 | Online first; the offline game follows with the same shared rules (section 9) | this design (changeable) |
| H-5 | The deed price and the weekly fee leave the economy (gold sinks, journal category `housing`) | the fee is the owner's (H-3); the deed sink is this design (changeable; part of the open "online sinks are ~4 % of sources" question, [ECONOMY_SIM.md](../server/ECONOMY_SIM.md)) |
| H-6 | A fallen house's contents become a ruin pile anyone may loot without a crime (full-loot spirit) | this design (changeable) |
| H-7 | First houses are one storey; two-storey towers and keeps come in a later stage with dynamic storey pockets (section 10) | this design (changeable) |

Every number below is a constant in `shared/housing.js` (`HOUSE.*`), tuned there and nowhere else.

## 2. Words

- **Deed**: an item (`deed_<plan>`) bought from an architect. Using it starts placement. It can be traded, stolen, looted and
  banked like any item. A placed house can be turned back into its deed (section 8).
- **Plan**: one house design: footprint, kit material, roof, door side options, lockdown and secure counts, price.
- **House**: a placed plan in one realm, with an id `house:<n>`, an owner, lists, a sign, doors, condition and contents.
- **Sign**: a hanging signboard by the front door; tapping it opens the house menu. It shows the house name, the owner's name
  and the condition (section 7).
- **Lock down**: a house item fixed in place: it cannot be picked up, moved or stolen, survives restarts with the house and
  decays only with it.
- **Secure**: a lockable container locked down with an access level (owner / co-owners / friends / anyone).

## 3. Plans (the first set)

Footprints are in tiles (1 tile = 1 m) including walls; every plan builds with the existing town kit (`kitBuilding`,
`kitBuildingZ`, `kitBuildingL`, `src/envkit.js` `KIT_MAT`), so the first stage needs no new art.

| Plan id | Name | Footprint | Kit | Orientation | Lock downs | Secures | Price (gold) | Upkeep a week |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| `cottage_timber` | Timber cottage | 5 × 6 | timber, thatch-look roof | any door side | 40 | 1 | 30,000 | 1,200 |
| `cottage_stone` | Fieldstone cottage | 5 × 6 | stone | any door side | 50 | 1 | 36,000 | 1,400 |
| `cottage_whitewash` | Whitewashed cottage | 5 × 6 | whitewash, slate | any door side | 50 | 1 | 36,000 | 1,400 |
| `hall_timber` | Timber hall | 7 × 8 | darktimber, slate | any door side | 90 | 2 | 72,000 | 2,900 |
| `hall_granite` | Granite hall | 7 × 8 | granite, slate | any door side | 110 | 2 | 84,000 | 3,400 |
| `longhouse_l` | Corner house | 9 × 9, L | granite or whitewash, slate | wing south or east | 160 | 3 | 140,000 | 5,600 |
| `tower_stone` | Stone tower (later, two storeys) | 7 × 7 | granite | any | 220 | 4 | 260,000 | 10,000 |
| `keep_stone` | Small keep (later, two storeys) | 13 × 13 | granite, new keep pieces | any | 450 | 8 | 600,000 | 22,000 |
| `castle_stone` | Castle (much later; new art) | 25 × 25 | new castle kit | — | 900 | 15 | 1,200,000 | 40,000 |

Why these prices: the 30-game-day simulation (`npm run test:economy`, [ECONOMY_SIM.md](../server/ECONOMY_SIM.md)) earns a
character about 3,300 gold an online hour, and the median character ended with about 45,000. A cottage is then about ten
hours of play, a hall a few evenings and a tower or keep a long goal or a guild's purse, close to the era's proportions.
The weekly fee for a cottage is about 20 minutes of play, a tower's about three hours, a castle's a guild's evening. MP-08h-09
checks deeds and fees in the sim.

Turned buildings must be deeper than wide (`d ≥ 1.6 w`, CLAUDE.md), so a plan with an east or west door uses the turned
footprint of its own size (for example a cottage turns to 4 × 7). Each plan lists both footprints.

## 4. Placement

### 4.1 Where (H-1)

A house may be placed only where **every** footprint tile and a **2-tile margin** around it:

- is walkable open ground (grass, dirt, sand, scrub): no water, wall, floor, road tile, bridge, cliff, tree, rock, field or
  door; nothing is cleared to make room;
- is outside every town's guarded ground (`PROT`) and **at least 25 m** from it (towns keep their edges);
- is outside the starter grounds (`WILDS_STARTER.safe`, 230 m from Abeerdoom's gates), so new players' hunting land stays open;
- is not in a dungeon level (`LEVELS`), a storey pocket (`STOREY_SEA`), any reserved pocket sea, or the old starter island
  (kept for the future lawless island, owner note "long after, keep in mind");
- is **at least 12 m** from: a spawner's home (`wilds.js`, older populations), a camp's centre, a dungeon entrance or stair,
  a shrine, a resource node (ore vein, tree group, fishing spot), a station, a road (`ROADS`), a quest post and another
  house (houses may stand close, as in the era, but never block a road or a spawn);
- is not occupied by anyone (characters, creatures, pets, piles, bodies) at the moment of placing.

These rules are one function, `HOUSE.canPlace(world, plan, x, y, side)` in `shared/housing.js`, used by the server (the
authority), by the client's preview, by the offline game and by the tests. It returns `ok` or the first reason
(`water`, `road`, `town`, `starter`, `spawn`, `node`, `house`, `occupied`, `pocket` …) and the offending tiles for the
preview to paint red.

A lone tree blocks only its own tile; a **grove** (`HOUSE.GROVE`, 12 trees within 3 m) counts as a resource node for the 12 m
rule, so houses may stand in open woodland but not in a forest's heart (MP-08h-01; without it only 7 % of the land was open).

The world export gains a **housing mask** (`server/data/housing.bin.gz`: one byte per tile, 0 where a footprint or margin tile may
stand once the 12 m rules are applied to fixed things, else the first reason why not; its hash and counts in `resources.json`
`housing`), built by `tools/export-world.py` from the game's own data, so the
server checks fixed rules with one lookup per tile and only the dynamic ones (other houses, occupants) live.

### 4.2 How (the survey and the place)

1. The player uses the deed (or the architect's **survey rod**, a cheap tool that previews any plan without a deed).
2. A ghost of the house follows a point 4 m ahead of the character; tiles are tinted green (free) or red (blocked, with the
   reason in one line). The door side turns with a button (south, east, north, west); a turned side swaps to the turned
   footprint.
3. **Place** sends `house { op: 'place', deed, x, y, side }`. The server checks the account limit, the deed in the pack, the
   character within 12 m of the spot and alive, not in war mode for 10 s, then `canPlace`. On success, in one transaction:
   the deed is consumed, the house row is written, the journal records it, and the realm is told (`house.add`).
4. The placer is moved outside the door if they stood on the footprint; anyone else standing there blocks placing (rule above).

Placing takes no time and makes no noise. Placement is refused while the character is a criminal or a murderer (era: no);
it is **allowed** for a Greenhand (the era let new players own houses).

## 5. Ownership, access and bans

### 5.1 Lists

| Role | How | May |
| --- | --- | --- |
| **Owner** | the placing character | everything: lists, bans, lock down, secure, rename, rekey, demolish to a deed, transfer |
| **Co-owner** (up to 10) | added by the owner at the sign | open doors, lock down and release, secure containers, add and remove friends, ban, refresh decay |
| **Friend** (up to 50) | added by the owner or a co-owner | open doors, use secures set to friends, use the house as a safe logout spot |
| **Anyone** | — | enter only through an open door; take items that are not locked down |
| **Banned** (up to 50) | owner or co-owner, the target standing inside the house or at its door | cannot enter the footprint; moved out at once if inside |

Lists hold character ids (not names), so renames and borrowed names (Veiled Identity) change nothing.
A character of the owner's own account that is not the owner is treated as a friend unless banned.

### 5.2 Doors and keys

- House doors are the kit's doors (`regDoor`), shut by default, **locked** by default. A locked house door opens only for
  the owner, co-owners and friends, or for anyone carrying a **house key** of that house.
- The owner gets two keys at placing (one in the pack, one in the bank). Keys are ordinary items: they can be copied by a
  tinker for a fee, traded, **stolen and looted**: a stolen key lets the thief in (old-school). **Rekey** at the sign
  (owner only, 500 gold, journaled) makes every old key useless.
- House door locks **cannot be picked** and resist Open Seal: houses are safe unless a key or a friend lets someone in.
- An unlocked door (the owner can set "doors open to all" at the sign) lets anyone in: shops and taverns run by players.

### 5.3 Travel into houses

Blink Step, Rune Recall, Rune Gate and a pet's or summon's movement may not end inside a house footprint unless the caster
is the owner, a co-owner or a friend. Mark Rune inside a house works only for those three. (The classic blink-into-houses
trick is closed from day one.)

### 5.4 Public houses and rune libraries (SBX-2)

- **Public or private.** The owner's "doors open to all" at the sign is the era's public house: the sign window says "A
  public house", the sign button reads "House sign: … (public)" for everyone (the house view carries `pub: 1`), and anyone may
  walk in. The ban list still holds: a banned character never opens the door and is put out at once. "Make it private"
  locks the doors again (only the house's people and a key open them). Going public is news: the nearest town's crier calls
  "Hear ye! *name* near *town* stands open to all[, with a rune library for travellers]! Visitors welcome!" for a few game
  hours (`shared/roadlife.js` news kind `house`); locking a rune tome down in a public house calls it again.
- **Rune libraries.** A rune tome locked down in a house is a rune library (`H.isLibrary`). Whoever may use it
  (`H.libraryRefusal`: in a public house anyone not banned, in a private one the owner, co-owners and friends; a key lets
  you in, not into the library), standing inside within `H.LIBRARY.REACH` (2.5 m) of it, may:
  - cast Rune Recall or Rune Gate and choose one of its places, exactly as from a tome in the pack (the rune panel lists
    it as "Rune library");
  - spend one of its charges on Rune Recall (no scroll, reagents, mana or Magery; spent only on arrival);
  - bind their own Rune Recall scrolls into it as charges (a gift to the house; the scrolls are used up).
  Its places are put in and taken out only by releasing it (owner or co-owner), changing it in the pack, and locking it down
  again. Mark Rune never marks it.
- **Travel into houses is unchanged** (5.3): a library sends people out; a library place inside someone else's house still
  refuses anyone who is not one of that house's people.
- **Offline**: your own house's locked-down tomes are rune libraries for you (`src/magic.js libTomes`); public houses are a
  realm matter (nobody else comes in offline).
- **Online**: the storage view carries `lib` for those who may use it; `cast { op: 'release', rune, entry, house }`,
  `cast { op: 'prep', spell: 'magery.32', tome, entry, house }` and `house { op: 'bind', id, item }`. A library charge spent
  or bound rides the character's next write like any house item change (`houseTouch`), and is refused while another
  character's change to that tome is unsaved. Journal: `spell.charge` with `detail.house`, `house.bind` with the scrolls.

## 6. Contents: lock downs and secures

- Items dropped inside a house are **loose**: anyone inside may pick them up (no crime: it was always the owner's job to lock
  things down). Loose items in a house follow the ordinary ground pile decay **paused** while the house stands, so a tidy house
  is not needed, but a loose item counts toward the house's loose cap (`HOUSE.looseCap`, 125 stacks).
- **Lock down** (owner or co-owner, standing inside, the item inside): the item becomes part of the house. Counts against
  the plan's lock downs. **Release** returns it to loose. (Built, MP-08h-04: the item is locked down from the backpack where the
  owner stands, and release puts it back in the backpack, so house contents and the ground never share an item;
  [docs/server/HOUSING.md](../server/HOUSING.md) "Contents".)
- **Secure** (owner or co-owner): a container (chest, crate, armoire, lockbox) locked down with an access level. Its contents
  count against the container's own capacity, not the house's lock downs. Opening one is checked against its level by the
  server every time.
- Stealing (Snooping/Stealing, `theft.ts`) works only on loose items in a house and only on characters' packs, never on
  lock downs or secures.
- Lock downs and secures survive restarts with the house; they are **not** in any character's save.

Persistence: one row per house in `game.houses` (realm, id, plan, x, y, side, owner, account, lists, flags, condition,
refreshed_at, created_at, rev) and its contents in `game.house_items` (house id, item json, state `loose` / `down` /
`secure`, container, access). Every content change is written with the character's item transaction (the pattern of
`ground.ts` and `trade.ts`): the item leaves the pack and enters the house in one commit, and a journal row (`op` `house.down`,
`house.release`, `house.put`, `house.take`) records the move. The conservation harness ([CONSERVATION.md](../server/CONSERVATION.md))
gets a house bot (place, fill, lock down, kill -9, restart, count).

## 7. Upkeep, decay and the fall (H-3)

The owner decided (2026-12-11) that a week without a visit is far too short, and that a house is kept by a **maintenance fee**
with a **long** road to collapse. Two clocks run; the sign shows the worse of the two.

### 7.1 The weekly fee

- Every **7 days of realm time** after placing, the week's upkeep (section 3, about **4 % of the deed price**) is due.
- It is paid automatically, first from the house's own **upkeep purse**, then from the **owner's bank** gold. The owner does not
  need to be online. The payment is a sink: journal op `house.upkeep`, category `housing`.
- The owner or a co-owner may **prepay** at the sign: gold from the pack into the upkeep purse, up to **8 weeks** ahead. The
  purse is the house's (it moves with a transfer or sale, it falls with the house into the ruin pile).
- If neither the purse nor the bank holds the whole week, nothing is taken and the week is **unpaid**. An unpaid week is retried
  once a realm day; paying at the sign clears **all** unpaid weeks at once.

| Unpaid | Sign | What changes |
| --- | --- | --- |
| none | **Well kept** | — |
| 1 week | **Upkeep overdue** | login warning to the owner and co-owners |
| 2 weeks | **Falling behind** | warning; the sign shows the sum owed |
| 3 weeks | **Neglected** | no new lock downs or secures |
| 4 weeks (28 days) | — | the house **falls** at the next hourly pass |

### 7.2 The visit clock (abandoned houses)

Paying alone does not keep a house forever: a long-gone player's bank would hold the land for years. `refreshed_at` is set
when the **owner or a co-owner enters** the footprint (or opens a house door from outside); friends do not refresh.

| Without a visit | Sign |
| --- | --- |
| under 30 days | (as the fee clock says) |
| 30 – 60 days | **Quiet** |
| 60 – 80 days | **Looks abandoned** |
| 80 – 90 days | **Close to falling** |
| 90 days | the house **falls** at the next hourly pass, even if paid |

So an active owner only needs one visit in three months and enough gold in the bank; a quitting owner loses the house after
about four weeks if the bank runs dry, or three months if not.

### 7.3 Shared rules

- **Downtime does not count.** Both clocks run on realm time with the living-world downtime cap: a realm that was down for a
  day gives every house a day back, and no fee is charged for it. A GM can freeze upkeep and decay realm-wide
  (`HOUSE.decayOn`, off for closed tests); a GM compensation can pay weeks (journal `gm_grant`).
- **Warnings** at login to the owner and co-owners from "Upkeep overdue" or "Quiet" onward, naming the house, the town it is
  nearest and the days left ("Your stone cottage north of Mynoc owes 2 weeks of upkeep (1,400 gold). It falls in 13 days.").
- **The fall** (H-6): the house, its sign and its doors vanish; every lock down, secure container (with contents), loose item
  and the upkeep purse's gold become one **ruin pile** on the ground at the footprint (`ground.ts`, the ordinary pile timer, a
  corpse-length minimum), lootable by anyone, no crime. Characters inside are moved to the nearest free tile. The deed is lost.
  Journal: `house.fall` (items and gold to the ground). The owner's account may place a new house at once. (Built, MP-08h-05: the
  ruins are one or more piles at the footprint's middle, in transit until the fall's own write deletes the house and writes the
  ground together; an owner who is away pays from the bank by a promise taken when they come back, since an absent owner's bank
  cannot change; [docs/server/HOUSING.md](../server/HOUSING.md) "Upkeep and the fall".)
- Numbers (`HOUSE.upkeepRate` 0.04, `HOUSE.prepayWeeks` 8, `HOUSE.unpaidFall` 4, `HOUSE.visitFall` 90 days) are first values;
  MP-08h-09 runs them through the economy sim. Honest scale: with ten players online the sim mints about 70,000 gold a game
  day, so housing fees alone will not close the sink gap; they add a steady, wanted sink on top of the deeds.

## 8. Demolish, transfer, sale

- **Demolish to a deed** (owner, inside, out of combat 60 s, the house empty of lock downs, secures and loose items): the house
  vanishes and its deed goes into the owner's pack (or the bank if the pack is full). No gold changes hands.
- **Transfer** (owner, at the sign): the house passes to another character standing within 3 m who accepts; refused if their
  account already has a house. Lists are cleared, locks rekeyed.
- **Sale through trade** (UOR-3g): a **title deed** (a temporary item naming the house) put in the secure trade window
  ([TRADE.md](../server/TRADE.md)); on the trade's commit ownership moves in the same transaction. Refused at the offer if the
  buyer's account already has a house.
- **The architect buys deeds back** at 70 % of the price (a deed, not a placed house). Built (MP-08h-06): paid outside the D-03
  purse, as deeds are sold outside it (a 1,000-gold purse could never buy back a 30,000-gold deed); the other 30 % stays a sink.
  QA v0.311 (call taken for the owner while he was away, open to change): the coins go to the backpack as far as the character can
  carry them and the rest straight into the bank (98,000 gold is 245 wt, so a STR 40 seller was left Immobile); the 70 % is unchanged.
  Buying checks the backpack as it will be once the coins paid from it are gone, before anything is charged.

Built in MP-08h-06 (online): demolish, transfer and the buy-back, with two choices made while building: demolish also needs no hired
vendors and nothing owed, and gives the upkeep purse's gold back to the owner; a transfer offer waits 30 s for the other's Accept. The
title deed in the trade window is built too: a standing house is sold or given furnished, with the items and gold in one write
([TRADE.md](../server/TRADE.md) "Houses"). [docs/server/HOUSING.md](../server/HOUSING.md) "Demolish, transfer, buy-back".

## 9. How it fits the rest

### 9.1 Online server (authority)

- **Realm**: every house belongs to one realm; rows are realm-fenced on every write (MP-02-01). One server process per realm.
- **World view**: houses are a dynamic overlay on the exported world, like fields (`COL.setFields`): `COL.setHouses` adds the
  walls' colliders and doors to the realm's walkable view, so characters, prediction (`shared/movement.js`), creatures and
  line of sight agree. The welcome sends `houses` (id, plan, x, y, side, name, owner name, condition, door states, lock-down
  item views); changes go out as `house.add`, `house.update`, `house.remove`.
- **Messages**: `house { op: 'survey' | 'place' | 'sign' | 'name' | 'list' | 'ban' | 'unban' | 'down' | 'release' |
  'secure' | 'access' | 'rekey' | 'doors' | 'demolish' | 'transfer' | 'eject' }`. Every op checks role, distance (≤ 3 m
  from the sign or inside), alive, and paces to one per 250 ms per connection.
- **Economy journal**: new category **`housing`** (a sink: deed purchases, weekly upkeep, rekey fees, key copies; the architect's buy-back is
  `shop_sell` like any sale). Item moves into and out of houses are journal rows without a category (gold does not change).
- **PvP law** ([PVP_LAW.md](PVP_LAW.md), `shared/law.js`): a house is not guarded ground; fighting in a house follows the
  ordinary law. Taking loose items is not a crime (section 6); taking from a ruin pile is not a crime. Banning or ejecting
  someone is not an attack. Guards never come to a house.
- **Greenhand** ([GREENHAND.md](GREENHAND.md)): a Greenhand may own, place, co-own and be a friend; Greenhand protection
  holds inside houses as everywhere. A Greenhand may loot a ruin pile (it is ownerless ground).
- **Logout** ([LOGOUT.md](../server/LOGOUT.md), D-05): inside a house where the character is owner, co-owner or friend, out of
  combat for 2 minutes, counts as a safe rest (`Rest` gains `'house'`): the character leaves at once.
- **Living world**: creatures never enter houses (their path treats house walls as solid; doors stay shut to them); wilds
  spawners whose roaming circle touches a new house keep their home (spawners are never moved, standing rule).
- **Security review**: placement, lists, contents, transfer and sale are critical systems (accounts, items, trading):
  architect design (this), Opus implementation, independent `shardfall-security` review, QA (CLAUDE.md).

### 9.2 Offline game

The offline game is a single-player sandbox and keeps its own save. Housing offline uses the same `shared/housing.js`
rules and plans: the save gains `houses` (one house; a save-version bump, a migration that adds an empty list, a backup and a
test, per the save rule). Offline houses never move online (offline saves are never authoritative online). Offline upkeep
and the visit clock use play time, not real time, so a player who leaves for a month does not come back to a ruin.

**Built (MP-08h-08, `src/housing-offline.js`).** Oswin Marl sells deeds and the rod offline (pack then bank; buy-back 70 %). The
survey is judged in the game against the exported mask (`onHousingSource`, made once per session), other houses and anyone standing
there; the placer, pets and companion are moved to the door. Offline the player is the only owner: the door opens for them without a
key and townsfolk never open it, so there are no keys, lists or rekeying. Lock downs only (no secure containers: nobody else can take
anything), up to the plan's lock downs, goods only. The sign renames, prepays, pays arrears and takes the house down (deed, purse and
lock downs back). A fall leaves the lock downs in a ruin pile at the door. Save format 11 (`houses`), migration adds `[]`, backup
`.prev10`; test `tests/housing-smoke/offline.py`.

### 9.3 Phone and controls

- **Placing**: the deed's use button opens placement; the ghost follows the character; on-screen buttons **Turn** (door
  side), **Place**, **Cancel**; dragging the ghost moves it one tile at a time; blocked tiles red with the reason above the
  buttons. On computers: right mouse walks as usual, **R** turns, **Enter** places, **Esc** cancels.
- **The sign** opens one carved-wood window (the UI style rule) with tabs **House** (name, condition, doors open/locked,
  rekey, demolish, transfer), **People** (co-owners, friends, bans: add by tapping a character in view or from the list of
  those in view; no free-text names), **Storage** (lock downs used / total, secures). It never hides the HUD or blocks WASD
  (UI rule).
- **Lock down / release / secure**: tap an item in the house, then the action in the item's menu (no new hotkeys).
- **Upstairs** later: the storey drawing rules of `src/storeys.js` (section 10).

### 9.4 Wiki and docs

The player wiki gets a Housing page in the PR that ships placement (prose pages are updated in the same PR, standing rule);
until then the wiki marks housing "coming soon". Server details go into `docs/server/HOUSING.md` with MP-08h-02.

## 10. Art

- **Stage 1 needs no new art**: houses are built from the town kit (all `KIT_MAT` materials, both orientations, L wings),
  with doors, windows and chimneys as in town.
- **New pieces (rendered in Blender on the owner's PC, never Ludo unless the owner says yes)**, in order of need:
  1. the house **sign** and its bracket (a signboard with the name painted by code), two orientations;
  2. the **survey ghost** (drawn in code: tinted tiles and wall outlines; no art);
  3. **interior fittings** worth locking down: armoire, bookcase, crates, a strongbox (secure), rugs (the town furniture
     already covers beds, tables, chests);
  4. **tower and keep pieces**: a round or square tower wall set, battlements, a portcullis door, a keep courtyard; and the
     **stair piece** already wanted by `src/storeys.js` (`stair_oak_x` / `_z`);
  5. **castle kit** (much later).
- Handoff for the owner's PC follows `docs/art/` and the Blender rules in CLAUDE.md (scripts and inputs in the repo, `.blend`
  masters rebuilt into `work/`).
- **Two storeys** (towers, keeps): the linked-storey method of `src/storeys.js`, made dynamic: a reserved **house storey sea**
  of fixed-size pocket slots (chosen and tested open water in MP-08h-10, clear of `STOREY_SEA` and every dungeon pocket); a
  placed tower takes a free slot in its realm, the pocket is written into the realm's walkable view with the house, and the
  slot frees when the house falls or is demolished. The slot count caps multi-storey houses per realm; the sign says so when
  none is free.

## 11. Tests

- `tests/server/unit/housing.test.ts`: placement rules (each refusal), account limit, deed consumed once, lists and roles,
  doors and keys, travel refusals, lock down / secure caps, theft limits, upkeep (purse, bank, unpaid stages, arrears), the visit
  clock, downtime, the fall into a ruin pile,
  demolish, transfer, sale through trade, journal rows and the supply audit.
- Conservation harness: a house bot (place, fill, lock down, kill -9 between writes, restart, counts equal).
- `tests/e2e/online_flow.py` case: buy a deed, place a cottage, lock down a chest, log out inside (leaves at once).
- `tests/world-smoke/wilds.py` keeps passing with houses placed on its heaviest cells (houses never move spawners).
- Offline: a housing smoke test (place, save, load, decay by play time) and the old-save migration test.
- Economy sim: deeds bought by the sim's characters once they can afford one; report the `housing` sink share.

## 12. Build backlog (MP-08h, the UOR-3 rows)

One fresh thread and one PR per row; builders open the PR, trigger CI once and stop. ★ = independent security review before merge.

| Row | Task | Model | Depends | Notes |
| --- | --- | --- | --- | --- |
| MP-08h-01 | `shared/housing.js`: plans, `HOUSE.*` constants, `canPlace`, roles, decay stages; the export's `housing` mask in `tools/export-world.py` | Opus medium | this doc | no gameplay yet; unit tests for every rule |
| MP-08h-02 ★ | Server houses: migration (`game.houses`, `game.house_items`), `server/src/world/housing.ts`, `COL.setHouses`, welcome `houses`, `house { op: 'place' }`, architect counters selling deeds (journal `housing`), survey rod; client placement ghost and rendering from the kit | Opus medium | 01 | the first playable slice; `docs/server/HOUSING.md` |
| MP-08h-03 ★ | Ownership: sign window, co-owners/friends/bans, eject, locked doors, keys and rekey, travel refusals, house as safe logout spot | Opus medium | 02 | |
| MP-08h-04 ★ | Contents: loose / lock down / secure with access levels, caps, theft limits, persistence with the item transaction, conservation bot | Opus medium | 03 | built (vNEXT) |
| MP-08h-05 ★ | Upkeep and the fall: weekly fee from the upkeep purse then the bank, prepay, unpaid stages, the 90-day visit clock, downtime cap, hourly pass, ruin pile, login warnings | Opus medium | 04 | gold moves: security review · built (vNEXT): [docs/server/HOUSING.md](../server/HOUSING.md) "Upkeep and the fall" |
| MP-08h-06 ★ | Demolish to a deed, transfer, architect buy-back, title deed sale through trade (UOR-3g) | Opus medium | 05, MP-06-02 | |
| MP-08h-07 | Wiki Housing page, docs polish, e2e case (`tests/e2e/house_flow.py`, #734) | Sonnet medium | 02–06 | |
| MP-08h-08 | Offline housing (save bump, migration, backup, test; play-time decay) | Opus medium | 05 | |
| MP-08h-09 | Economy sim: housing purchases, weekly upkeep and the `housing` sink share; price and fee check | Opus medium | 05 | may retune prices and fees in `HOUSE.*` |
| MP-08h-10 | Art batch 1 (sign, fittings, stair piece): Blender scripts and handoff for the owner's PC | art engineer (Sonnet) | 02 | renders on the owner's PC |
| MP-08h-11 | Two-storey houses (tower, keep): house storey sea, dynamic pockets, tower/keep pieces | Opus medium | 05, 10 | art on the owner's PC first |
| MP-08h-12 | Castles | Opus medium + art | 11 | much later; owner's go-ahead on scope |

Player vendors (UOR-4a) and guild charter stones (UOR-2b) build on MP-08h-04.

The owner may choose how the house looks (roof, limewash, garden, windows, floor, fireplace): `docs/design/HOUSE_LOOKS.md`.

## 13. Still open (not blocking the first slice)

- Prices, the 4 % weekly fee, 4 unpaid weeks and the 90-day visit clock are first numbers; MP-08h-09 checks them against the
  sim and the owner may change them.
- Whether a lawless island (the future pirate haven) allows houses with looser rules.
- How many house storey slots a realm needs (MP-08h-11).
