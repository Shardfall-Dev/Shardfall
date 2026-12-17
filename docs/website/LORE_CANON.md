# Anniabreen lore: canon register and proposed direction (Stage 1)

Written 2026-12-14 against `main` v0.308 + train #530. This file separates three things:

- **Established canon**: what the game already says to players (names, places, lines, rules), with the source.
- **Proposed lore**: new history and colour for the website. Nothing here is canon until the owner accepts it (§5).
- **Unresolved on purpose**: mysteries the website hints at and never answers.

Stage 3 (S3-1, Opus medium) turns the accepted parts into `docs/lore/LORE_BIBLE.md` and writes the website texts from it.
New lore must not contradict quests, NPC lines, geography or mechanics. Story stays optional: no page tells a player they must
follow it.

---

## 1. Established canon (from the game and its design docs)

### 1.1 The realm and its crown

| Fact | Source |
| --- | --- |
| The realm is **Anniabreen**; the game is **Anniabreen Online**. | STANDING_DECISIONS (2026-12-14), `src/anniabreen.js` |
| **Abeerdoom** is the royal capital and every new character's start; West Bank and East Bank either side of the **River Abbe**; the guilds, the **Royal Docks**, the castle, **Crown Green** before the drawbridge, the **Exchange** and **Exchange Bridge**, **Guild Street**, the **King's Mine**, inns **King's Rest** and the **Gull**, the **Drawbridge** tavern, a cemetery north of the city. | `src/creation.js` `CR.TOWNS`, `src/abeerdoom.js`, `shared/roadlife.js`, `src/abeerdoom.js` audience lines |
| The king is **Lord Scottish** (exact name). He speaks in the royal "we", holds court in the **Great Hall** from nine bells to six, and says: "this city is the heart of Anniabreen"; "A crown is a promise kept every day"; "Beyond the walls, the realm is wild, and it is yours to make." | `src/abeerdoom.js` 501–519 |
| Court officers: **Chamberlain Aldric Vane**, **Herald Wyn Colbert**. | `src/abeerdoom.js` 473 |
| By his order the gates close at dusk; the guard keeps the peace in town. | `shared/roadlife.js` criers, PVP_LAW |
| Lord Scottish wears unique black-and-gold armour with a crimson cape and crown. | `src/abeerdoom.js` `AB_ROYAL` |

### 1.2 Towns and places

| Place | What the game says | Source |
| --- | --- | --- |
| **Vespar** | the river-trade town: tailor, tinker, provisioner, fish hall; river bridge; boats to Moonglen and the Quay | `CR.TOWNS`, criers |
| **Mynoc** | the mining town by **Mynoc Mine**; **Redbell Forge** (Brega the forgemistress), the Counting House, Wick & Wedge, the Quiet Ward, the Copper Kettle; shift change at two | `CR.TOWNS`, `docs/towns/mynoc-people.md`, criers |
| **Brackenwold** | rangers, the bowyer and fletcher, on the forest coast; a ferry across the strait; "good yew comes in from the woods"; wolves past the fields | `CR.TOWNS`, criers. (Renamed from an older name by owner rule 12-11.) |
| **Moonglen** | the college town of mages: reagents, the tower library, the observatory; the causeway and its tide; reagents from the marsh | `CR.TOWNS`, criers |
| **Saltmarsh Quay** | a small harbour on the starter isle; Wren the sellsword; the **Shore Beacon**; the **Ashfen** wetlands and the Ashfen outlaw camp; the old bell ruin | `CR.TOWNS`, `src/game.js` `ZONES` |
| **Southwatch** | an outpost on the southern road with a shrine; the watch wants riders; "Beasts on the heath! Travel in company!" | `src/frontier.js`, criers |
| Regions | Westwood, Northern Ridge, Mynoc Vale, Moonglen downs, the Southern Reach, **Mirefen**, **Greyspine**, the **Ashen Barrows**, **the Long Causeway** | `src/anniabreen.js`, `src/frontier.js` |
| Camps | Cutpurse Hollow (bandits), Greywolf Den, Silkwood (spiders), Trollgate, Harpy Roost, **Kragmaw Camp** (orcs), Scalemire (lizardfolk), Ashen Barrows (graves) | `src/frontier.js` `FRONT_SITES` |
| Every city keeps an undead cemetery. | STANDING_DECISIONS |
| Ships expected in port: the *Gilded Heron* (Abeerdoom–Vespar), the *Saltwind* (Abeerdoom–the Quay), the *Moon Barge* (Vespar–Moonglen). | `shared/roadlife.js` `RL.SHIPS` |

### 1.3 Dungeons (each its own theme; easier above, harder below, boss at the bottom)

| Dungeon | Tier | Where | Theme (design) | Boss |
| --- | --- | --- | --- | --- |
| **Sunken Bell** | 1 | ruin on the harbour shore south-west of Abeerdoom's West Gate | a drowned salvage ruin, brine and rust; upper vault, drowned nave, bell chamber | the **Bellkeeper** |
| **Liar's Keep** | 2 | Moonglen's north tip | deceit: a ruined tower of illusions, mirrors and masks | the **False King** |
| **Hollowdeep** | 3 | the north ridge | an abandoned mining deep under the mountain | the **Hollow Mother** |
| **Gilt Maw** | 4 | the north-east cliffs by Vespar | greed: a collapsed treasury swallowed by a serpent nest; "take too much" and the Maw curses you | the **Gilded Wyrm** |
| **Sorrowstone** | 5 | the old sealed crypt in Mirefen | shame and grief: a crypt city, mournful rather than gory | the **Lich of Sorrowstone** |
| **Wyrmhold** | 6 | the old sealed cave in Greyspine, the far east | the **Crimson Tithe**, a cult of ordinary humans that bargains with daemons, holds the old gargoyle fortress | the **Archdaemon** |

Sources: `docs/design/DUNGEONS.md`, `src/{hollowdeep,liarskeep,giltmaw,sorrowstone,wyrmhold}.js`. Sunken Bell ghost lines
(`src/game.js` `GHOST_LINES`): "I was a fisher here, before the bell rang for me." "The Bellkeeper does not sleep." "Do not
trust the drowned captain's maps." Never print the internal `theme` shorthand of `FRONT_SITES` on a public page.

### 1.4 Sides, law and customs

| Fact | Source |
| --- | --- |
| **The Crown's Oath**: patron Lord Scottish, royal blue and gold, stronghold **Oathwatch** (a royal hill fort in the wilds), flavour "law, the King's peace, the old roads"; a murderer may join only with a whole guild. | `shared/banner.js`, BANNER_WAR §2 |
| **The Scarlet Pact**: patron **Vharra the Red**, "a sorceress who swore the old free towns to a blood pact" (marked *working name* in the design), scarlet and black, stronghold **Scarlet Spire** (a ruined tower fort), flavour "ambition, blood oaths, the dark arts"; takes murderers. Being in the Pact does not make anyone red. | same |
| Banner standards stand in Mynoc, Vespar, Brackenwold and Moonglen (never Abeerdoom). Ranks: Oath and Pact title ladders (e.g. Pact: Bloodsworn … Vharra's Chosen). | memory `banner-war-uor-8`, `shared/banner.js` |
| Notoriety: blue innocent, grey criminal, red murderer; guards in towns; full loot; Greenhand for a new player's first 5 hours. | PVP_LAW.md, GREENHAND.md |
| **Hearthwake**: Anniabreen's midwinter feast; on the longest night every hearth burns till dawn so the restless dead find no cold house, and a carved star hangs in the window for the travellers who did not come home. Greeting: "warm hearth till dawn". | `docs/design/HEARTHWAKE.md` |
| Bards' songs (titles only): *The Ballad of the Crown and Stag*, *Lord Scottish and the Long Winter*, *The Miller of the Exchange Bridge*, *Two Ravens on the Castle Wall*, *The Ore Carter's Lament*, *Twelve Picks and a Lantern*, *The Crescent Over the Water*, *The Scholar Who Married the Sea*, *The Watch on the Southern Road*, *The Oak and the Arrow*, *The Ferryman's Daughter*, and more. | `shared/roadlife.js` `RL.BARDS` |
| Guilds are founded at a banker for a charter fee; parties of up to ten. | `docs/server/GUILDS.md`, wiki Getting started |

### 1.5 What does not exist yet

No written founding history, no calendar or era names, no religion beyond shrines, healers and the Hearthwake custom, no
gods, no named past kings, no explanation of why the dungeons were built, no account of the Pact's founding beyond one
design line, no heraldic arms drawn. That is the space the website may fill, carefully.

---

## 2. Contradictions and loose ends found

| # | Issue | Where | Proposed fix |
| --- | --- | --- | --- |
| C1 | Lord Scottish is "**King of Abeerdoom**" in the journal line, "**King of Anniabreen**" in the banner war design, and says Abeerdoom is "the heart of Anniabreen". | `src/abeerdoom.js` 519, BANNER_WAR §2 | Owner call F1. If King of Anniabreen, a one-line text fix in the game in a gameplay PR (not a website PR). |
| C2 | The Pact is written as "the red side" with "the dark arts", while the brief asks that neither side be simply evil. | BANNER_WAR §2 | Keep the mechanics; write the Pact as a political cause with a hard edge (§3.3). Owner call F2. |
| C3 | "Vharra the Red" is a working name. | BANNER_WAR §2 | Owner call F3: keep it or rename before the website makes it public. |
| C4 | The starter isle (Saltmarsh Quay) was the old start; the owner's future note makes the old starter island a lawless pirate haven "long after". | memory | Website presents the Quay as it is today and says nothing of the future plan. |
| C5 | Several town names sit close to the classic game's (Mynoc, Vespar, Moonglen, "Moongate"). The owner decided on 12-14 they stay. | STANDING_DECISIONS | Use them as they are. Never write the classic spellings. |
| C6 | The trailer line "Murderers walk free" undersells the law. | `/mnt/project-files/trailer/SHOT_LIST.md` | The website says what is true: guards, counts, penalties, reporting. |

---

## 3. Proposed lore direction (for owner review)

The brief's direction fits what the game already says: guarded towns, a crown whose reach ends at the walls, dangerous
roads, older structures below. The proposal below keeps that, grounds it in the places the game has, and keeps the player an
ordinary newcomer.

### 3.1 The shape of the history (eras, no dates fixed yet)

1. **The Old Workings** (unrecorded). Someone cut deep halls under the hills and the sea: the vaults below the Sunken Bell,
   the galleries of Hollowdeep, the treasury that became the Gilt Maw, the crypt city of Sorrowstone, the fortress in
   Greyspine. Nobody agrees who. Scholars at Moonglen argue; miners in Mynoc do not care. *(Unresolved on purpose.)*
2. **The Free Towns** (the oldest written records). Harbour and river settlements (Vespar's river trade, the Brackenwold
   coast, the Moonglen college) governed themselves by charters, tolls and private feuds. The roads belonged to whoever held
   them that week.
3. **The Crowning of Abeerdoom.** A river town on the Abbe grew rich on the crossing and the mine under its hill, walled
   itself, and its lords began to keep the roads in exchange for tolls and oaths. The "King's peace" starts as a road tax.
4. **The Long Winter** (from the bard's song *Lord Scottish and the Long Winter*). A hard winter in living memory: Lord
   Scottish opened the royal stores and kept the towns fed; the Hearthwake custom of burning every hearth till dawn becomes a
   realm-wide feast after it. This earns him loyalty, and debts.
5. **The Pact.** Some of the old free towns' families, and many who had nothing to lose, swore a blood oath to
   **Vharra the Red** rather than to a crown that taxed them. The Pact is the old freedom with teeth: no crown, no tithe,
   strength decides. It takes murderers because it takes anyone the crown refuses.
6. **Now.** The crown holds Abeerdoom and keeps guards in the towns. Beyond the walls, its writ thins with every mile. The
   standards in Mynoc, Vespar, Brackenwold and Moonglen are where the two oaths meet. The player arrives as one more stranger
   at the gate.

### 3.2 Themes to lean on (and clichés to avoid)

Use: trade and tolls, ore and the people who carry it, debts between towns and crown, guilds as small governments, old
grudges between the river and the coast, superstition (bells, the restless dead, the drowned captain's maps), craftsmanship,
the cost of the banner war for ordinary people, the law as something that exists only where someone enforces it.

Avoid: an ancient evil awakening, a chosen one, prophecies, the player as saviour, world-ending threats in every ruin. The
Crimson Tithe is a cult of people making bad bargains, not the herald of the end.

### 3.3 The two banners as politics

- **The Crown's Oath**: order as a service you pay for. Safe roads, honest scales, the King's justice, taxes and tithes, and
  a crown that remembers who served it. Its weakness: its peace is bought, and not everyone can afford it.
- **The Scarlet Pact**: freedom as something you take. No crown, no tithe, a blood oath between equals, and room for those
  the crown has branded. Its weakness: freedom for the strong is not freedom for everyone.
Neither is the good side. Both offer the player something real.

### 3.4 Unresolved on purpose (hints only)

Who built the Old Workings. Why the Sunken Bell rings. What the False King was before the Keep. Whether the Hollow Mother is
one thing or many. What the Crimson Tithe has been promised. Where Vharra came from. Whether Lord Scottish's line is as old
as the heralds say.

### 3.5 In-world writers for the website texts

A Moonglen scholar (history, mysteries), a sergeant of the Abeerdoom watch (law), Brega or a Redbell Forge journeyman (crafting),
a Vespar factor (trade), a Brackenwold ranger (wilds), a herald of each banner (banner war), Herald Wyn Colbert (dispatch
openings), an anonymous outlaw (the road). Existing NPCs are quoted only with lines that fit what they say in the game.

---

## 4. Lore pages planned (Stage 3, S3-4)

Founding history; timeline of eras; Abeerdoom and Lord Scottish's reign; origins and beliefs of the two banners; one page
per town (Abeerdoom, Vespar, Mynoc, Brackenwold, Moonglen, Saltmarsh Quay, Southwatch); one legend per dungeon (spoiler-light:
no maps of secret routes, no puzzle solutions, no boss tactics); trade, outlawry and life beyond the walls; six to eight local
legends; ten short in-world texts; a spoiler-free introduction for new adventurers.

---

## 5. Owner flags (decide before Stage 3 publishes)

| Flag | Question | Recommendation |
| --- | --- | --- |
| F1 | Is Lord Scottish **King of Anniabreen** (realm) or **King of Abeerdoom** (city)? | King of Anniabreen, ruling from Abeerdoom; fix the journal line later in a game PR. |
| F2 | May the Pact be written as a political cause (freedom, no crown) rather than "the dark side"? Mechanics unchanged. | Yes. |
| F3 | Keep the name **Vharra the Red**? | Keep: it is in the game already (`shared/banner.js`, the banner stone panel). |
| F4 | Accept the era outline in §3.1 as canon (the Old Workings stay a mystery)? | Yes, without fixed year numbers. |
| F5 | The Long Winter as the event that made Lord Scottish loved, tied to Hearthwake? | Yes: it comes from an existing song title and the existing custom. |
| F6 | Religion: keep it to shrines, healers, the restless dead and the Hearthwake custom, with no gods named for now? | Yes. |

**Stage 3 (2026-12-14):** the lore bible is [`docs/lore/LORE_BIBLE.md`](../lore/LORE_BIBLE.md). It takes F1 (King of
Anniabreen) and F2 (the Pact as a political cause) as the website lead decided on 12-14, takes F3–F6 as recommended pending the
owner, and lists its own new decisions as flags L1–L12 (LORE_BIBLE §12). The bible wins over §3 of this file where they differ.
