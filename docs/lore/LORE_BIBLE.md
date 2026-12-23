# The Anniabreen lore bible

Written 2026-12-14 against `main` v0.308+ (website task S3-1). It grows out of the canon register
[`docs/website/LORE_CANON.md`](../website/LORE_CANON.md) and is the one source the website's World pages, dispatches and in-world
texts are written from (S3-2, S3-4, S3-5). The game is **Anniabreen Online**; the realm is **Anniabreen**.

## How to read this file

Every statement carries one of three marks:

| Mark | Meaning | Who may change it |
| --- | --- | --- |
| **[C]** | **Established canon.** The game already says it to players (a name, a place, an NPC line, a rule), or a standing decision fixes it. The source follows in brackets. | Only a game change or an owner decision. |
| **[P]** | **Proposed.** New lore written for the website. It fits everything in the game today. It becomes canon when the owner accepts it; until then the website may use it only where §12 does not flag it. | The owner; the lore lead. |
| **[U]** | **Unresolved on purpose.** A mystery the website may hint at and must never answer. | Nobody answers it without the owner. |

A **⚑ Ln** after a statement means it is a consequential new decision, listed for the owner in [§12](#12-owner-flags).

Five rules bind everything below:

1. **Story is optional.** No page tells a player that they must follow the story, join a side or care about the past. The lore
   explains the world they walk through; the sandbox does not depend on it.
2. **Lore never contradicts the game.** Quests, NPC lines, the map, the law and every mechanic win over this file. If the game
   changes, this file changes in the same PR (see [§11](#11-reconciliation-with-the-game)).
3. **Our names only.** Never a classic-UO name, spelling or phrase: no other realm, king, faction, dungeon or city name from that
   game, and never the internal `theme` shorthand in `FRONT_SITES` (`src/frontier.js`). Mynoc, Vespar, Moonglen and the moongates
   keep their names by owner decision (2026-12-14). Brackenwold's old name is never printed.
4. **The player is nobody special.** No chosen one, no prophecy, no ancient evil waking, no world to save. The player arrives as
   one more stranger at a gate.
5. **Nothing lore-only becomes a rule.** A legend may say the Gilt Maw punishes greed; only the game decides what it does.

Status of the Stage 1 owner flags (LORE_CANON §5) as this file takes them:

| Flag | Taken as | By |
| --- | --- | --- |
| F1 Lord Scottish's title | **King of Anniabreen**, ruling from Abeerdoom | Website lead's call, 2026-12-14 (recommended answer). The one journal line that says "King of Abeerdoom" is a game-text follow-up (⚑ L11). |
| F2 The Pact's character | **A political cause**, not "the evil side"; mechanics unchanged | Website lead's call, 2026-12-14 (recommended answer). |
| F3 Vharra's name | Kept: **Vharra the Red** (it is on the banner stone in the game) | Recommended; confirm (⚑ L3). |
| F4 Era outline | Taken, **no year numbers** | Recommended; confirm (⚑ L1). |
| F5 The Long Winter | Taken, tied to Hearthwake | Recommended; confirm (⚑ L2). |
| F6 Religion | Shrines, healers, lanterns, the restless dead, Hearthwake; **no gods named** | Recommended; confirm (⚑ L9). |

---

## Contents

1. [A word for new adventurers](#1-a-word-for-new-adventurers) (spoiler-free introduction)
2. [The founding of Anniabreen](#2-the-founding-of-anniabreen)
3. [The ages of Anniabreen](#3-the-ages-of-anniabreen) (timeline)
4. [Abeerdoom and the reign of Lord Scottish](#4-abeerdoom-and-the-reign-of-lord-scottish)
5. [The two banners](#5-the-two-banners)
6. [The towns](#6-the-towns)
7. [The dungeons and their legends](#7-the-dungeons-and-their-legends)
8. [Beyond the walls: trade, the road and the outlaw's life](#8-beyond-the-walls-trade-the-road-and-the-outlaws-life)
9. [Faith, the dead and custom](#9-faith-the-dead-and-custom)
10. [Local legends and mysteries](#10-local-legends-and-mysteries)
11. [Reconciliation with the game](#11-reconciliation-with-the-game)
12. [Owner flags](#12-owner-flags)
13. [In-world texts](#13-in-world-texts)
14. [Writers' guide](#14-writers-guide)
15. [Name register](#15-name-register)

---

## 1. A word for new adventurers

*Spoiler-free. The website's "New to Anniabreen" page is written from this; it names no secret, route or boss tactic.*

You come to Anniabreen the way most people do: with little in your pack and nobody waiting for you. **[P]**

Most newcomers walk in through the gates of **Abeerdoom**, the royal capital, a walled city on both banks of the **River Abbe**
**[C]** (`CR.TOWNS`). Its guards keep the peace inside the walls and its banks keep your gold. Its king, **Lord Scottish**, holds
court in the Great Hall from nine bells until six, and any traveller may ask for an audience **[C]** (`src/abeerdoom.js`). He will
tell you, as he tells everyone, that the realm beyond the walls is wild, "and it is yours to make" **[C]**. He means it, and he
means it as a warning.

Inside the walls you are safe in a way you will not be again. The city is a good place to learn: the watch sergeant will teach you
the law, the healers how to bind a wound, the banker why gold in the bank is worth more than gold in your pocket **[C]** (the
Abeerdoom starter lessons, `GQD` in `src/game.js`). Outside the walls, the farther you walk from a town, the stranger and hungrier
the land becomes **[C]** (`src/wilds.js`: danger grows with distance from the nearest town shrine).

Some things are worth knowing before the gate closes behind you:

- **Nobody will tell you who to be.** There is no class to choose. You become a smith by smithing, a mage by casting, a thief by
  stealing, and you can stop being any of them. **[C]**
- **What you carry, you can lose.** Die in the wilds and your belongings stay with your body for whoever finds it, friend or not.
  The bank is the only safe place for what you cannot bear to lose. **[C]** (full loot, STANDING_DECISIONS)
- **For your first hours, the land is kind.** People call newcomers *Greenhands*: the beasts hold back unless struck, other
  travellers may not harm you, and death does not take your belongings. It does not last, and you may give it up early.
  **[C]** (Greenhand, `docs/design/GREENHAND.md`) Why the land is kind to the new is not known (**[U]**, §10).
- **A name is earned.** Strike an innocent and the watch will know you as a criminal for a time. Kill one, and the dead may name
  you to the watch; enough such names and you are counted a murderer, and every guard in every town will treat you so. **[C]**
  (PVP_LAW) That is a choice some people make. It is not a choice anyone makes twice by accident.
- **The towns are not all the same.** Mynoc digs, Vespar trades, Brackenwold hunts, Moonglen studies. Each has its own healers,
  bankers and ways, and each has a banner stone in its square that two sworn sides would like to own. **[C]**
- **The old places are older than anyone remembers.** Below the hills and the shore lie halls nobody living built. You may go
  down. Many do. Not all come up. **[P]**

Bring bandages. Bind at a shrine before you travel far. Tell someone where you are going. **[C]** (crier and NPC advice)

---

## 2. The founding of Anniabreen

### 2.1 What the chronicles say

The royal library in Abeerdoom "keeps the chronicles of Anniabreen, from the founding of the crown" **[C]** (`src/abeerdoom.js`,
the scholar's line). The crown, then, was founded; it did not always exist. Everything below is how the chronicles, the college
at Moonglen and common memory tell it. They do not always agree, and the disagreements are part of the canon. **[P]**

### 2.2 Before the crown: the land that was already full

The first people to write anything down in Anniabreen did not find an empty land. They found:

- **The Old Workings**: cut halls under the hills and below the shore, too deep and too regular to be caves, already old and
  already half-flooded **[P]**. The vaults under the Sunken Bell, the galleries of Hollowdeep, the strongroom that became the Gilt
  Maw, the crypt city of Sorrowstone and the fortress in Greyspine all reach down into them somewhere **[P]** (each dungeon has
  mining veins and stone halls deeper than any town's cellars, `docs/design/DUNGEONS.md`). Who cut them is not known **[U]**.
- **The gates**: shimmering rings of light standing in open country, which take a person who steps into one to another **[C]**
  (the public moongates, `src/anniabreen.js`; the VY1 lesson says one "shimmer[s] outside every great town"). The oldest towns
  grew up beside them, not the other way round **[P]**. Whether they were made, and by whom, is not known **[U]**; Moonglen's
  astronomers say they were *found* **[P]**.
- **The stone guardians**: the gargoyles of Greyspine, which still stand watch at the mouth of Wyrmhold as if under orders nobody
  has countermanded **[C]** (two gargoyles guard the mouth, `src/frontier.js`; DUNGEONS calls Wyrmhold "the old gargoyle
  fortress"). What they guard it for is not known **[U]**.

Anniabreen's history is therefore the history of people who moved into someone else's house and never found the deeds. **[P]**

### 2.3 The charter towns

The oldest written records are town charters: agreements, cut into wood and later written on vellum, by which a settlement
governed itself, kept its tolls and settled its own feuds. **[P]** Four of them matter to this day **[P]**, because they are the
four towns whose squares now hold the banner standards **[C]** (`shared/banner.js`; standards in Mynoc, Vespar, Brackenwold and
Moonglen, never Abeerdoom):

| Charter town | What its charter was for **[P]** | What the game shows today **[C]** |
| --- | --- | --- |
| **Mynoc** | the right of free miners to dig the vale and sell ore to anyone | a mining town with its own **Charter Hall** and **Petition House** (`docs/towns/mynoc-people.md`) |
| **Vespar** | the river crossing and the right to toll every boat and cart that used it | the river-trade town, river bridge, docks, fish hall |
| **Brackenwold** | the strait ferry and the forest rights of the coast | rangers, the bowyer and fletcher, a ferry across the strait |
| **Moonglen** | a college of learning, answerable to its own masters and nobody else | the college town of mages, its library and observatory |

The charter towns were never a kingdom. They traded, intermarried, hired each other's sellswords and fought over roads. A road
belonged to whoever held it that week. This is what the bards still call **the Free Age**, and what the crown's heralds call
**the Toll Years**. **[P]**

### 2.4 The crowning

The crown began on the River Abbe, at a town that had two things the charter towns needed: a crossing and a mine. **[P]**

Abeerdoom grew up where the Abbe could be bridged and where a hill held good iron, the seam now called **the King's Mine** **[C]**
(name). Its lords were not the oldest family in Anniabreen, nor the noblest. They were the ones who first understood that the
roads were worth more than the towns. **[P]**

They hired wardens, put them on the roads and offered every charter town the same bargain: *pay us a toll and swear to our
peace, and we keep your carts alive between here and there*. **[P]** That bargain is the **King's peace**, and it is older than the
title of king. The first lord of Abeerdoom to be crowned was crowned by the towns that had already paid him for a generation.
**[P]** ⚑ L1

Two buildings in Abeerdoom remember it **[C]** (building names, `src/abeerdoom.js`): the **Hall of the Free Guilds**, where the
charter towns' guilds first sat with the crown's officers, and the **Royal Mint**, which began striking a single coin that every
town would take. The **West Bank and East Bank** that "keep one ledger for the whole realm" **[C]** (the herald's line) are the
youngest part of the same bargain: one king, one coin, one ledger. **[P]**

Kings came before Lord Scottish; the **Royal Mausoleum** in Abeerdoom's cemetery holds them **[C]** (building name). The
chronicles name them **[P]**; the website does not, until the owner names one **[U]**.

---

## 3. The ages of Anniabreen

No year numbers are canon. The heralds count years by reigns ("in the Nth year of Lord Scottish"); the website never prints the
N. **[P]** ⚑ L1

| Age | What happened | Mark |
| --- | --- | --- |
| **The Unrecorded** | Someone cuts the Old Workings, raises the gates and sets the stone guardians in Greyspine. Then they are gone. | **[U]** who; **[P]** that it happened before any writing |
| **The Free Age** (heralds: *the Toll Years*) | Settlements grow up beside the gates and the water. The charter towns of Mynoc, Vespar, Brackenwold and Moonglen govern themselves. Roads are held by whoever holds them. The college at Moonglen is founded. | **[P]** |
| **The Crowning** | The lords of Abeerdoom sell the King's peace on the roads, are crowned by the towns that paid it, and build the Hall of the Free Guilds, the Mint and the banks. The tower at Moonglen's north tip, held by a man who called himself king first, is sealed (§7.2). | **[P]** ⚑ L1, L5 |
| **The Long Peace** | Kings follow kings. The charter towns keep their charters but swear to the crown. Roads are wardened, the King's Mine is worked, Abeerdoom becomes the heart of the realm. The deep places are left alone, mostly. | **[P]** |
| **The Long Winter** | In Lord Scottish's reign, within living memory, a winter that would not end. The king opens the royal stores and feeds the towns; Hearthwake becomes the whole realm's feast. | **[P]** from the song title and the custom; ⚑ L2 |
| **The Winter Levy** | The stores are paid back by a levy on the towns. Towns that had nothing left to pay pay in land, rights and charters. | **[P]** ⚑ L2 |
| **The Swearing** | Vharra the Red swears the old free towns' families, and many with nothing to lose, to the Scarlet Pact. The crown answers with the Crown's Oath. Oathwatch is raised; the Scarlet Spire is taken. | **[P]** history; **[C]** the two sides, strongholds and patron (`shared/banner.js`) ⚑ L3 |
| **Now** | The crown holds Abeerdoom and keeps the watch in the towns. Its writ thins with every mile past the gates. Standards change hands in four squares. The Crimson Tithe bleeds at its altar in Greyspine. Strangers arrive at the gate every day. | **[C]** the present state of the game |

---

## 4. Abeerdoom and the reign of Lord Scottish

### 4.1 The city

**[C]** (`CR.TOWNS`, `src/abeerdoom.js` AB_PLAN): Abeerdoom is the royal capital of Anniabreen and the start of most new lives in
it. The **River Abbe** divides it into the **West Bank** and the **East Bank**, joined by the **North Bridge**, **Crown Bridge**,
**Exchange Bridge**, **Dock Bridge** and **West Bridge**. **Lord Scottish's castle** stands behind a moat and the **royal
drawbridge**, with **Crown Green** before it. Its districts: **Exchange Square**, **Guild Street**, the **Lute Quarter**, **East
Abeerdoom**, the **Royal Docks**, the **West Gate**, **the King's Mine** with its forge yard, **Greymantle Hold** behind its own
drawbridge in the north, and the **cemetery** past the north road.

Places a traveller will know by name **[C]**: the **Great Hall**, the **Council Chamber and Royal Library**, the **Royal
Barracks**, the **Crown Office**, the **Customs House**, the **Royal Mint**, the **Kingsforge**, **Hammer & Mail**, the **Steelward
Armoury**, the **Hall of Lanterns**, the **House of the White Hand**, **Mercy House**, the **Azure Spire**, the **Abeerdoom
Conservatory** and the **Lyre Garden**, the **Hall of the Free Guilds**, the inns **The King's Rest**, **The Lute & Laurel**, **The
Gull & Anchor**, **The Lantern Gate** and the **Drawbridge** tavern, the **Netmenders' Fish Hall**, **Kingsway Shipwrights** and
the **King's Mews**.

**Character** **[P]**: Abeerdoom is a city of clerks and soldiers who are proud of both. It is the only place in Anniabreen where a
merchant expects to be robbed by a customs officer rather than a bandit, and is grateful for it. The West Bank is older, quieter
and closer to the castle; the East Bank is louder, newer and richer. Each thinks the other is living on its money.

**What the city is built from** **[C]**: Mynoc iron at the forges on Guild Street (Lord Scottish's line), Kingswood oak at the
shipwrights, "pitch from Vespar" (the shipwright's line). Abeerdoom makes little of its own except law, coin and ships. **[P]**

**Its watch** **[C]** (PVP_LAW; `AB_GUARD_POSTS`): royal guards at the castle and drawbridge, the Abeerdoom watch everywhere else.
They keep the peace in the king's city, fight criminals and murderers on sight and close the gates at dusk "by order of Lord
Scottish" (the crier). **[C]** The cemetery past the north road is *not* guarded, and the herald says so plainly.

**Greymantle Hold** **[C]** is a fortified estate in the north of the city with its own moat and drawbridge. **[P]** It is the
seat of the **Greymantles**, the oldest family in Abeerdoom, who were lords of the crossing before the crown and are said to have
kept the right to shut their gate on the king himself. **[U]** Whether any Greymantle still lives there.

### 4.2 The king

**[C]** (`src/abeerdoom.js`): **Lord Scottish** (always this exact name) is King of Anniabreen **[C]** (banner war; F1), ruling from
Abeerdoom. He speaks in the royal "we". He holds court in the Great Hall from nine bells until six, and receives any traveller who
asks, even a ghost ("Even the departed find the throne's mercy"). His court officers are **Chamberlain Aldric Vane** and **Herald
Wyn Colbert**. His sayings, as the game gives them:

- "this city is the heart of Anniabreen"
- "Beyond the walls, the realm is wild, and it is yours to make."
- "A crown is a promise kept every day. We keep ours. Keep yours."
- "Every great name in Anniabreen began as a stranger at our gate."

He is patron of the **Crown's Oath** **[C]**.

**His reign** **[P]**:

- He came to the throne young, in a quiet year, and was thought dull. The heralds still call his first years "the plain years",
  and mean it as praise. ⚑ L4
- **The Long Winter** made him. When the snow did not lift and the river froze to the Royal Docks, he opened the royal stores and
  sent grain and fuel by sledge to every town that asked, and to some that did not. The bards sing it as *Lord Scottish and the
  Long Winter* **[C]** (song title, `RL.BARDS`); the content of the song is **[P]**. ⚑ L2
- **The Winter Levy** unmade some of that love. The stores had been bought on credit from the Exchange, and the crown paid the
  Exchange back by a levy on the towns. Mynoc paid in ore, Vespar in tolls, Brackenwold in timber, and the families who could not
  pay surrendered rights their charters had given them. The king did not call it a punishment. Many in the four towns did. ⚑ L2
- **The Swearing**. When the Scarlet Pact rose, Lord Scottish did not send the watch after it. He called on those who would swear
  to keep the King's peace on the roads themselves, and named their company the **Crown's Oath**. He has never set the watch on a
  Pact member for being sworn, only for being a criminal **[C]** (guards answer only greys and reds, BANNER_WAR §4).
- **Now** he is neither old nor young in the songs **[U]** (no age is canon). He keeps court, keeps his word and keeps a long
  memory of who served the crown and who did not. "The crown remembers those who return" **[C]**.

**What the realm says of him** **[P]**: in Abeerdoom, that he is the best king in living memory. In the charter towns, that he is
a good man with a long ledger. In the Pact, that a fair master is still a master.

He wears his own armour, black and gilded with a crimson cape and crown **[C]** (`AB_ROYAL`); nobody else can own it.

### 4.3 The crown's arms

**[P]** ⚑ L4: The arms of the crown are **a gold stag beneath a gold crown, on royal blue**. Royal blue and gold are already the
Crown's Oath colours **[C]** (`shared/banner.js`). The stag comes from *The Ballad of the Crown and Stag* **[C]** (song title)
and the **Silver Stag** on Exchange Row **[C]** (building name). The ballad, in the proposed telling, is the story of the first
crowned lord of Abeerdoom, who spared a white stag in the Kingswood and took it as his sign: a king who could have taken and
chose not to. The Pact sings the same ballad with a different last verse.

---

## 5. The two banners

**[C]** (`shared/banner.js`, `docs/design/BANNER_WAR.md`, `src/banner.js`): two sworn sides fight the banner war, online only.

| | **The Crown's Oath** | **The Scarlet Pact** |
| --- | --- | --- |
| Patron | Lord Scottish, King of Anniabreen | Vharra the Red |
| Colours | royal blue and gold | scarlet and black |
| Stronghold | **Oathwatch**, a royal hill fort in the wilds | **Scarlet Spire**, a ruined tower fort in the wilds |
| Who may swear | anyone who is not a murderer (a red only with a whole guild) | anyone, murderers included |
| Ranks (1 to 10) | Oathsworn, Shieldbearer, Man-at-Arms, Sergeant, Banneret, Knight of the Oath, Knight-Captain, Marshal, Lord Marshal, Champion of the Crown | Bloodsworn, Cutthroat, Reaver, Blade of the Pact, Scarlet Hand, Bloodcaller, Pactmaster, Crimson Lord, Scarlet Hierarch, Vharra's Chosen |
| Banner stone text | "Sworn to Lord Scottish and the King's peace." | "Sworn to Vharra the Red. The Pact takes murderers." |

The standards of four towns (Mynoc, Vespar, Brackenwold, Moonglen) may be stolen and turned; a side that holds a town names its
sheriff and steward and may set a tax on its shopkeepers **[C]**. Abeerdoom has no standard **[C]**. Being sworn to the Pact does
not make anyone a murderer; only the law does **[C]**.

Neither side is the good side. **[C]** (owner direction in the brief; F2.) Both offer the player something real, and both cost
something.

### 5.1 The Crown's Oath: order as a promise

**[P]** What the Oath believes:

> A road is only free if you can walk it. The King's peace is not a cage, it is the reason a cart from Mynoc reaches Vespar with
> its ore still in it. We swear to keep it where the watch cannot: on the roads, at the fords, in the towns the Pact would take.

- **Its origin**: the Oath is younger than the crown but older than its name. Its first members were the road-wardens of the Free
  Age, the men and women Abeerdoom's lords hired to keep the tolls honest **[P]**. Lord Scottish gave them a banner when the Pact
  rose. ⚑ L3
- **Its appeal**: safety, a name that guards nod to, a share of the crown's gratitude, and the belief that law is better than the
  alternative. Its ranks are soldiers' ranks **[C]** and its people tend to be the kind who like knowing who is in charge. **[P]**
- **Its hard edge**: its peace has a price, and the price is paid in tolls, levies and obedience. The Oath turns away a murderer
  who comes alone **[C]** and takes him in with his guild **[C]**: the Pact calls this "the crown's mercy for those who can afford
  friends". **[P]**
- **Oathwatch** **[C]** is a royal hill fort in the wild land between Brackenwold and Mynoc (`src/banner.js`). **[P]** It was raised
  in a single summer on the site of an old road-wardens' tower, and its stone came from the same quarries as Abeerdoom's castle;
  a Mynoc mason will tell you it was paid for with Mynoc's own Winter Levy.

### 5.2 The Scarlet Pact: freedom as an oath

**[P]** What the Pact believes:

> No crown, no levy, no ledger with our names in it. A blood oath between equals, and the strength to keep it. The charter towns
> were free before Abeerdoom sold them their own roads. They will be free again.

- **Its origin**: the Pact began in the four charter towns after the Winter Levy, among families who had paid their rights away
  and people who had never had any **[P]** ⚑ L2. **Vharra the Red** "swore the old free towns to a blood pact" **[C]** (the design's
  one line about her). To its own members the Pact is the Free Age come back with teeth. ⚑ L3
- **Vharra** **[C]** a sorceress; the name stays (F3). **[P]** She is said to have been a scholar of the college at Moonglen, or a
  Vespar factor's daughter, or a Mynoc smith's widow, depending on who is telling it; the Pact encourages all three stories. Few
  outside the Pact claim to have seen her face. **[U]** Where she came from, whether she still lives, and whether "Vharra" is one
  woman or an office passed from hand to hand.
- **Its appeal**: no crown above you, a sworn sister or brother beside you, and a place for those the crown has branded **[C]**
  (the Pact takes murderers). It takes anyone, and many come to it because nobody else would have them. **[P]**
- **Its hard edge**: freedom for the strong is not freedom for everyone. The Pact's ranks are a cutthroat's ranks **[C]** (Cutthroat,
  Reaver), and it does not pretend otherwise. **[P]** "The dark arts" in the design's flavour line **[C]** means, in the lore, that
  the Pact asks no questions about where a member's magic was learned; the college at Moonglen does. **[P]**
- **The blood oath**: a Pact member swears by cutting a palm and pressing it to the banner stone **[P]**. The Oath's heralds say this
  is the same rite the Crimson Tithe uses at its altar; the Pact says a cut palm is the oldest contract in Anniabreen, older than
  ink, and that the crown fears it because it cannot be taxed. **[U]** Whether there is any link between the Pact and the Tithe.
  (The game has none: the Tithe is hostile to everyone, `docs/design/DUNGEONS.md`.) ⚑ L3
- **Scarlet Spire** **[C]** a ruined tower fort south-west of Vespar by the southern shore (`src/banner.js`). **[P]** It was a toll
  tower of the Free Age, burned when the crown took the southern roads; the Pact took the ruin back and never rebuilt the roof,
  "so the sky can see what we swore".

### 5.3 What the war costs

**[P]** The banner war is fought by volunteers, and the bill is paid by the four towns. A town that changes hands changes tax
**[C]** (the steward's rate, BANNER_WAR §8), its hired guards **[C]** and its sheriff **[C]**. A shopkeeper in Vespar keeps two
ledgers, one for each side, and a third that nobody sees. The bards have not yet written the banner war a song, which a Moonglen
scholar takes as proof that nobody has won it. **[P]**

---

## 6. The towns

Each town entry gives what the game establishes, then its proposed history and character. Services, NPCs and dangers come from
the game. Notable people are named only where the game names them.

### 6.1 Abeerdoom

See [§4](#4-abeerdoom-and-the-reign-of-lord-scottish). Banner: none, the King's peace is its own **[C]**. Nearby dangers **[C]**:
the starter grounds outside the gates are gentle (hares, rats, deer); footpads wait past them, between the gates and the first
farms (`WILDS_STARTER`, FT1 quest); the **Sunken Bell** lies on the shore south-west of the West Gate; the **cemetery** past the
north road, where "the dead do not rest". The moongate shimmers east of the East Gate **[C]**.

**Traveller's advice** **[C]**: bank at West Bank or East Bank (one ledger), present yourself at court, learn from the starter
teachers, and ask Sergeant-at-arms Roderic Hale about the law before you test it.

### 6.2 Vespar, the river-trade town

**[C]** (`CR.TOWNS`, `src/anniabreen.js`, criers): the river-trade town; tailor (Merrin), tinker (Pip), provisioner (Adda), fish
hall (Old Cray), banker (Quill), healer (Brother Lune); boats to Moonglen (Captain Rhea) and to Saltmarsh Quay (Captain Ysolde);
the river bridge "open to carts"; the *Gilded Heron* in from Abeerdoom and the *Moon Barge* from Moonglen. Ship hulls are "pitched
in Vespar". A banner standard stands in its square. Crier: Piers Ashby. Bards pass through (Elsbet Larkin, Quentin Fennick).

**History** **[P]**: Vespar was a charter town before it was a town: a ford, a toll chain across the river and a family that owned
the chain. Its charter gave it the right to toll every boat and cart that crossed, and it grew rich doing nothing else. The crown's
roads were the first thing that ever made Vespar poorer, and Vespar has never quite forgiven Abeerdoom for being so useful.

**Character** **[P]**: a town of factors, ledgers and boats. Everyone in Vespar is selling something, including advice. Its
people say "the river remembers", meaning debts. Its merchants kept a strongroom in the north-east cliffs above the town in the
Free Age, and some of them still claim the gold in the Gilt Maw as Vespar's by right (§7.4).

**Banner war** **[P]**: Vespar has changed hands more often in the songs than any other town, because Vespar sells to both sides.

**Nearby dangers** **[C]**: the north-east cliffs and the **Gilt Maw**; road encounters between Vespar and Mynoc, where Tobin's
cart is raided. **[C]** Scarlet Spire stands to its south-west.

### 6.3 Mynoc, the mining town

**[C]** (`CR.TOWNS`, `docs/towns/mynoc-people.md`, criers): the mining town beside **Mynoc Mine** in **Mynoc Vale**. **Redbell
Forge** and Brega the forgemistress; the **Counting House** (Hobb, banker); **Wick & Wedge** (Tollin); **the Quiet Ward** (Sister
Ewe); **the Copper Kettle** (Bess Kettleby); **Charter Hall** (Odo Harrow, town clerk); **Petition House** (Counsellor Imre Vane);
**the Iron Oath** (Veteran Gorm Ashby); **the Weigh House** (Sabine Coll); **Deepdelvers' Hall** (Marrok Dunn); **Beam & Measure**
(Oswin Marl, master builder, who sells house deeds); **the Hollow Fiddle** (Lark). "The shift changes at two." "The forge yard buys
ore by the load." A banner standard in its square. Crier: Gilda Stonecall. Tobin, the travelling merchant, runs between Mynoc
and Vespar. Ratmen have moved "into the old workings after the lower gallery fell in" **[C]** (MY2).

**History** **[P]**: Mynoc was founded by free miners who came to the vale with their own picks and swore to nobody. Its charter,
still hung in Charter Hall, gives a miner the ore of any face he opens, "and the mountain may keep what it keeps". Mynoc dug the
iron that built Abeerdoom's walls and has been reminding Abeerdoom of it ever since. The Winter Levy was paid in Mynoc ore, which
is why Mynoc has the most Pact sympathisers and the most Oath recruits of any town: it is angry, and it likes a fight.

**Character** **[P]**: practical, loud, generous, suspicious of anyone who has never held a pick. Miners measure a newcomer by
their hands. The forge never goes cold. The **Redbell** took its name from the bell the first forgemaster cast and rang red-hot
to call the shift; it cracked, and hangs cracked over the forge door to this day **[P]**.

**The Iron Oath** **[C]** (Mynoc's veterans' hall) has nothing to do with the Crown's Oath, and Mynoc will tell you so. **[P]** It is
named for the oath the first wardens of the vale swore on an anvil.

**Nearby dangers** **[C]**: the mine's lower galleries; **Hollowdeep** under the Northern Ridge; the cart road where raids fall on
Tobin. Wolves at Greywolf Den and trolls at Trollgate in the north **[C]** (`FRONT_SITES`).

### 6.4 Brackenwold, the forest coast

**[C]** (`CR.TOWNS`, criers, `src/anniabreen.js`): rangers, the bowyer (Fen) and the fletcher (Ash), on the forest coast; banker
Ivo; Maeve at the inn; Old Rowan the healer; **Ranger-captain Hale**; Dorn the stablehand; the town is kept by **Brackenwold
rangers** rather than a city watch. A ferry crosses the strait to the mainland landing (Tam and Wenna). "Good yew comes in from the
woods." "Mind the wolves past the fields!" A banner standard in its square. Crier: Wenna Thatcher. Bard: Wynn Harrowgate (*The
Oak and the Arrow*, *The Ferryman's Daughter*, *Bowstrings and Barley*). The town keeps its old internal id **[C]**; the name
players see is Brackenwold, and no older name is ever printed.

**History** **[P]**: Brackenwold's charter gave it the ferry and the forest: the right to cut yew, take deer and keep the strait.
It is the only charter town that never had a wall, because it never needed one: the strait kept out armies and the rangers kept
out everything else. Its people say the crown's roads stop at the ferry, and they are mostly right.

**Character** **[P]**: quiet, watchful, unhurried. Brackenwold folk speak little, shoot well and trust anyone who can name the
trees. A ranger's word is a contract. They resent the Winter Levy, paid in timber, less than the other towns, because the crown at
least paid them fairly for the yew; they are the least interested in the banner war and therefore the most often robbed of their
standard.

**Ranger-captain Hale and Sergeant-at-arms Roderic Hale** share a name **[C]**. **[P]** They are cousins, and have not spoken since
an argument about deer.

**Nearby dangers** **[C]**: wolves past the fields; the Westwood; bandits at **Cutpurse Hollow** between the forest coast and
Vespar (`FRONT_SITES`).

### 6.5 Moonglen, the college town

**[C]** (`CR.TOWNS`, `src/anniabreen.js`, criers): the college town of mages: reagents (Nettle), the tower library (Archivist
Venn), the observatory (Astronomer Iska), Magister Orrin, the college bank (Sela), Pell at the inn, Sister Moira the healer; the
town is guarded by **college wardens**. A boat to Vespar (Captain Hollis); "Mind the tide on the causeway!"; "Reagents fresh from
the marsh!"; "The tower library is open to scholars!" A banner standard in its square. Crier: Halden Vane. Bard: Sabeth Reedpipe
(*The Crescent Over the Water*, *A Lantern for the Tower*, *The Scholar Who Married the Sea*). Every night someone from the college
"casts a light over the quad" **[C]** (ML1). **Liar's Keep** stands at the island's north tip **[C]**.

**History** **[P]**: Moonglen was founded around the observatory, by people who came to watch the sky and the gates, and stayed
because the tide cut them off from everyone who disagreed with them. Its charter makes the college answerable to its own masters
and nobody else, which the crown has never tested and the college has never needed to defend. The founders of the college sealed
Liar's Keep (§7.2), and the college has kept the key ever since; it will not say where.

**Character** **[P]**: scholarly, proud, a little cold, very curious. Moonglen keeps its lamps lit "by working, not by habit". The
college teaches magery to anyone who will study, and asks a great many questions about anyone who learned it somewhere else.
Its astronomers know more about the moongates than anyone and say less.

**Banner war** **[P]**: the college forbids its masters to swear to either side; its students do as they like, and both sides
recruit in the inn.

**Nearby dangers** **[C]**: the tidal causeway; the marsh the reagents come from; **Liar's Keep**; harpies at Harpy Roost
(`FRONT_SITES`).

### 6.6 Saltmarsh Quay and Ashfen

**[C]** (`CR.TOWNS`, `src/game.js`): a small harbour on the starter isle. **Quaywarden Brann**, Sister Maud the healer, Mara the
quay smith, Dena the assaymaster, Odile the banker, Harl the smith, Master Vey the trainer, Pell the bowyer, Sorrel the apothecary,
Gus the provisioner; **Wren**, a quay sellsword. The **Shore Beacon**, whose wick a storm drowned; the **Brine Road Gate**, past which
"full-loot wilderness rules apply". A packet boat to Vespar, the *Saltwind* to Abeerdoom. Crier: Hob Saltry ("Bind at the shrine
before you sail!"). Out in **Ashfen**: the **Ashfen outlaw camp**, with its own shrine, Old Fenna the camp healer, Crow's camp
strongbox and Mags the fence; and the **old bell ruin**, whose stair to the Sunken Bell has fallen in (only a hatch in the north of
Ashfen still reaches its first level). New characters may still choose the Quay as their start **[C]** (`src/creation-ui.js`).

**History** **[P]**: the Quay is a fishing harbour that became a landing for everyone who could not afford Abeerdoom's docks. It
has no charter and never wanted one. The beacon was the Quay's only public work for a hundred years, paid for by the fishers and
lit by whoever was sober. The bell that gave the Sunken Bell its name hung first in the ruin in Ashfen (§7.1).

**Ashfen** **[P]**: the wetlands beyond the Brine Road Gate have always been where people go when the Quay is too respectable for
them. The outlaws there keep their own shrine, their own healer and their own bank, and a code (§8.4). The crown has never sent
the watch into Ashfen, and the outlaws have never come into the Quay armed. Both sides call this an arrangement and neither calls
it a treaty.

### 6.7 Southwatch

**[C]** (`src/frontier.js`, criers): an outpost on the southern road with a shrine, in the Southern Reach; its zone is wilderness
(no town guards). Crier: Teodric Dale ("The watch needs riders for the southern road!", "Water and bread for travellers at the
gate!", "Beasts on the heath! Travel in company!"). Bard: Quentin Fennick (*The Watch on the Southern Road*, *The Heath at
Midnight*).

**History** **[P]**: Southwatch was a royal waypost, built where the southern road leaves the heath, in the years when the crown
meant to ward every road in Anniabreen. It was meant to hold a company. It holds a crier, a shrine and a gate, and calls for riders
every hour. It is the place where the King's peace runs out in the south, and everyone who lives there knows it.

**Nearby dangers** **[C]**: the heath and its beasts; **Mirefen** and **Sorrowstone** to the west; the **Ashen Barrows**; **Kragmaw
Camp** (orcs) and **Greyspine** with **Wyrmhold** to the east; lizardfolk at **Scalemire**; the **Long Causeway** across the
Southern Reach.

### 6.8 The seven shrines

**[C]** Every town has a shrine where travellers bind themselves before a journey: Abeerdoom, Saltmarsh Quay, Vespar, Mynoc,
Brackenwold, Moonglen and Southwatch (`SHRINES`), and Ashfen keeps one of its own. Pilgrims on the road say "Seven shrines, seven
summers" **[C]** (`RL.PEOPLE`). **[P]** The pilgrimage is to visit one shrine each summer for seven summers; pilgrims do not count
the Ashfen shrine, and the outlaws say that is the only honest shrine in the realm, because nobody prays there for show.

---

## 7. The dungeons and their legends

The website's dungeon pages are **spoiler-light**: no maps of hidden ways, no puzzle solutions, no boss tactics. What a level holds
and how hard it is may be said; what is hidden must stay hidden. Mechanics come from `docs/design/DUNGEONS.md`. In every dungeon the
upper levels are the easier ones and the boss waits at the bottom **[C]**; every dungeon has ore, better the deeper you go **[C]**.

### 7.1 The Sunken Bell (tier 1)

**[C]**: a drowned salvage ruin, brine and rust, on the harbour shore south-west of Abeerdoom's West Gate; three levels (upper
vault, drowned nave, bell chamber); the **Bellkeeper** at the bottom. The old ruin in Ashfen once led down to it too; its stair is
rubble but a hatch in north Ashfen still reaches the first level. The spirits there say: "I was a fisher here, before the bell rang
for me." "The Bellkeeper does not sleep." "Do not trust the drowned captain's maps." "Tell my brother I kept the ring." Drowned
skeletons "walk out of the cemetery earth and the Sunken Bell's lower stairs" **[C]** (VS3).

**Legend** **[P]**: the bell was cast for a sea-chapel the Quay's fishers built on the Ashfen shore, to ring before storms. For a
generation it rang true. Then one night it rang with no hand on the rope, under a clear sky, and by morning the chapel was in the
sea and every fisher who had gone to it to pray was with it. The fishers say the bell still rings, down there, whenever a boat
is going to be lost; that is why nobody in the Quay sails when the beacon is dark.

**The drowned captain** **[P]**: a salvager who went down after the bell with a crew and a map, came back alone, drew more maps,
and went down again. His maps still turn up. They are very detailed. Some of them are right.

**[U]** Why the bell rang. How one ruin can be reached from two shores a sea apart. What the Bellkeeper keeps.

### 7.2 Liar's Keep (tier 2)

**[C]**: a ruined tower of illusions at Moonglen's north tip; three levels (the gatehall, the mirror stair, the throne of lies);
cracked mirrors, masks, drapes, false walls, levers, mimic chests; the **False King** on the throne, a crowned mummy painted gold,
who splits into pale reflections of himself.

**Legend** **[P]** ⚑ L5: in the Free Age, before Abeerdoom crowned anyone, a man held the tower at the north tip and called himself
**King of Anniabreen**. He had no army, no roads and no towns. What he had was a court that believed him, and it is said nobody who
spoke to him for an hour left doubting he was king. The founders of the college sealed the tower with him and his court inside,
and the college has kept the key ever since.

Both banners tell this story. The Oath says the False King proves there is only one true crown. The Pact says every crown is a
false king who found enough people to believe him. Moonglen says: *mind the mirrors*.

**[U]** What the False King was before the tower, and what he is now. Who built the tower. Whether the college sealed it to keep him
in or others out.

### 7.3 Hollowdeep (tier 3)

**[C]**: the abandoned mine under the Northern Ridge; three levels (upper galleries, drowned shafts, the hollow heart); the miners'
old camp by the stairs on the first level, with a forge and an anvil still working; the best ore in Anniabreen at the bottom; the
**Hollow Mother**, an earth elemental of terrible size, in the hollow heart. An earth elemental still guards the mouth outside.

**Legend** **[P]**: Mynoc's miners opened Hollowdeep in the Long Peace, chasing a vein of pale ore that ran deeper than any vein
should. The galleries were good, then better, then the best anyone had seen. In the third year the lower shafts flooded overnight.
In the fourth, the miners heard the mountain breathe. The song *Twelve Picks and a Lantern* **[C]** (title) tells the rest **[P]**:
twelve miners went down to find out why the ore was moving, and the lantern came back up the shaft on its own, still lit.

Mynoc does not dig Hollowdeep any more. It buys what comes out of it, and asks no questions about how.

**[U]** Whether the Hollow Mother is one thing or many. Whether the mountain makes the ore or keeps it. What the twelve found.

### 7.4 Gilt Maw (tier 4)

**[C]**: a collapsed treasury swallowed by a serpent nest, in the old sealed cave in the north-east cliffs above Vespar; three
levels (the counting rooms, the vault coils, the hoard); gold everywhere, nearly all of it trapped or guarded; take too much and the
Maw curses you; the **Gilded Wyrm**, a giant serpent painted gold, coils on the hoard.

**Legend** **[P]** ⚑ L6: in the Free Age the merchant families of Vespar kept their strongroom in the cliffs, in vaults they found
already cut and already fitted with round stone doors (§2.2). They counted their gold there for three generations. Then the cliff
moved, the counting rooms fell into the vaults below, and the serpents that had been living in those vaults all along came up to
see what had fallen in.

Vespar factors still swear oaths "by the Maw", meaning *on my whole fortune*. They also say: **count what you take**. A man who
takes one heap is lucky. A man who takes three is a thief, and the Maw knows the difference.

**[U]** Whose vaults they were before Vespar's. Why the serpents grow so large on gold. Whether the Wyrm was ever small.

### 7.5 Sorrowstone (tier 5)

**[C]**: an old sealed crypt in **Mirefen**, in the Southern Reach; a crypt city of shame and grief, cold and mournful rather
than gory; four levels (the mourning court, the ossuary, the bone cloisters, the weeping throne); sarcophagi whose grave goods wake
their dead when robbed; a pale wraith that mourns the robbed; mourning shrines where a lit candle heals the living and forgives that
level's shame; the **Lich of Sorrowstone** on the Weeping Throne.

**Legend** **[P]** ⚑ L7: Mirefen was farmland once, and there was a town on it whose name the chronicles do not give. When a sickness
came, the town buried its dead under the hill in a crypt it had found there (§2.2), and buried with each one the names of those who
had wronged them, so the dead could carry their grievances away and the living could forget. The keeper of the crypt wrote down
every name. When the town was gone and the marsh came up over the fields, the keeper stayed with the names. That is who sits on the
Weeping Throne.

The candles are the oldest custom in Anniabreen **[P]**: you light one for the dead, and you are forgiven by them. It is the same
light as the Hall of Lanterns (§9). A tomb robbed is a grievance added. The pale wraith comes for it.

**[U]** The town's name. Whose names are in the keeper's book. Whether the keeper chose to stay.

### 7.6 Wyrmhold (tier 6)

**[C]**: the old sealed cave in **Greyspine**, in the far east, guarded by two gargoyles; the old gargoyle fortress, held by the
**Crimson Tithe**, a cult of ordinary humans who bargain with daemons and pay in blood; four levels (the Tithe Gate, the Trophy
Halls, the Slaughter Pits, the Red Altar); acolytes, flayers, priests who cut their palms to call a bound daemon, a high priest;
captives in cages; offering bowls; blood channels; the **Archdaemon** at the Red Altar. The one brutal dungeon; "Reduced gore"
softens it.

**Legend** **[P]** ⚑ L8: the first account of the red altar in the royal chronicles dates from the hungry years after the Long
Winter, when a Greyspine shepherd told the watch at Southwatch that his neighbours had gone into the old fortress to ask for bread,
and that something had given it to them.

**What the Tithe is** **[P]**: not an army and not the herald of anything. Nobody joins the Crimson Tithe to end the world. They join
because something at the Red Altar answered when nobody else did: a debt forgiven, a rival dead, a child's fever broken. The price
is a tithe, and the tithe is blood, and after the first payment it is always someone else's. The captives in the cages are
travellers taken off the eastern roads **[P]**; freeing them is the only good thing that ever happens in Wyrmhold.

**The name** **[U]**: there is no wyrm in Wyrmhold that anyone has seen. The name is older than the Tithe and older than the
chronicles. The gargoyles do not say.

**[U]** What the Archdaemon has promised. Whether the gargoyles serve the Tithe or simply have not noticed it. Who built the fortress.

---

## 8. Beyond the walls: trade, the road and the outlaw's life

### 8.1 The roads

**[C]** (`src/wilds.js`, `shared/roadlife.js`, criers): the farther from a town shrine, the wilder the land; on the roads a traveller
meets pilgrims, pedlars with news, lost travellers, herds, wolf packs and bandits; criers in every town call the hour, ships due
in port, and fresh news (raids, camps cleared, beasts slain, guild wars, murders, adventurers back from the deeps, houses opened
to visitors). Bandit lines: "Your purse or your life!", "Stand and deliver!", "Nice boots. Hand them over."

**[P]** Anniabreen's roads are the crown's oldest promise and its least kept one. Inside a day's walk of a town they are well
travelled and mostly safe. Beyond that, the King's peace is a rumour: wardened in name, empty in fact, and everyone who walks them
knows the difference. Merchants go in company. Miners go with their ore in the bank's hands, not their own, if they can. Pilgrims
go anyway.

### 8.2 Trade

**[C]**: shops buy and sell at two prices and "that gap is how I eat" (Hal Brightwater, FP1); in the online realm each shop counter's
purse holds only so much gold and pays only what it holds (D-03); bank notes are "a signed paper for a sum of your gold from the bank" (NT1); every
bank keeps a notice board, and the board lists escorts who pay to be walked to another town (NB1, ES1); there are work orders,
contracts and bounties on murderers; player vendors sell for house owners at the owners' prices; Tobin the travelling
merchant carts goods between Mynoc and Vespar and is raided on the way; the *Gilded Heron*, the *Saltwind* and the *Moon Barge*
keep to a timetable; ships are built from deeds at the shipwright's.

**[P]** The economy of Anniabreen is simple to describe and hard to live: ore comes out of the north, timber out of the west,
reagents out of the marshes, fish out of every harbour, and all of it has to travel to somewhere it is worth more. The person who
carries it takes the risk. The person who waits for it in town takes the profit. Most fortunes in Anniabreen were made by people
who did both once, and then hired someone else to carry.

The **Exchange** in Abeerdoom sets the tone: a factor there will lend against ore still in the ground, buy a cargo before it lands
and sell a bank note for a little less than it is worth to anyone who is in a hurry. The towns hate the Exchange, use it daily,
and blame it for the Winter Levy. **[P]**

### 8.3 Crafts and guilds

**[C]**: Abeerdoom's starter teachers sell lessons up to 33 points and no further; the forges, workbenches and fires are open to
anyone who stands at them; a player's guild is chartered at a bank and has its Charter Stone in the bank's registry; guilds may war
on each other lawfully. **[P]** The **Hall of the Free Guilds** is where the trades of Anniabreen first sat with the crown; the
trade guilds there still meet, argue about prices and set the apprentices' oath. A player's guild is something else: a sworn
company of its own, and the old guilds look on them the way a forge looks on a sword. **[P]**

### 8.4 The outlaw's life

**[C]**: criminals (grey) and murderers (red) under the law; guards attack them on sight in towns; the Ashfen outlaw camp with its own
shrine, healer, strongbox and fence; smugglers and bandits hidden on the roads; footpads past Abeerdoom's starter fields; bandit
camps such as Cutpurse Hollow; bounties may be posted only on murderers (SBX-4, owner call); stealing from players is open to anyone,
with no thieves' guild (owner decision 2026-12-13).

**[P]** The outlaw's life is the road's other half. There is no thieves' guild, no hidden city and no prince of thieves: there are
people who decided the law was for someone else, and the places that will still sell them bread. In Anniabreen the word for a known
murderer is **a red**, and for someone the watch is looking for, **a grey**; both words are older than anyone can say, and everyone
understands them **[P]**.

**The Ashfen code** **[P]** (as the camp tells it): *No blades in the camp. Pay Crow, not each other. Mags buys anything and asks
nothing. Old Fenna heals anyone who can walk in. What happens past the reeds stays past the reeds.*

**The dead name their killers** **[P]** ⚑ L10: a murdered person's ghost may report the killing (the game's murder report **[C]**,
PVP_LAW). In the lore, the dead can name their killer to the watch, and the watch writes the name down. Five such names in a short
time and the watch counts you a murderer; time and penance thin the count **[C]** (counts decay with play). Every outlaw in Ashfen
can tell you the joke about the man who killed a mute.

### 8.5 Houses and settlers

**[C]**: houses are bought by deed from Oswin Marl in Mynoc, stand only on open wild land, never in a town or on guarded ground,
one to an account, and need upkeep; a public house may open its doors to all and keep a rune library; ruins of unkept houses fall
in. **[P]** The crown does not sell land; it sells permission to build on land nobody holds, which is a different thing and costs the
same. A house in the wilds is a statement that you mean to stay. The criers announce the public ones, and the pedlars announce the
ones that burned.

---

## 9. Faith, the dead and custom

**No gods are named.** **[C]** (F6, recommended.) The realm's faith is in its customs and its places.

| Custom or place | What the game says **[C]** | Lore **[P]** |
| --- | --- | --- |
| **Shrines** | every town has one; travellers bind there; the dead are restored to life by healers | The shrines are older than the towns (§2.2). Nobody knows what binds a soul to one, only that it does. **[U]** |
| **Healers** | brothers and sisters in every town: Brother Cael (House of the White Hand), Sister Ilse (Mercy House), Sister Ewe (the Quiet Ward), Brother Lune, Sister Moira, Old Rowan, Sister Maud, Old Fenna in Ashfen; they raise the fallen | The healing orders are many and small, each a house with its own rule; the **White Hand** is the oldest and the poorest. They heal anyone, and are the only people every side leaves alone. |
| **The Hall of Lanterns** | "The lanterns here are lit for every traveller who does not come home." (Mother Hildreth) | A lantern is lit for each name given to the Hall. They are never put out. The Hall is the closest thing Anniabreen has to a temple, and it has no altar. |
| **"Light keep you"** | a pilgrim's blessing on the road | The common blessing. "The Light" is not a god: it is the lantern, the candle, the hearth, the shrine. It keeps the dead away and the living together. |
| **Pilgrims** | "Seven shrines, seven summers." | §6.8. |
| **The restless dead** | every city keeps an undead cemetery; "the dead do not rest there"; at night "the dead rise in numbers" | The restless dead are not evil, only cold and unfinished. **[U]** Why they rise. |
| **Hearthwake** | the midwinter feast (18 December to 6 January): every hearth burns till dawn so the restless dead find no cold house, a carved star in the window for travellers who did not come home; greeting "warm hearth till dawn"; Maud Ashgrove's errands at the King's Rest | It began as a Mynoc custom in the Free Age, the night the miners kept the forge lit for the shift that did not come up. The Long Winter made it the realm's feast, when Lord Scottish sent fuel to every town so no hearth would go out. ⚑ L2 |
| **Greenhands** | for a new player's first 5 hours: green name, creatures hold back unless struck, belongings kept at death, no PvP either way; renounced by saying the line twice | People call newcomers greenhands and leave them be. Why beasts hold back from them is not known **[U]**; Moonglen has a theory and a long book about it. |

---

## 10. Local legends and mysteries

Each legend has a source in the game (a line, a name or a song title) and a proposed telling. The website may tell them as
legends: told by someone, never confirmed.

1. **Turnip, the grey mule** **[C]** (the crier: "Lost: one grey mule, answers to Turnip. Reward at the market!"). **[P]** Every town
   crier in Anniabreen calls for Turnip. Nobody has found him. Some say he is the same mule, wandering from town to town; some
   say every town has lost a mule called Turnip; one Vespar factor has made a modest living selling grey mules called Turnip to the
   people who claim the reward.
2. **The miller of the Exchange Bridge** **[C]** (song title). **[P]** Before the Exchange Bridge there was a mill on the Abbe, and a
   miller who charged a toll to cross his weir. When the crown built the bridge he lost the toll, so he took up dicing on it instead,
   and won the bridge back from the bridge-wardens in a single night. The crown bought it from him for a sack of flour a day for
   life. The Exchange still pays it, to his heirs, and nobody has dared to stop.
3. **Two ravens on the castle wall** **[C]** (song title). **[P]** There are always two ravens on Abeerdoom's castle wall, and if there
   are ever three, someone at court is lying. The chamberlain counts them every morning.
4. **The scholar who married the sea** **[C]** (song title). **[P]** A Moonglen astronomer charted the tide on the causeway for forty
   years and swore it was not keeping time with the moon. One night she walked out to measure it at the turn and did not come back.
   The college still keeps her tables, and the tide still does not match them.
5. **The ferryman's daughter** **[C]** (song title). **[P]** The Brackenwold ferry has never once failed to cross while the light holds
   (the crier: "The ferry runs while the light holds!"). The song says it is because the first ferryman's daughter swam the strait
   with the rope in her teeth, and the strait has respected the rope ever since.
6. **Dig where the reeds grow thin** **[C]** (a spirit's whisper in Ashfen: "Dig where the reeds grow thin, by the old cairn…"). **[P]**
   Half of Ashfen has been dug up on the strength of it. **[U]** Whether anyone found anything.
7. **The heath at midnight** **[C]** (song title, Southwatch). **[P]** Riders on the southern road do not stop on the heath after dark,
   not because of the beasts, but because of the lights: lanterns, walking in a line, where no road runs. The watch at Southwatch says
   they are pilgrims who lost their way. The pilgrims say they have never walked the heath at night.
8. **The empty cairns of the Ashen Barrows** **[C]** (camp name; skeletons at the barrows). **[P]** The barrows south of Southwatch were
   opened long ago and found empty. They are not empty now.
9. **The Old Workings** **[U]**. Who cut them, who raised the gates, who set the gargoyles at Greyspine, and why every deep place in
   Anniabreen reaches down into the same kind of stone.
10. **The kindness of the land** **[U]**. Why the beasts hold back from greenhands, and why only for a while.

---

## 11. Reconciliation with the game

Every proposed claim above was checked against `main` (v0.308+). This table lists the places where lore and mechanics meet, so a
later change to either side knows what to update.

| Lore claim | Game fact it rests on | Check |
| --- | --- | --- |
| The four banner towns are the old charter towns; Abeerdoom has no standard because it is the crown's own. | Standards in Mynoc, Vespar, Brackenwold, Moonglen, never Abeerdoom (`shared/banner.js`, BANNER_WAR §6). | consistent |
| Mynoc was a chartered free town. | Mynoc has a **Charter Hall** and a **Petition House** (`docs/towns/mynoc-people.md`). | consistent |
| The crown was founded; there were kings before Lord Scottish. | "chronicles of Anniabreen, from the founding of the crown"; the **Royal Mausoleum** (`src/abeerdoom.js`). | consistent |
| The King's peace begins as a road toll. | Guards keep towns, not roads; the wilds grow dangerous with distance (`src/wilds.js`, PVP_LAW). | consistent |
| One ledger for the realm. | "West Bank and East Bank keep one ledger for the whole realm"; one bank account across towns. | consistent |
| Lord Scottish never set the watch on the Pact for being sworn. | Guards answer only greys and reds; banner enemies fight lawfully (BANNER_WAR §4). | consistent |
| The Oath refuses lone murderers, takes them with a guild; the Pact takes murderers. | `takesReds: 'guild'` / `'always'` (`shared/banner.js`). | consistent |
| The Pact is a political cause; Pact membership does not make anyone red. | BANNER_WAR §2. | consistent |
| No link between the Pact and the Crimson Tithe is ever confirmed. | The Tithe is hostile to all people (`tithe` faction). | consistent; must stay **[U]** |
| Lord Scottish is King of Anniabreen. | Banner war design; his line "the heart of Anniabreen". | **one game line differs**: the journal says "King of Abeerdoom" (`src/abeerdoom.js`, first audience). Follow-up ⚑ L11. |
| The dead may name their killers. | Victims report murders from the ghost (PVP_LAW). | consistent |
| Danger grows with distance from a shrine. | `src/wilds.js` danger by distance from the nearest town shrine. | consistent |
| Moongates are older than the towns. | Public moongates outside every great town (VY1, `src/anniabreen.js`). | consistent; who made them **[U]** |
| Ashfen's outlaws keep their own shrine, healer, bank and fence; the outlaws' camp keeps no Hearthwake feast. | Ashfen shrine, Old Fenna, Crow, Mags (`src/game.js`); "the outlaws' Ashfen camp keeps no feast" (HEARTHWAKE.md). | consistent |
| The Sunken Bell can be reached from Ashfen and from Abeerdoom's shore. | Ashfen hatch to level 1; entrance by the West Gate (DUNGEONS.md). | consistent |
| Mynoc no longer digs Hollowdeep; the miners' old camp is still there. | Miners' camp with forge on level 1; no Mynoc NPCs inside (DUNGEONS.md). | consistent |
| Gilt Maw punishes greed after three heaps. | Taking more than three piles on one level curses you (DUNGEONS.md). | consistent; the legend says "three", which matches |
| Sorrowstone's candles forgive. | Lighting a mourning shrine forgives that level's shame (DUNGEONS.md). | consistent |
| Wyrmhold's captives are travellers taken from the roads. | Cages hold captives; freeing one pays and raises the alarm (DUNGEONS.md). | consistent |
| Houses only on wild land; deeds from Mynoc's master builder. | HOUSING, `src/housing-offline.js`. | consistent |
| No thieves' guild. | Owner decision 2026-12-13. | consistent |
| Hearthwake's dates and customs. | `docs/design/HEARTHWAKE.md`, HW1–HW3 lines. | consistent; the Mynoc origin is new (⚑ L2) |
| Brackenwold is kept by rangers, Moonglen by college wardens. | Guard NPC names "Brackenwold ranger", "College warden" (`src/anniabreen.js`). | consistent |
| Southwatch cannot hold the road. | Southwatch's zone is wilderness, and its crier calls for riders (`src/frontier.js`, criers). | consistent |

**Things the lore must never claim** (they are false in the game today): that Abeerdoom can be captured; that either side owns a
town permanently; that the Pact is evil or that the Oath is lawful in the sense of the PvP law (both sides' members can be criminals);
anything about whether a dungeon can be played online (that is the feature status register's job, S5-1, shown in each page's
status line, never in the lore); that a player can become a noble, a knight of the realm or a king; that Lord Scottish's
armour exists; that any named past king exists.

---

## 12. Owner flags

Consequential new canon, for Asmax to accept, change or strike. Until a flag is accepted, the website uses the flagged idea only as
a story someone tells ("the bards say", "in Mynoc they say"), never as fact.

| Flag | Decision | Recommendation | Where |
| --- | --- | --- | --- |
| **L1** | The era outline (§3) as canon: the Unrecorded, the Free Age, the Crowning, the Long Peace, the Long Winter, the Winter Levy, the Swearing, Now; **no year numbers**, years counted by reign; the King's peace began as a road toll; the first king was crowned by the towns that paid him. | Accept. | §2, §3 |
| **L2** | **The Long Winter and the Winter Levy**: Lord Scottish fed the realm through the Long Winter (Hearthwake became the realm's feast; it began in Mynoc), and the levy that paid for it is the grievance the Pact grew from. The king's best deed is also the root of the war. | Accept: it makes neither side simply right. | §3, §4.2, §5.2, §9 |
| **L3** | **The Pact's founding and Vharra**: Vharra the Red kept (F3); her origin, survival and identity unresolved; the Pact's palm-cut blood oath, and the Oath's claim (never confirmed) that it is the Tithe's rite. The Oath grew from the old road-wardens. | Accept; keep the Tithe link unresolved for ever. | §5 |
| **L4** | **The crown's arms**: a gold stag beneath a gold crown, on royal blue; *The Ballad of the Crown and Stag* tells how the first king spared a white stag. Lord Scottish's "plain years" at the start of his reign. | Accept the arms (the website and S4-1 heraldry need them); either way on the plain years. | §4.2, §4.3 |
| **L5** | **The False King**: a Free Age pretender who called himself King of Anniabreen first; the college's founders sealed him in Liar's Keep and keep the key. | Accept. | §7.2 |
| **L6** | **Gilt Maw**: Vespar's merchant strongroom built into older vaults; "count what you take". | Accept. | §7.4 |
| **L7** | **Sorrowstone**: a nameless Mirefen town buried its plague dead with the names of those who wronged them; the Lich is the keeper of the names. | Accept. | §7.5 |
| **L8** | **The Crimson Tithe**: first recorded after the Long Winter; people who made private bargains, not a world-ending cult; captives are travellers taken from the eastern roads. | Accept. | §7.6 |
| **L9** | **Faith**: no gods (F6); "the Light" is the lantern, candle, hearth and shrine, not a deity; the Hall of Lanterns is the nearest thing to a temple; seven-shrine pilgrimage; healing orders are many small houses. | Accept. | §9 |
| **L10** | **The dead name their killers**: the in-world reading of murder reports. "Red" and "grey" are the common words for murderers and criminals. | Accept. | §8.4 |
| **L11** | **Game text follow-up**: change the journal line "received at court by Lord Scottish, King of Abeerdoom" to "King of Anniabreen" in a gameplay PR (`src/abeerdoom.js`, first audience). Not done here: a website docs PR does not change `src/`. | Do it in the next small gameplay PR. | §11 |
| **L12** | **Moongates and shrines are older than the towns**; their makers stay unknown, along with the Old Workings and the gargoyles. Greymantle Hold is the seat of Abeerdoom's oldest family. | Accept. | §2.2, §4.1, §9 |

---

## 13. In-world texts

Short texts the website may print as found documents. Each is **[P]** and follows the flags above: a text that leans on a flagged
idea is marked with the flag. Writers are either new minor characters or existing NPCs saying only what fits their lines in the game.
No text gives a hidden route, a puzzle answer or a boss tactic.

### 13.1 From the preface to the royal chronicles

*Copied in the Council Chamber and Royal Library, Abeerdoom. Hand of Archivist Benedek Rhee.* ⚑ L1

> These are the chronicles of Anniabreen from the founding of the crown. Of what came before the crown we have charters, songs and
> stones, and I have set down what they agree on, which is little. The reader will find that the chronicles begin with a road and a
> toll, and not with a battle. That is not because there were no battles. It is because the crown was not won. It was paid for,
> one cart at a time, by the towns it now keeps.

### 13.2 A notice of the watch

*Pinned at the West Gate, Abeerdoom. Over the mark of Sergeant-at-arms Roderic Hale.*

> HEAR THE LAW. A name in blue is an honest person. Strike one unprovoked and you are a criminal for a time, and the watch will cut
> you down inside these walls. Kill one, and the dead will name you to us. Five names and you are counted a murderer in every town
> of the realm.
>
> Beyond these gates the watch does not walk. The law still does. It is only slower.

(Every rule in it is in the game **[C]**: LW1, PVP_LAW. "The dead will name you" is ⚑ L10.)

### 13.3 What the forge knows

*Said at Redbell Forge, Mynoc, to an apprentice who asked why the best ore was so far away. As a journeyman remembers it.*

> Because the mountain is not stupid, lad. Iron it lets you have at the top. Gold it makes you walk for. The good stuff, the stuff
> that turns a blade blue in the light, that is down where nothing is lit and something is breathing, and it's the carrying home
> that kills you, not the digging. Every smith in Mynoc knows a miner who found a fortune. Not one of us knows a miner who kept it
> without a friend at his back.

(Better ore deeper and mining gates are **[C]**: DUNGEONS.md, `SF.METAL`.)

### 13.4 A factor's letter

*From a Vespar factor to a partner in Abeerdoom. Found in a bank's notice-board drawer.*

> Ore up from Mynoc on the next cart, if the cart arrives; you heard about Tobin. I will not send the next load on the road
> again. Send me a note on the Exchange for the value and I will send you a note on the Counting House for the ore, and let the
> roads keep their bandits to themselves. Also: the standard changed hands again. The new steward has put the tax back where the
> old one had it, so I have put my prices back where I had them. The river remembers.

(Bank notes, raids on Tobin, stewards' taxes are **[C]**.)

### 13.5 The Oath's proclamation

*Read by the heralds of the Crown's Oath at Oathwatch.* ⚑ L3

> Whoever would walk the King's road in safety, let them keep it. The watch holds the towns; the Oath holds what lies between. We
> swear on no blood but our own, to no master but the crown, and we ask of you only what the crown has always asked: keep your word,
> pay your due, and leave the road better than you found it.

### 13.6 The Pact's broadside

*Nailed to the banner pedestal in Mynoc's square, the morning after the standard was taken.* ⚑ L2, L3

> MYNOC. You paid the Winter Levy in ore you dug with your own hands. You paid it to a crown that bought the bread with your iron
> and called it charity. Your charter still hangs in Charter Hall. Read it. It says *free miners*. The Scarlet Pact asks no levy,
> keeps no ledger, and needs no king. Come to the Spire. Bring your hands. We will give you back your name.

### 13.7 A ranger's report

*To Ranger-captain Hale, Brackenwold, from the north patrol.*

> Wolves in the Westwood thick as you said, two packs, the big greys at the edge of the fields again. No sign of the deer. Pilgrims
> on the ferry road, four, for the shrine; walked them as far as the landing. A traveller from the mainland asking for the way to
> Mynoc, sent back. Bandit fire seen in the Hollow two nights running. Nobody from the crown has asked us about it, so I have not
> told them.

### 13.8 Of the lanterns

*Mother Hildreth, Hall of Lanterns, to a mourner.* ⚑ L9

> We do not light them to bring anyone back, and we do not light them to send anyone away. We light them so that whoever is out
> there in the dark knows where the door is. The lanterns here are lit for every traveller who does not come home. Give me the name,
> child. It will not go out.

(The last sentence but one is her line in the game **[C]**.)

### 13.9 The road rules

*Scratched into the lintel of a shepherd's hut on the southern road. Author unknown.*

> 1. Bind before you leave.
> 2. Bank before you dig.
> 3. A pedlar's news is free because it's worth nothing.
> 4. If the stranger on the road is walking your way and faster, he is not a stranger.
> 5. Red names do not stop to talk.
> 6. Lights on the heath at night are not your business.
> 7. Nothing in the Maw is free. Nothing in the Bell is yours. Nothing in Ashfen was ever lost.

### 13.10 From an astronomer's notebook

*Moonglen observatory. Astronomer Iska's hand.* ⚑ L12

> The gate on the downs is running cold again: the shimmer pales an hour before dawn, every dawn, as it has since anyone wrote it
> down. The college says the gates were made. I say they were found, and the people who found them built a college to keep from
> admitting it. Tide on the causeway late by eleven minutes against the table. She was right, whoever she was.

### 13.11 Hearthwake

*Maud Ashgrove, innkeeper of the King's Rest, to a new lodger on the longest night.* ⚑ L2

> Warm hearth till dawn, love. No, you don't put it out, not tonight. My grandmother was from Mynoc, and in Mynoc they kept the
> forge lit for the shift that didn't come up. Then came the winter that wouldn't end and the king sent wood to every town, and
> after that everybody kept their fire. Hang the star in the window. Somebody out there's walking home.

(Maud's way of speaking and the custom are **[C]**, HW1–HW3; the Mynoc origin is ⚑ L2.)

### 13.12 A captive's scratches

*On the inside of a cage bar, Wyrmhold. Found by whoever opened it.* ⚑ L8

> They are not monsters. That is the worst of it. The one who feeds us is a baker from the east road. He says he asked for his
> wife back and she came. He says she does not speak. He says one more tithe and she will. If you read this, the key is not the
> lock. Run.

---

## 14. Writers' guide

For S3-2 to S3-5 and every later lore text.

- **Voices.** A Moonglen scholar for history and mysteries; a sergeant of the Abeerdoom watch for the law; a Mynoc smith for
  crafting; a Vespar factor for trade; a Brackenwold ranger for the wilds; a herald of each banner for the banner war; Herald Wyn
  Colbert for the opening lines of a Royal Dispatch; an anonymous outlaw for the road. Existing NPCs speak only in ways that fit
  their game lines.
- **Out-of-world text** (how a mechanic works, what is playable) is plain and factual, and lives beside the lore, never inside it.
  An in-world text never states a number the wiki owns.
- **Status lines.** Every World page carries its feature status (offline, online and verified, in testing, coming soon) outside the
  in-world text, taken from the feature status register (S5-1).
- **Avoid**: ancient evil awakening; chosen ones; prophecies; the player as saviour; world-ending threats; "embark", "immerse",
  "unleash", "limitless", "epic journey"; evil-for-its-own-sake villains. The Crimson Tithe is people making bad bargains.
- **Use**: tolls, debts, ore, carts, ledgers, weather, bells, lanterns, the dead who are cold rather than wicked, craftsmanship,
  grudges between towns, the cost of the banner war to people who did not swear.
- **Leave doors open.** A legend is told by someone. Nobody in the lore knows the answer to a **[U]**.
- **Names.** Use the register below. Do not invent a new named person, place or past king for a page without adding it here
  first (and, if it changes history, flagging it).

---

## 15. Name register

**[C]** names the website may use as written (spelling checked against `main`):

- **Realm and game**: Anniabreen; Anniabreen Online.
- **Abeerdoom**: River Abbe; West Bank; East Bank; North Bridge, Crown Bridge, Exchange Bridge, Dock Bridge, West Bridge; the royal
  drawbridge; Greymantle Hold and its drawbridge; Exchange Square; Exchange Row; Guild Street; Lute Quarter; Lute Lane; East
  Abeerdoom; Royal Docks; West Gate; East Gate; the King's Mine; Mine Road; North Road; King's Way; Crown Road; Castle Lane;
  Cooper's Row; Quay Street; East Quay; Temple Street; East Row; Bell Street; East Lane; Orchard Lane; Lamplighter Lane; Crown
  Green; Lyre Garden; Gazebo Garden; Abeerdoom Cemetery; the Royal Mausoleum; Chapel of Rest; Great Hall of Abeerdoom; Council
  Chamber and Royal Library; Royal Barracks; the Crown Office; Customs House; Royal Mint; Kingsforge; Steelward Armoury; Hammer &
  Mail; Hall of the Free Guilds; House of the White Hand; Mercy House; Hall of Lanterns; the Azure Spire; Abeerdoom Conservatory;
  The King's Rest; The Lute & Laurel; The Gull & Anchor; The Lantern Gate; The Drawbridge; The Silver Stag; The Silver Net;
  Brightwater Provisions; Exchange Hall; Kingsway Shipwrights; Saltrope Chandlery; Netmenders' Fish Hall; Harbourmaster's House;
  Rivergate Trading House; Eastward Watch House; Oakheart Joinery; Hidewater Tannery; Yew & Fletch; Weft & Warp; The Gilded Needle;
  Mortar & Moon; Inkwell & Quill; The King's Mews; the Kingswood.
- **People of Abeerdoom**: Lord Scottish; Chamberlain Aldric Vane; Herald Wyn Colbert; Sergeant-at-arms Roderic Hale; Mother
  Hildreth; Brother Cael; Sister Ilse; Magister Vell Arrant; Archivist Benedek Rhee; Linus Ambry; Maestra Lirien Vale; Maud
  Ashgrove; Hugh Laurel; Godric Danner; Salt Hanna; Edda Lumen; Aldous Penwright; Hal Brightwater; Tobias Ironhand; Greta Delve;
  Edric Mailwright; Rosalind Edge; Rolf Tanager; Bram Keelson; Customs-reeve Helga Marr; Harbourmaster Teague Dunmore; Captain Orla
  Wavecrest; Osric Ashby; Edwin Hartwood; Dunstan Reel; Wendel Crane; Nell Cutter; Rowan Holloway (crier).
- **Towns and their people**: Vespar (Quill, Merrin, Pip, Adda, Old Cray, Brother Lune, Captain Rhea, Captain Ysolde, Piers
  Ashby); Mynoc, Mynoc Mine, Mynoc Vale (Brega, Hobb, Tollin, Sister Ewe, Bess Kettleby, Odo Harrow, Counsellor Imre Vane, Veteran
  Gorm Ashby, Sabine Coll, Marrok Dunn, Oswin Marl, Lark, Tobin, Gilda Stonecall; Redbell Forge, the Counting House, Wick & Wedge,
  the Quiet Ward, the Copper Kettle, Charter Hall, Petition House, the Iron Oath, the Weigh House, Deepdelvers' Hall, Beam & Measure,
  the Hollow Fiddle); Brackenwold (Ivo, Maeve, Fen, Ash, Old Rowan, Ranger-captain Hale, Dorn, Tam, Wenna, Wenna Thatcher);
  Moonglen (Sela, Magister Orrin, Nettle, Pell, Archivist Venn, Astronomer Iska, Sister Moira, Captain Hollis, Halden Vane);
  Saltmarsh Quay (Quaywarden Brann, Sister Maud, Mara, Dena, Odile, Harl, Master Vey, Pell, Sorrel, Gus, Wren, Hob Saltry; the Shore
  Beacon; the Brine Road Gate); Ashfen (Old Fenna, Crow, Mags); Southwatch (Teodric Dale).
- **Bards**: Merrow Quill, Elsbet Larkin, Sabeth Reedpipe, Quentin Fennick, Wynn Harrowgate.
- **Regions and wild places**: Westwood; Northern Ridge; Mynoc Vale; Moonglen downs; the Southern Reach; Mirefen; Greyspine; the
  Ashen Barrows; the Long Causeway; Cutpurse Hollow; Greywolf Den; Silkwood; Trollgate; Harpy Roost; Kragmaw Camp; Scalemire.
- **Dungeons and bosses**: the Sunken Bell (the Bellkeeper); Liar's Keep (the False King); Hollowdeep (the Hollow Mother); Gilt Maw
  (the Gilded Wyrm); Sorrowstone (the Lich of Sorrowstone, the Weeping Throne); Wyrmhold (the Crimson Tithe, the Red Altar, the
  Archdaemon).
- **Banners**: the Crown's Oath (Oathwatch); the Scarlet Pact (Vharra the Red; Scarlet Spire); the ranks in §5.
- **Ships**: the *Gilded Heron*; the *Saltwind*; the *Moon Barge*.
- **Customs**: Hearthwake ("warm hearth till dawn"; the Hearthwake star); Greenhand; "Light keep you"; "Seven shrines, seven
  summers".
- **Songs**: *The Ballad of the Crown and Stag*; *Lord Scottish and the Long Winter*; *The Miller of the Exchange Bridge*; *Two
  Ravens on the Castle Wall*; *The Ore Carter's Lament*; *Down the Cart Road*; *Twelve Picks and a Lantern*; *The River Bridge at
  Dawn*; *The Crescent Over the Water*; *A Lantern for the Tower*; *The Scholar Who Married the Sea*; *The Watch on the Southern
  Road*; *Barley in the Rain*; *The Heath at Midnight*; *The Oak and the Arrow*; *The Ferryman's Daughter*; *Bowstrings and Barley*.

**[P]** names this file adds: the Old Workings; the Free Age (heralds: the Toll Years); the Crowning; the Long Peace; the Long Winter
(from the song); the Winter Levy; the Swearing; the Greymantles; the drowned captain; the Ashfen code.

**[P]** names the story *The Winter Ledger* adds (`docs/lore/THE_WINTER_LEDGER.md`): Eustace Hewett, under-clerk of the Exchange;
Padrig Hewett, his brother; the second weighing.

**Never print**: any classic-UO realm, city, dungeon, faction, lord or virtue name; Brackenwold's former name; the `theme` values
in `FRONT_SITES`; "Felucca" or "Trammel" (say "there is no second, safe copy of the world").
