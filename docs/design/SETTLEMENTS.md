# Player settlements: hamlets (design, SBX-11)

Row SBX-11 of [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md). **Owner decision (2026-12-13, audit §6.4): settlements come later, after
furniture and public houses show houses being used; design only for now.** This document is that design. It adds no game code and
changes no number; every number in it is a first value for the builder to put in one shared constant table and the owner to change.

Players whose houses stand close together may charter a **hamlet**: a name on the map, a **moot stone** where its households
vote for a **reeve**, a **common purse** they pay into, and a few paid services: a notice board, a market stall, a watch post with
hired wardens. It is old-school in spirit (players make the world's places, nothing is safe for free, everything costs upkeep) but
it is **ours, beyond the era**: the classic game never let players found towns. All names here are the game's own.

## 1. What it is, in one screen

| | |
| --- | --- |
| **Who founds it** | the owners of at least **3 houses of 3 different accounts**, standing within **60 m** of one spot, each owner past the Greenhand standing |
| **How** | a **hamlet charter** bought at the Crown Office in Abeerdoom (20,000 gold, a sink), used at the chosen spot to raise the **moot stone** |
| **What it gets** | a name on the world map and the minimap; a 40 m **bounds** circle; a common purse; a reeve; up to four **fixtures** (notice board, market stall, watch post, signposts) |
| **What it never gets** | guarded ground, a bank, a healer, a shrine, a moongate, a standard in the banner war. Towns stay the realm's centres |
| **What it costs** | a weekly **levy** from the common purse: the moot stone plus each fixture; unpaid fixtures stop at once, and a hamlet unpaid for 4 weeks dissolves |
| **What it changes for others** | inside the bounds a new house needs the reeve's **permit**; nothing else. Anyone may walk, fight, hunt, gather, steal and loot there under the ordinary law |
| **Where** | online only. The single-player game has one house and nobody to settle with |

## 2. How it builds on what exists

| System on `main` | What the hamlet uses | What it does not change |
| --- | --- | --- |
| **Housing** (`shared/housing.js`, [HOUSING.md](HOUSING.md)): one house per account, `H.HOUSE_GAP` 12 m, upkeep purse, the 90-day visit clock, the fall | a **household** is one standing house; the founding count, votes and the levy share are per house, not per character. `canPlace` gains one dynamic reason, `hamlet` (§5.1) | house plans, prices, upkeep, the fall, the ruin pile, lists, keys, bans |
| **Towers, keeps, castles** (`later: true`, MP-08h-11/12, SBX-12) | a keep or castle inside the bounds counts as one household like any house; when they open, a keep may hold the moot stone in its yard (the later village step) | they stay blocked on the owner's PC art |
| **Public houses and rune libraries** (SBX-2, HOUSING §5.4) | a public house in a hamlet is listed on the moot stone and in the crier's hamlet news; a rune library there is the natural travel point into a hamlet | travel refusals inside others' houses |
| **Player vendors** (`H.VENDOR`, [VENDORS.md](VENDORS.md)) | the **market stall** is a vendor spot outside any house, with the same hire contract, wages, quitting and dismissal (§6.1) | vendor rules, prices, the hirer-only rule |
| **Notice boards, contracts, bounties** ([BOARDS_AND_ESCORTS.md](BOARDS_AND_ESCORTS.md), [CONTRACTS.md](CONTRACTS.md)) | the hamlet **board** is one more board; contracts may be posted there | escrow, bounty rules (reds only) |
| **Town criers, herald adverts** (`shared/roadlife.js`, [HERALD_ADVERTS.md](HERALD_ADVERTS.md)) | criers in the nearest town give hamlet news (founded, fallen, market open); adverts may name a hamlet | the clean filter and its limits |
| **Guilds** ([GUILDS.md](../server/GUILDS.md)) | none: a hamlet is a place, a guild is a company. A guild founds a hamlet by its members owning houses together. The reeve may name one **patron guild** whose tag shows on the moot stone (ST-3, cosmetic) | guild wars, the law's `atWar` |
| **Banner war** ([BANNER_WAR.md](BANNER_WAR.md)) | hired wardens reuse the side guards' code (`guardHp`, regen, killable, no body or marks) | hamlets have **no standard** and cannot be held (§9, question 5) |
| **PvP law** ([PVP_LAW.md](PVP_LAW.md), `shared/law.js`) | wardens answer greys, reds and anyone who attacks a household member or a warden inside the bounds | **no** guarded ground, no new crime; murder in a hamlet is murder, as anywhere in the wilds |
| **Living wilds** (`src/wilds.js`) | wardens fight hostile creatures that come into the bounds (as town guards do online, MP-04-03b) | spawners never move (standing rule); a hamlet needs no wilds of its own |
| **Economy journal** ([ECONOMY_LEDGER.md](../server/ECONOMY_LEDGER.md)) | one new category, **`settlement`** (sinks only) | D-03 shop purses, `SF.GEAR_SELL`, every shop price |

## 3. Founding

1. **Houses first.** At least **3 standing houses**, owned by characters of **3 different accounts**, with every footprint inside a
   60 m circle around the chosen spot. Houses already stand 12 m apart (`H.HOUSE_GAP`), so three houses fit easily; a hamlet is
   simply where players already chose to live together.
2. **The charter.** One of the owners buys a **hamlet charter** (`hamlet_charter`, an ordinary item: tradeable, stealable, lootable,
   like a deed) from the **clerk of the Crown Office** in Abeerdoom for **20,000 gold** (sink, journal `settlement`). The clerk is an
   existing townsperson given a counter; no new art.
3. **The spot.** The founder uses the charter on open ground. The spot passes the house placement mask for a 3 × 3 stone (no road,
   water, node, spawner, camp, station) and:
   - is at least **150 m** from any town's guarded ground (towns keep their hinterland; houses need only 25 m);
   - is at least **200 m** from another hamlet's moot stone (bounds never overlap, with room between);
   - is outside the starter grounds (`WILDS_STARTER.safe`), dungeon and storey pockets, the old starter island and the banner war
     strongholds (keep 150 m from Oathwatch and Scarlet Spire);
   - has the founder's own house and at least two other accounts' houses within 60 m.
4. **The consent.** The other owners are asked on the spot (a page like a trade offer, 60 s, they need not stand there: online owners
   get it in the journal with an Accept button at their sign, offline owners have 3 days at their sign). The hamlet is **pending**
   until 3 households, including the founder's, have accepted; a pending charter is held, not spent, and goes back to the founder if
   the 3 days run out.
5. **The name.** The founder names it (3–24 letters, `shared/chat.js` `clean`, the reserved-name list, no classic-UO name, no town's
   name, no staff word). A GM may rename it (audited, as a compensation).
6. **Raised.** On the third acceptance, in one write: the charter is consumed, the hamlet row and the moot stone are written, the
   founder becomes the first reeve, the realm is told (`hamlet.add`), the nearest town's crier gets news, and the map gains the name.

**Why three accounts, past Greenhand.** One person may own several accounts; three is a real cost (three houses, three deeds, three
upkeeps) and a hamlet's powers are small. Owners must be past the first 5 hours of play so throwaway accounts cannot found anything.

## 4. Households, the reeve and the moot

### 4.1 Households

- A **household** is a house inside the bounds whose owner has joined. The house's owner speaks for it; co-owners may vote only if
  the owner names them proxy at the sign.
- A house inside the bounds that is not a household is just a house: it pays no levy and has no vote.
- **Joining**: the owner asks at the moot stone; the reeve accepts or refuses. **Leaving**: the owner leaves at once, at any time.
- A household's house that falls, is demolished, or passes to another account leaves the hamlet; a new owner may ask to join.
- **Size**: at most **12 households** at first (the bounds hold about that many houses at 12 m apart). Villages (the later village step) may hold more.

### 4.2 The reeve

- One reeve, elected by the households (**one vote a house**, not a character). Term **14 days**.
- Election: any household owner stands at the moot stone (at most 6 candidates) for 24 h, then voting runs 24 h. Ties go to the
  household that joined first. With no candidate, the reeve stays on.
- **Recall**: a majority of households may recall the reeve at any time (24 h vote); a new election starts at once.
- The reeve: accepts and refuses households; grants and withdraws **house permits** in the bounds (§5.1); turns fixtures on and off
  (§6); hires and dismisses wardens; names a **deputy** who may do the same while the reeve is away 7 days; renames the board header
  and the moot stone's notice (one line, clean filter).
- The reeve **never** withdraws gold from the common purse (§7). There is nothing to embezzle, so there is nothing to scam.
- Messages to households are journal lines and the moot stone's notice, never a chat window (standing rule).

## 5. The bounds and the land

### 5.1 The house permit (the only claim)

- The bounds are a **40 m circle** around the moot stone, drawn as a faint ring on the map and a row of boundary stones on the ground
  (existing prop sprites).
- Inside the bounds, placing a house needs a **permit**: the reeve adds a character to the permit list (up to 12, each lasting 7 days).
  `H.canPlace` gains a dynamic reason `hamlet`, judged like other houses (no export change). Houses already standing are never touched.
- The bounds block **nothing else**: walking, riding, fighting, hunting, gathering, camping, ships at the shore, vendors inside houses,
  public houses, theft, looting. Anyone may come in; no one can be banned from a hamlet's land (house bans stay per house).

**Why a claim at all.** Without one, a rival can drop a cottage in the middle of a hamlet's square to spite it, and the classic answer
(wait for it to decay) takes three months. The permit is the smallest claim that stops this: it governs only new houses, only in a
small circle, only while the hamlet stands and pays.

### 5.2 Fixtures stand on fixed slots

The moot stone has **six slots** around it at fixed offsets (8–14 m out, turned to fit the ground, checked against the mask when the
hamlet is raised). Fixtures go only on slots, so there is no placement editor, no spam and no walling-off of a road.

## 6. Fixtures (the services)

Every fixture is built from art already in the game (town kit props, the board, a market stall, a watch hut from `kitBuilding`,
wardens from `SF.WARDROBE`): **0 Ludo credits**, no Blender work before the village step.

| Fixture | Slots | What it does | Levy a week |
| --- | ---: | --- | ---: |
| **Moot stone** (always) | — | the hamlet's window: name, reeve, households, purse, votes, notice, permits; the map name; crier news | 1,500 |
| **Notice board** | 1 | one more board for notes, contracts and bounties ([CONTRACTS.md](CONTRACTS.md)); the reeve's notice pinned on top | 200 |
| **Market stall** | up to 2 | a vendor spot outside any house (§6.1) | 500 each |
| **Watch post** | 1 | a hut and up to 2 hired **wardens** (§6.2) | 600, plus 1,000 a warden |
| **Signposts** | — | a post on each road within 120 m pointing to the hamlet | 100 |

A full hamlet (board, 2 stalls, watch post with 2 wardens, signposts) costs **5,400 gold a week**; with 6 households that is 900 each,
under a cottage's own upkeep (1,200). A bare hamlet (stone only) costs 1,500.

### 6.1 Market stall

- A household owner hires a vendor at a free stall with the ordinary **vendor contract** (1,250 gold), as in a house
  ([VENDORS.md](VENDORS.md)): same goods limit, wages from the vendor's own gold, quitting keeps the goods, only the hirer manages it.
- Differences: anyone may buy (there are no doors); the stall vendor stands at the stall; the hamlet's levy pays for the stall, the
  hirer pays the vendor's wage. If the stall's levy goes unpaid, the stall closes (the vendor stops selling, keeps goods and gold).
- The reeve may set a **stall fee** of 0–5 % of each sale, paid by the buyer on top and put into the common purse (moved gold, not new).

### 6.2 The watch post and its wardens

- Up to **2 wardens**, ordinary existing human NPCs dressed from `SF.WARDROBE`, standing at the post and walking the bounds.
- They attack: **reds and greys** inside the bounds (as town guards would, but they are no guards), anyone who **attacks a household
  member or a warden** inside the bounds (the law's aggressor test, `shared/law.js`), and **hostile creatures** that come in. They never
  attack a Greenhand and never leave the bounds.
- They are **killable** (the banner war's hired guard code: `guardHp` 250, regen 1 a second, no body, no loot, no marks). Killing a
  warden is a crime under the ordinary law (it is an innocent NPC). A slain warden is gone until rehired (a new 1,000-gold week).
- The hamlet is **not guarded ground**: no instant guard, no guard call, no new crime, PvP law unchanged. A strong party can raid a
  hamlet; the wardens make it cost something.

## 7. The common purse and the economy (conservation)

- **In**: any character may pay gold into the purse at the moot stone (pack, then bank), as with a house's upkeep purse. Stall fees
  add to it (§6.1). Nothing else.
- **Out**: only the weekly levy and warden hires, which are **sinks** (journal `settlement`, ops `hamlet.charter`, `hamlet.levy`,
  `hamlet.hire`). There is **no withdrawal**, by anyone, ever.
- **Prepay** limit: the purse holds at most **8 weeks** of the current levy (as house prepay); payments past that are refused.
- **Dissolution** (§8): whatever is left in the purse is **lost** (a sink), not dropped as a pile. A pile would let a reeve dissolve the
  hamlet and loot the purse: the withdrawal we just forbade.
- **Conservation holds** because every gold move is one of three kinds already proven: a player's gold into a held balance inside the
  player's own item transaction (as the house upkeep purse, MP-08h-05), a held balance destroyed by a journaled sink (as house upkeep),
  and a buyer's gold split between a vendor and the purse in one transaction (as vendors and the steward's tax). No gold is created.
  The purse balance joins the supply audit (`tests/server/conservation.test.ts`) like house purses and vendor gold.
- **Size of the sink.** At 5,400 a week a full hamlet takes back about 770 gold a day; with ten players online the sim brings in about 60,000 new gold a
  game day (GOLD_SINKS.md), so a few hamlets add 1–5 points to the sink share. The economy sim (ST-6) must stay at 0 violations with
  recurring sinks in the 25–40 % band.

## 8. Upkeep, decline and dissolution

The levy is due every **7 days of realm time** after the founding; downtime never counts (as houses).

| State | What changes |
| --- | --- |
| **Paid** | everything works |
| **Levy unpaid** (the purse cannot pay the whole week) | the moot stone still stands and votes run, but **every paid fixture stops** at once: wardens leave, stalls close, the board shuts. Retried daily; a payment at the stone that covers the week restarts them |
| **4 weeks unpaid** | the hamlet **dissolves** |
| **Fewer than 3 households** (of 3 accounts) | a 14-day warning on the stone and in the journal; still fewer after 14 days, it **dissolves** |
| **No household owner visits the bounds for 30 days** | dissolves (the house visit clock already removes the houses later; this removes the name sooner) |

**Dissolution**: the moot stone, fixtures and boundary stones vanish; the name leaves the map; the purse is lost (§7); stall vendors
are dismissed to their hirers (goods and gold to the backpack or the bank, as a dismissal); notes on the board are returned or
expire as on any board; permits end. **Houses are untouched.** The crier announces it. The charter is not returned. The households may
charter again at once.

The reeve may also dissolve the hamlet with a majority vote of households (24 h).

## 9. What a hamlet is not (and why)

- **No bank, healer, shrine, moongate, stable or teacher.** Towns stay where players meet, buy, heal and travel; a hamlet is a
  neighbourhood, not a replacement capital. Rune libraries in public houses already give travel.
- **Not guarded ground.** Old-school PvP and full loot reach everywhere outside towns.
- **No standard, not held in the banner war.** The four charter towns are the war's prize (BANNER_WAR §6); a fifth kind of prize
  would split it. Sworn characters may live in hamlets as anywhere.
- **No taxes on houses.** The levy is paid by whoever chooses to pay into the purse. A household that pays nothing keeps its vote; the
  hamlet's politics settle who carries whom.
- **No walls or gates** that block movement, no claim beyond the house permit.

## 10. Online model and saved state

- **Table** `game.hamlets` (realm-fenced on every write, MP-02-01): id, realm, name, x, y, reeve, deputy, households `[house id]`,
  permits, slots and fixtures, purse, levy state (`dueAt`, unpaid weeks), election, notice, created, rev. A small table of its own,
  not the guilds' world-state row, because it changes with houses and gold.
- **Atomic writes** follow the patterns already in use: the founding is **pending** until the founder's item write commits and carries
  the hamlet row (as a guild founding, `World.guildDue`); a payment into the purse rides the payer's item transaction (as a house
  edit, `houseWrites` with a `rev` guard); a stall sale rides the buyer's transaction (as a vendor sale). The hourly pass (with the
  house upkeep pass, inside `World.guard`) takes levies and dissolves, writing the row on change.
- **Welcome and updates**: `hamlets` (id, name, x, y, radius, reeve name, household count, fixtures on) in the welcome; changes as
  `hamlet.add | hamlet.update | hamlet.remove`. Map labels go through `MAPROT` / `mapPt` like every map point.
- **Messages**: `hamlet { op: 'raise' | 'accept' | 'join' | 'admit' | 'refuse' | 'leave' | 'stand' | 'vote' | 'recall' | 'permit' |
  'unpermit' | 'fixture' | 'hire' | 'dismiss' | 'pay' | 'fee' | 'notice' | 'deputy' | 'dissolve' | 'view' }`; every op checks role,
  distance to the stone (3 m) where it says so, alive, and paces at one per 250 ms; votes once per election per house.
- **Deleting a character** who is reeve hands the office to the deputy, else the household that joined first (the house rule already
  blocks deleting a house owner).
- **Offline**: none. The clerk's charter is an item of the offline game too; its button says hamlets are chartered online. No save
  format change.

## 11. Anti-grief checklist

| Grief | Answer |
| --- | --- |
| A rival's house dropped in the square | the house permit inside the 40 m bounds (§5.1) |
| A hamlet used to lock up land | bounds only stop new houses, are capped at 40 m, need 3 standing households, and dissolve when unpaid, shrunk or abandoned |
| One player founding with alts | 3 accounts, each past Greenhand, 3 houses with deeds and upkeep; the powers gained are small |
| Taking over by joining | the reeve admits households; recall needs a majority; one vote per house |
| A reeve scamming the purse | no withdrawals; dissolution destroys the purse |
| Wardens used as weapons | they attack only greys, reds, aggressors and creatures, only in the bounds, never Greenhands; they are killable |
| Offensive names | clean filter, reserved names, GM rename (audited) |
| Blocking roads with fixtures | fixed slots checked against the mask (no road, node, station) |
| Hamlets near towns or the start | 150 m from guarded ground, out of the starter grounds and the old starter island |
| Dead hamlets cluttering the map | 30-day visit rule, 4-week unpaid rule, the 3-household rule |
| Spamming the crier | one news line per event, at most one a day per hamlet |
| Server load | a 40 m circle test per placement and per warden tick, at most a few hundred hamlets a realm; wardens tick with the interest area |

The server work (ST-2, ST-3, ST-4 stall, ST-5) moves gold and items and changes placement: **critical systems**, so each gets an independent
`shardfall-security` review before merge (CLAUDE.md).

## 12. Build steps

One fresh thread and one PR per step; builders open the PR, trigger CI once and stop. ★ = independent security review.

| Step | Task | Size | Model | Depends |
| --- | --- | --- | --- | --- |
| ST-0 | This design (docs only) | S | — | — |
| ST-1 | `shared/settlements.js` (`SF_HAMLET`): constants, the founding check, bounds and slot geometry, the `hamlet` reason for `H.canPlace`, levy and state machine as pure functions; unit tests for every rule | M | Opus medium | owner's go-ahead |
| ST-2 ★ | Server: `game.hamlets` migration, the Crown Office clerk and the charter, raise with pending consent, join/admit/leave, permits in placement, the purse (pay), the hourly levy pass, dissolution, welcome `hamlets`, map labels and moot stone window on the page; journal `settlement` | L | Opus medium | ST-1 |
| ST-3 ★ | The moot: reeve elections, recall, deputy, proxy, dissolve vote, notice | M | Opus medium | ST-2 |
| ST-4 | Fixtures: notice board (reuse boards), signposts, crier and herald hooks; the market stall as an outdoor vendor with the stall fee (★ the stall part) | M | Opus medium | ST-2 |
| ST-5 ★ | Watch post and wardens (reuse banner hired guards), aggressor rule, creatures | M | Opus medium | ST-2 |
| ST-6 | Economy sim: hamlets formed by sim households, levies, stall fees; conservation bot with a purse; sink share check | S–M | Opus medium | ST-2–ST-4 |
| ST-7 | Wiki page (only what is in `main`), playtest with two or more clients, QA | S | Sonnet medium | ST-2–ST-6 |
| later | **Villages** (a second tier: 20 households, 80 m bounds, a common workshop with home crafting stations); a keep as the moot hall; moot stone and watch hut art on the owner's PC | L | Opus medium + art engineer | SBX-12, owner |

Rough total for ST-1 to ST-7: about two to three days of builder threads, the same size as the banner war's first four steps.

## 13. Lore (proposed, not canon)

The lore bible ([LORE_BIBLE.md](../lore/LORE_BIBLE.md) §2.3, §8.5) already says the four charter towns governed themselves by charter,
and that the crown "sells permission to build on land nobody holds". A hamlet charter is the same bargain made small: the Crown Office
writes a charter for a handful of households, who keep their own moot and pay their own wardens, and swear to nothing but their
neighbours. The charter towns look on hamlets the way they once were looked on by the crown.

This reading is **[P] only**. It should go to the lore lead as a new owner flag (the next free L number) before the website or any game
text uses it.

## 14. Open owner questions (recommended answer first)

1. **When to build.** **After launch, once the live realm has about 50 standing houses** (houses must fill up first, as the audit
   said). Before that a hamlet has too few neighbours to found.
2. **Founding minimum.** **3 houses of 3 accounts within 60 m, owners past Greenhand.** (Alternatives: 2 households, too easy for one
   player with two accounts; 5, too hard at launch population.)
3. **The house permit inside 40 m.** **Yes**, and nothing else claimed. (Alternative: no claim at all, old-school; a rival's cottage
   could then spoil a square for three months.)
4. **Wardens.** **Killable hired NPCs that answer greys, reds, aggressors and creatures; not guarded ground.** (Alternative: full town
   guard protection, which would make every hamlet a safe zone and break full loot in the wilds.)
5. **The banner war.** **No standard; hamlets cannot be held.** (Later, if the war wants more targets, a village could swear to a
   side; that would be a new design.)
6. **The purse.** **Deposits only, no withdrawals; lost on dissolution.** (Alternatives: a reeve's withdrawal, which invites scams;
   a ruin pile, which is a withdrawal by another name.)
7. **Numbers.** Charter **20,000**, moot stone **1,500 a week**, fixtures as §6, warden **1,000 a week**. The sim (ST-6) checks them.
8. **Offline.** **Online only**; the offline game has no neighbours.
9. **Services that stay in towns.** **No bank, healer, shrine, stable or teacher in a hamlet, ever.**
10. **Names on the map.** **Yes**, through the clean filter and reserved names, GM rename audited; the name shows only while the
    hamlet stands.

## Sources

- Repo: `shared/housing.js` (`H.HOUSE_GAP`, `H.TOWN_GAP`, `H.VENDOR`, `canPlace`), [HOUSING.md](HOUSING.md),
  [VENDORS.md](VENDORS.md), [BANNER_WAR.md](BANNER_WAR.md) §6–8, [GOLD_SINKS.md](GOLD_SINKS.md),
  [CONTRACTS.md](CONTRACTS.md), [HERALD_ADVERTS.md](HERALD_ADVERTS.md), [../server/GUILDS.md](../server/GUILDS.md),
  [../server/HOUSING.md](../server/HOUSING.md), [../lore/LORE_BIBLE.md](../lore/LORE_BIBLE.md), [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md).
- Era: the classic game had no player towns; player-built neighbourhoods grew up informally around houses, which is what §3 starts
  from. No classic text, names or art are used.
