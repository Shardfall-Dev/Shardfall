# The banner war: two sworn sides (design, UOR-8)

Status: **being built** (2026-12-12). Built: BW-01 to BW-08 with BW-08b traps (in review) and BW-10; BW-09 waits for riding; see §14. This is the contract the builders follow.

The banner war is Shardfall's version of the classic faction war that the original game added with Publish 8 (5 December 2000):
sworn sides, strongholds, ranks and kill points, a war currency, town standards to steal and turn, town offices, sworn gear and war
horses. It is copied rule by rule where the rule fits Anniabreen, under our own names and text. Nothing here uses the old factions'
names, lords, colours or words.

## 1. Owner decisions this rests on

- **Two sides, one red** (Asmax, 2026-12-11, word for word in `docs/STANDING_DECISIONS.md` "Two factions, one red"): "factions we
  do two like used to minax red etc". Working names: the **Crown's Oath** and the **Scarlet Pact**. Never the old faction names.
- **After guilds** (UOR plan §6, `docs/design/UOR_AUDIT_AND_PLAN.md` stage UOR-8): guilds and guild wars are on `main` since v0.254
  (`docs/server/GUILDS.md`); the banner war builds on them.
- **A Greenhand cannot join** until they renounce Greenhand (UOR plan §6, item 3; `docs/design/GREENHAND.md`).
- **Keep the UO spirit; take the recommended route** on tricky questions (standing rule). Every "Recommended" answer in §15 is the
  one taken; the owner may change any of them later, and each is one constant or one rule.
- Full loot, the PvP law (`docs/design/PVP_LAW.md`), the logout linger (`docs/server/LOGOUT.md`) and guarded towns stay as they are.
  The banner war adds one more lawful kind of fight; it does not change the law for anyone else.

## 2. The two sides

| | **Crown's Oath** | **Scarlet Pact** |
| --- | --- | --- |
| Patron | **Lord Scottish**, King of Anniabreen (exact name) | **Vharra the Red**, a sorceress who swore the old free towns to a blood pact (working name) |
| Colours | royal blue and gold | scarlet and black |
| Tag over the head | `[Oath]` | `[Pact]` |
| Stronghold | **Oathwatch**, a royal hill fort in the wilds (§6) | **Scarlet Spire**, a ruined tower fort in the wilds (§6) |
| Who may swear | anyone who is not a murderer (a red may come in only with a whole guild, §3) | anyone, murderers included |
| Flavour | law, the King's peace, the old roads | ambition, blood oaths, the dark arts |

The Pact is "the red side": its colour is red and it takes murderers, as the old dark side did. Being in the Pact does **not** make a
character red: notoriety still comes only from the PvP law.

## 3. Swearing and leaving

Copied from Publish 8 unless marked.

- **Where.** At the side's **banner stone** inside its stronghold: use the stone, choose *Swear*. The stone also shows the side's
  ranks, standards held, commander, treasury and (for members) the election.
- **One sworn character per account.** An account may have only one character sworn to any side. (Classic rule; it is also the first
  anti-alt rule, §11.)
- **No Greenhands.** A Greenhand is refused with a line telling them how to renounce. An account whose standing is Greenhand cannot
  swear any character (online the standing belongs to the account).
- **Murderers.** The Pact takes murderers. The Oath refuses a red who comes alone; a red in a guild that the master swears to the Oath
  comes in with the guild (the classic dark-side and lawful-side split, our way).
- **Guilds swear whole.** If a character is in a guild, only the **guildmaster** can swear, and swears the **whole guild**. Before it
  is done the master sees who cannot come (Greenhands; anyone with another character of their account already sworn) and confirms:
  those members are removed from the guild, as in the classic rule. A character in a guild cannot swear alone, and a sworn guild
  cannot invite a Greenhand or a character whose account is sworn elsewhere. A character sworn alone who joins a guild must be in a
  guild of the same side or of none; joining a no-side guild while sworn is refused (leave the side first).
- **Guild relations.** Two guilds of the same side may still be at war with each other (guild wars stay as they are). A guild may
  not ally with a guild sworn to the other side.
- **Balance.** Once the two sides together have **30** sworn characters, a character (or guild) may not swear to the larger side if it
  would then be more than **1.5 times** the smaller. The stone says which side is open. (Classic: from 200 members, at most three
  times the smallest, across four sides. With two sides and an alpha population the gap must be tighter: §15 Q5.)
- **Leaving.** *Resign* at the stone (any stone of your side; the guildmaster resigns the whole guild). The character **stays sworn
  for 7 days**: still an enemy, still attackable, but it cannot vote, hold office, buy or imbue. It leaves at its next entry to the
  world after the 7 days. A member of a sworn guild cannot resign alone; it must leave the guild first, and then it is no longer
  sworn after the same 7 days.
- **Rejoining.** A character that left may not swear again for **7 days** after it left (ours; the classic page sets no wait, but
  without one a character could hop between sides to dodge a fight or farm points).
- **Deleting** a sworn character is refused while it is sworn or in its 7 days (the same rule the vendor follow-up uses for hired
  vendors): no escaping the war by deletion and re-creation.

## 4. Who may fight whom (law exceptions)

Two characters are **enemies** when one is sworn to the Oath and the other to the Pact, including the 7-day resign window.

- **Lawful both ways.** An attack on an enemy is no crime, makes nobody grey, and killing an enemy is **no murder** (nothing to
  report). Looting an enemy's body is no crime at any time. It is the same hook the guild wars use: `SF_LAW.atWar(a, v)` answers true
  for enemies (`shared/law.js`), so the rest of the law needs no change. A pet or summon of an enemy is an enemy's pet.
- **Guards stay out.** The town watch answers only grey and red characters (as for guild wars, owner 2026-12-11). A fight between
  enemies in a guarded town brings no guard, and "Guards!" does nothing against an enemy who is blue. A **red** Pact member is still
  red to everyone: guards still go for it on sight, sworn or not.
- **Everyone else is untouched.** Hurting an unsworn blue character, a Greenhand, or a member of your own side is a crime exactly as
  today (and killing them is murder). Area spells, walls, flasks and traps follow the law per victim, as in PvP law part 3b.
- **Greenhands are never in it.** They cannot swear, and nothing about a sworn character makes them fair game for a Greenhand or
  the other way round.
- **Seeing an enemy.** An enemy's name is drawn **orange** (as a guild-war enemy is) with the side's tag after the guild tag. Veiled
  Identity and Borrowed Form hide the tag from strangers but the law still knows (as for guilds). A **standard carrier** cannot hide
  it (§7).
- **Logging out.** An enemy who lingers after logout (5 minutes) is attackable by enemies under the same rule. A sworn character's
  instant-leave at an inn or own camp works as today.

## 5. Kill points, ranks, titles

Copied from Publish 8.

- A sworn character has **kill points** (KP), starting at 0.
- **Killing an enemy** (dealing the killing blow, or the most damage when a creature or field ends it) moves **10 %** of the victim's
  KP to the killer, rounded down, and at least 1 when the victim has 1 to 19.
- **Deficit.** A victim at 0 goes into deficit by 1 point per death, at most 6. Killing a victim in deficit gives the killer **1**
  point; killing one at the 6 cap gives **nothing**. (The cap is the classic brake on farming a fresh or friendly character.)
- **Own side.** Killing a member of your own side gives no points and is judged by the normal law (usually murder).
- **Atrophy.** KP above 10 decay by 1 % a day of real time (at least 1 point), so standing must be kept by fighting. (The classic page
  is self-contradictory here; ours is the gentle reading. §15 Q6.)
- **Transfer.** Once a day a character with 10 or more KP may give 5 to a member of its side, who receives 4 (classic).
- **Ranks 1–10** by place in the side's list, by percentage of the side's members (classic bands): 1–3 below the 40th percentile,
  4–6 from 50th to 79th, 7–8 80th–94th, 9 95th–99th, 10 the top 1 %. (Classic leaves 40–49 % unstated; here it is rank 3.)
- **Titles** are our own, shown on the paperdoll and, if the player chooses, under the name:

| Rank | Crown's Oath | Scarlet Pact |
| --- | --- | --- |
| 1 | Oathsworn | Bloodsworn |
| 2 | Shieldbearer | Cutthroat |
| 3 | Man-at-Arms | Reaver |
| 4 | Sergeant | Blade of the Pact |
| 5 | Banneret | Scarlet Hand |
| 6 | Knight of the Oath | Bloodcaller |
| 7 | Knight-Captain | Pactmaster |
| 8 | Marshal | Crimson Lord |
| 9 | Lord Marshal | Scarlet Hierarch |
| 10 | Champion of the Crown | Vharra's Chosen |

"Man-at-Arms" reads "Woman-at-Arms" for a female character; every other title is the same for all.

## 6. Strongholds and the towns that can be held

### Strongholds

- Two new walled forts, **Oathwatch** and **Scarlet Spire**, in the wild land, each at least 350 m from Abeerdoom's gates (outside the
  starter grounds, `WILDS_STARTER`), roughly as far from the four banner towns as each other, and away from roads' bridges and the
  dungeon entrances. Exact sites are picked by the builder of BW-02 and shown to the owner on the world map.
- They are placed from **their own seeded stream after the rest of the world** (as new dungeons are), so no older spawner or prop
  moves, and `tools/export-world.py` is re-run. New land gets its wilds in the same PR (living wilds rule).
- Each holds: the banner stone, the side's **standard plinth** (where stolen standards are turned, §7), a healer who restores the
  side's members (the Pact's also restores murderers: the first place a red can be restored, foreshadowing the lawless haven), a
  quartermaster (sworn gear and traps, §9), and a stable hand for war horses (after mounts).
- **Not guarded by the town watch.** A stronghold is defended by its players and by the side's hired guards (§8). Enemies may walk in.
- Art: built from the existing kit (`kitBuilding`, castle stone v2, crypt-v1 for the Spire) on day one; a Blender pass on the owner's
  PC later if wanted. **No Ludo spend.**

### Towns with a standard

Four towns each have one **town standard** on a stone pedestal in the town square: **Mynoc**, **Vespar**, **Brackenwold** (now Skara
Bryn; renamed by PR #387) and **Moonglen**.

- The towns keep their ids (`mynoc`, `vespar`, `skara`, `moonglen`), so a later rename of a town's shown name changes nothing here.
- **Abeerdoom is never held.** It is the King's capital, every new character's start and full of Greenhands; it has no standard.
- **The old starter island (Saltmarsh Quay, Ashfen)** has no standard: it is kept for the owner's future lawless haven.
- A town's guards, shops, banker and healer serve everyone as now, whoever holds it. Holding a town changes what §8 says, nothing more.

## 7. Standards: steal, carry, turn, hold

The classic town sigil, as a **standard** (a furled banner on a pole).

1. **Stealing.** A sworn character with **80.0 Stealing** may steal a town's standard from its pedestal (one `thief { op: 'steal' }`
   at the pedestal; the same skill check as stealing from a character). It works on a standard held by the other side or by nobody,
   and on one's own side's standard only to rescue it from a stronghold plinth. A failed attempt is a caught theft: the thief is
   revealed and the town is told.
2. **Carrying.** The standard is **not an item**: it is a state on the carrier, saved in the war row (§12), shown as the banner over
   the carrier's shoulder and a purple glow on the name. The carrier **cannot**: recall, gate, blink, use a rune, hide, use stealth,
   Veiled Identity, Borrowed Form, ride a ship or a beast, trade it, bank it or drop it. Everyone in view sees "X carries the standard
   of Mynoc!" and the town's townsfolk cry it.
3. **Time.** The carrier has **1 hour** to bring it to their side's stronghold plinth, or it goes back where it came from (its
   pedestal, or the plinth it was taken off). **Leaving the world or the server restarting sends it back** the same way; a dropped
   connection first lingers 5 minutes with the standard on the body (the logout rule), attackable, and a bearer who left the world
   may not take a standard for 10 minutes. A bearer cannot go under a roof (a house puts it out) or take the stuck journey.
4. **Death.** A carrier who dies drops the standard where it falls. Any sworn character may pick it up from the ground (no skill),
   and the 1-hour clock keeps running.
5. **Turning.** On the plinth the standard turns for **24 hours** of real time. If it is stolen off the plinth and the side that was
   turning it gets it back onto its own plinth within **15 minutes**, the count carries on; any other move starts it again (classic
   grace; BW-06's security review showed the looser reading would hand a thief the whole day, so this is the reading taken).
6. **Bringing it home.** A turned standard must be carried back to **its own town's pedestal within 1 hour** (same carry rules) or it
   returns to the plinth. On the pedestal the town is **held** by that side.
7. **Holding.** A held town stays held at least **3 days**; until then its standard cannot be stolen.
8. A side that holds a town earns **10,000 marks** into its treasury on capture (§9).

Every step speaks over the realm: a short journal line to every sworn character ("The standard of Vespar has been taken toward
Scarlet Spire."), never a chat window.

## 8. Town offices

Copied in a smaller form; elections and appointments are on the banner stone.

- **Commander**: one per side, elected weekly by members of rank 6 and up. Candidates (at most 10) stand for 24 hours, then voting
  runs 24 hours, one vote each. The commander sets the side's tithe (0–100 % of marks earned, in 10 % steps, once a day), spends the
  treasury, removes the side's traps without a check, and sends a side-wide journal line at most once an hour.
- **Sheriff** (per held town, appointed by the commander): hires the side's **guards** for that town from the treasury, at most 10 of
  each kind. Hired guards stand at posts in the town and fight **enemies of their side** seen near the standard and the bank; they
  ignore everyone else (the town watch still handles greys and reds). They are ordinary existing human NPCs dressed in the side's
  colours from `SF.WARDROBE`: no new creature art. An enemy who has just arrived has two minutes' grace from them, which ends the
  moment it strikes one.
- **Steward** (per held town, appointed by the commander): sets the town's **tax** on its shopkeepers' sell prices, from **−25 % to
  +50 %** in steps of 25 % (classic: one third to three times), changed at most every 12 hours. The difference goes into the side's
  treasury and is journaled. The shop purse rule (D-03) is untouched: purses still pay players only what they hold.
- Offices end when the town is lost, when the holder resigns from the side or leaves its 7 days.

## 9. Rewards: marks, sworn gear, traps, horses

- **War marks** (the classic silver, our own name): 40 marks per kill point taken from an enemy (none from a victim in deficit), and
  a few from the side's foes among creatures if the owner wants it later (not in the first build). Marks belong to the character,
  cannot be traded or banked, and are spent only at the quartermaster. Earning is subject to the tithe (§8).
- **Sworn gear.** At the quartermaster, in a town the side holds or the stronghold, any existing weapon, armour or clothing piece can
  be **sworn** for marks (metal armour and weapons 1,000, leather 750, clothing 200, a spell scroll 500). Sworn gear is recoloured to
  the side's colours through the **recolour masks** (`docs/art/ARMOR_BIBLE.md`: no new art), cannot be stolen, and **stays with its
  owner at death** for **21 days**, then the oath fades and it is ordinary again. Only the side's members can wear it. How many pieces
  a character may wear: rank 1–3: 4, 4–6: 5, 7–8: 6, 9: 7, 10: 8, commander 9. This is a deliberate hole in full loot, as in the
  classic game; the cap keeps it small.
- **Traps** (Tinkering 90; at most 15 per side): saw and spike traps in held towns, gas in strongholds, explosion in any of the side's
  places; they hurt only enemies; Remove Trap disarms them. Costs in marks and ingots as the classic table; the potions are our own.
- **War horses** (after mounts, UOR plan stage UOR-5): rank 2 or higher, 500 marks, in the side's colours, cannot be
  ridden by the other side. No riding art exists yet, so this row waits for the riding renders on the owner's PC.
- **Titles** (§5) and a banner over the guild charter for guilds that hold a town.

## 10. The penalty for falling to an enemy

Copied: a sworn character **killed by an enemy** (an enemy's blow, pet, spell, field, flask or trap) loses **one third of every
skill for 20 minutes** ("war-weary"). The same happens on death by its own hand (suicide by flask or field). It does not happen
on death to creatures, unsworn players or its own side. Stats are untouched (classic: skills only). The 20 minutes are real time and
**saved** with the character (an end time), so logging out does not clear it. It does not stack with the murderer's restoration
penalty: the larger of the two applies.

## 11. Against alt-farming

- **One sworn character per account** (§3), and the account lock holds through the 7-day resign.
- **Address rule.** Kills between two characters whose sessions came from the same network address within the last 24 hours give
  no points and no marks. Addresses are kept only as an HMAC under `BANNER_ADDR_SECRET` (IPv6 by its /64), never in the clear and
  never sent to a page; without the secret the key is random per server start. Such kills go in the economy journal as
  `banner.farm` for a Game Master. Every void kill gets the same line, so nobody learns that two players share a home.
- **Repeat victims.** A victim gives points to the same killer (by account) at most once every **3 hours** (the classic "silver
  given" list, five entries, three hours).
- **Deficit cap** (§5) makes a fresh or empty character worthless to farm.
- **Real fight.** A kill counts only if the killer's side did at least half the victim's damage in the last 2 minutes, and the victim
  was in the world for 2 minutes before (no kill-on-login trading). Harm from the victim's own side or its own hand, and poison (no
  known hand), count neither way, so a friend cannot spoil the share.
- **No early hop.** The 7-day resign and 7-day rejoin waits (§3).
- **Treasury and marks** go in the economy journal (`game.econ_journal`), so a GM sees every source and sink.

## 12. Online model and saved state

Online only: the single-player game has nobody to war with. The offline world still shows the two strongholds and the four town
pedestals (so the world map and the export match), with the banner stone saying "The banner war is fought online."

- **Core rules**: `shared/banner.js` (`SF_BANNER`), pure and shared like `shared/law.js`: sides, ranks from a list, KP transfer and
  deficit, title table, balance check, gear caps, timers. Unit-tested on its own.
- **Server**: `server/src/world/banner.ts`, one more guarded tick system (`World.guard`), and a hook in the law (`atWar` answers true
  for enemies as well as guild-war foes).
- **Saved state**: the realm's living system **`banner`** in `game.world_state` (one row per realm, as `guilds`): sides, members
  `{ id, account, side, kp, deficit, rank, resignAt, leftAt, gearCount }`, guild enlistments, the four standards
  `{ town, holder, state: home|carried|plinth|ground|returning, carrier?, at, since, heldUntil }`, offices, election, treasury, traps,
  the anti-farm lists. Written with the world save every minute and **at once** on a capture, a swearing, a resign, and a treasury
  spend (a value command: retry key, confirmed after commit). A crash loses at most a minute of KP; a standard in hand at a restart
  goes home (§7.3).
- **On the character** (`game.characters`): `marks`, `warWeary` (end time), sworn-gear flags on the item rows (`sworn: { side, until }`).
  A new migration adds the columns; old characters load with none.
- **Messages** (shapes in `shared/protocol.js` when built): `banner { op: 'view' | 'swear' | 'resign' | 'enlist' | 'vote' |
  'stand' | 'appoint' | 'tithe' | 'tax' | 'hire' | 'give' }`, `thief { op: 'steal', standard }`, quartermaster through `counter`.
  Players hear `combat { k: 'banner', ... }`; `actor.enter` gains `bs` (side) beside `g`/`ga`.
- **Saves.** No change to the offline save format. Online, the migration and the row follow the save-format rule (version bump,
  migration, backup, test).
- **Critical system.** It touches loot (sworn gear kept at death), the law and currency: architect review of this contract, Opus
  build, independent security review (shardfall-security) and QA, as CLAUDE.md requires.

## 13. What it is not

- No pressed abilities, cooldown bars or talent trees (weapon system rule). No chat window: all speech is overhead or journal lines.
- No new creatures: guards and quartermasters are existing human NPCs dressed by the wardrobe.
- No change to Greenhand, full loot for the unsworn, murder for everyone else, or the logout rule.
- No Abeerdoom capture, no capture of the old starter island.

## 14. Build rows

One row per PR, in order. Sizes: S about a session, M a few, L a week of sessions.

| Row | What | Size | Model | Needs |
| --- | --- | --- | --- | --- |
| BW-01 ✅ | `shared/banner.js` core + unit tests (sides, ranks, KP, deficit, balance, caps, timers); this doc as contract | S | Opus medium | — |
| BW-02 ✅ | Strongholds and town pedestals in the world (own seeded stream, kit art, wilds around them, map labels, export, world-smoke test) | M | Opus medium | owner sees sites on the map |
| BW-03 ✅ | Swearing and leaving online: banner stone, account lock, Greenhand and red rules, guild enlist with removal list, balance, 7-day waits, delete refusal, tags, `banner` row + migration | M | Opus medium | guilds (done) |
| BW-04 ✅ | Law and penalty: enemies lawful via `atWar`, orange names, guards stay out, war-weary 33 %/20 min saved | M | Opus medium | BW-03 |
| BW-05 ✅ | Kill points, deficit, atrophy, transfer, ranks, titles, marks, anti-farm (address, repeat, real-fight) | M | Opus medium | BW-04 |
| BW-06 ✅ | Standards: steal (Stealing 80), carry rules, 1 h / 24 h / 15 min / 3 days, death drop, restart return, realm journal lines | L | Opus medium | BW-05 |
| BW-07 ✅ | Offices: commander election, sheriff hires side guards, steward tax, treasury in the economy journal | L | Opus medium | BW-06 |
| BW-08 ✅ (traps: BW-08b ✅) | Quartermaster: sworn gear (recolour masks, kept at death 21 days, wear caps), traps | M | Opus medium + Sonnet UI | BW-05 |
| BW-09 | War horses | S | Sonnet | mounts (riding renders on the owner's PC) |
| BW-10 ✅ (registry soak; `tests/e2e/war_flow.py` plays both sides in real browsers, #734) | Security review, QA soak (two-side bot war), wiki pages, `docs/server/MP_BACKLOG.md` rows | M | security + QA agents, Sonnet docs | BW-01..08 |

Built in step 2 (vNEXT, `src/banner.js`): **Oathwatch** at (1144, 604), between Brackenwold and Mynoc, 642 m from Abeerdoom's nearest
gate, and **Scarlet Spire** at (1584, 990), by the southern shore south-west of Vespar, 953 m out. Both 27 × 27 m behind castle-stone
walls with a south gate, placed last of all (after the storeys) so no tile, spawner or prop of the older world moves, where no spawner's
centre falls inside the walls. Each has its banner stone and standard plinth; the four town pedestals stand 4 to 5 m from their shrines.
The healer, quartermaster and stable hand wait for the rows that give them work (BW-07, BW-08, BW-09). War-weary keeps each skill's full
value (`wf`) and end (`wu`) in the skill's own record, so the penalty is saved in the same write as the skills; it also falls on a
character that dies to anything while an enemy harmed it within the law's aggression window (2 minutes), so poison or a creature cannot
take the last blow to dodge it; skills learned while weary pay for the skill cap first when it ends.

Built in step 3 (vNEXT): kill points, deficit, atrophy, gifts, ranks and titles, war marks (kept in the member's record of the
`banner` row, version 2: they go when the oath runs out, as the classic silver did, so no `game.characters` migration was needed;
BW-08 spends them) and the anti-farm rules; the four standards as states in the same row with each side's treasury (capture marks;
BW-07 spends it). Journal rows (gold 0): `banner.marks`, `banner.gift`, `banner.capture`, `banner.farm`. The Stealing check for a
standard runs from 50 to 110 (80.0 skill: about half). A failed theft reveals the thief and is told to the realm's sworn; it is no
crime. Ships and mounts are not on `main` yet: their builders must refuse a bearer with `World.standardBound(id)`.

Built in step 4 (vNEXT): offices, the quartermaster and the healer, row version 3 (`server/src/world/banner.ts`). Choices taken where
this contract was loose or a review asked (each one constant in `SF_BANNER.CFG`):
- **Who votes.** Rank 6 and up stand and vote. While fewer than 3 of a side are rank 6+ (every alpha side), every member sworn at least
  **3 days** may; one vote per household (the address rule); a vote counts at the close only if its voter still may. Ties, and an
  election nobody voted in, go to the candidate with more kill points. Nobody stood: the stone asks again a day later. The term is a
  week from one result to the next; the commander stays until a successor wins, and leaves the office on resigning.
- **Where.** The side's business (election, tithe, proclamation) at its banner stone; a held town's own offices at its stone or at
  that town's standard; the quartermaster at either.
- **Hired guards** (sheriff or commander): at most **4** per town (§8 left the number open), 1,000 marks each from the treasury and
  250 a day upkeep (unpaid ones go home), one change an hour. They stand round the standard and fight only enemies of the side within
  12 m of it (let go about 24 m out), not one fresh into the world, and nothing else; the town watch is unchanged. A capture sends the
  old holder's guards home and clears the town's offices. As the classic sides' guards, they can be slain, but only by the side's
  sworn enemies (250 hit points, healing 1 a second when not fighting): a slain guard leaves no body and gives no kill points and no
  marks; the town has one fewer, and the next is a new hire from the treasury (journal `banner.guard_slain`; the side is told).
- **Tax** (steward or commander, every 12 h): the buyer pays the shop's price plus the tax, rounded down; a positive tax goes into the
  side's treasury as marks (the gold leaves the economy), a discount comes out of the treasury and is not given when it cannot pay. The
  shop's purse takes only what the buyer paid of the shop's own price. Journal `banner.tax`.
- **Tithe** (commander, once a day, 0–100 % in tens): that share of every mark a member earns goes into the treasury (`banner.marks`
  detail `tithe`).
- **Proclamation**: one line of at most 120 characters, cleaned, once an hour, to every sworn member of the side in the world (the
  journal, never a chat window); a member who ignores the commander does not hear it; journaled `banner.proclaim`.
- **Sworn gear**: `it.sworn = { side, by, until }` and the side's first colour as the piece's `dye`. Kept at death only by the character
  it was sworn for, while sworn to that side; cannot be stolen or dyed; tradable (only the side can wear it); swearing a piece already
  worn is refused past the rank cap; renewing a sworn piece costs the same. When the 21 days end the mark and the colour go at the
  owner's next entry. Scrolls are not sworn (the classic 500-mark scroll has no use here yet).
- **Healer**: the side's healer stands at its banner stone and restores the side's ghosts there (reach 3); the Oath's refuses a
  murderer, the Pact's restores one (the murderer's restoration penalty still applies). No new NPC art: the stone is the healer's place.
- **Traps (BW-08b)**: kinds and numbers in `SF_BANNER.TRAPS` (saw 1,000 marks + 10 iron, town, 20–35; spike 750 + 8, town, 15–25; gas
  1,000 + 2 + a greater poison, stronghold, poison tier 2 to every enemy within 2 m; explosion 1,500 + 4 + a cinder flask, either
  place, 25–40 to every enemy within 2.5 m). Set where the tinker stands (`banner { op: 'trap', kind }`, Tinkering 90, sworn and not
  leaving): within 24 m of a standard the side holds, or 20 m of its own stone; 3 m apart, not on the stone or pedestal; 15 a side.
  It springs when an enemy steps within 0.9 m (only sworn enemies: the setter's side and the unsworn walk over it). Its side always
  sees it; an enemy sees it within Detecting Hidden / 25 m (none below 50) and may disarm it from 1.5 m with Remove Trap 80 (50 %,
  rising to 95 % at 100; a slip sets it off on him); the setter or the commander takes one up (`disarm { trap }`). Setting is a
  value command and atomic like sworn gear: the marks and the new trap are held until the setter's own item write (which takes the
  iron and the potion) carries the banner row. Saved in the row (version 4). Each character is sent what it sees
  (`combat { k: 'btraps', list }`); the page draws them and offers a Side traps window from the stone, the standard, or beside a trap.
- **Spells on hired guards**: as with a blade, only the side's sworn enemies harm them. Damage spells aimed at a guard (bolts,
  Mindburst, Delayed Explosion, an area anchored on him) land as on a character (his own Resisting Spells); areas, cinder flasks and
  fire fields reach every guard of an enemy side inside them. Poisons, hexes, binds and mana spells do nothing to a guard and stay held.
- **Not yet**: war horses (BW-09, waits for riding), quartermaster and healer as standing figures (art), and a live
  network bot soak (waits for the bot population, PR #372).
- **Swearing is atomic**: the marks it costs are held (`Banner.hold`) until the character's own item write, which carries the banner
  row with the sworn piece in one transaction (as a guild's founding gold and row); every other save writes the marks as they were.
  A crash before that commit keeps neither, after it both. A trade waits while marks are held. Conservation case in
  `tests/server/conservation.test.ts`.

Step 1 notes:  Two deviations, both one rule: a resign window that
runs out while the character is in the world ends then (the law still treats it as sworn for 2 minutes), not at its next entry; and the
`banner` row is written at once after an oath or a resignation by an extra world save, not inside the character's own write.

## 15. Open questions and the answers taken

Each recommended answer is taken now (standing rule); the owner may overrule any.

1. **Names.** Keep Crown's Oath and Scarlet Pact, and call the Pact's patron Vharra the Red? **Recommended: yes.** Both are original;
   the Oath under Lord Scottish ties the war to the capital.
2. **Which towns.** Four standards (Mynoc, Vespar, Brackenwold, Moonglen); never Abeerdoom; not the old starter island. **Taken.**
3. **Stronghold sites.** New forts in the wild land, outside the starter grounds, picked in BW-02 and shown to the owner. **Taken.**
4. **Timers.** Classic: resign 7 days, standard 1 h carry, 24 h turning, 3 days held. **Recommended: classic**, constants in
   `SF_BANNER`. (Shorter turning, for example 8 h, if the alpha population is too small to defend 24 h.)
5. **Balance.** 1.5× once 30 are sworn, not the classic 3× from 200. **Recommended: 1.5× / 30**, because two sides tip faster than four.
6. **Atrophy.** The classic page gives two readings. **Recommended: 1 % a day above 10 KP**, the gentler one.
7. **Reds.** The Pact takes murderers; the Oath only through a guild. **Recommended: yes**, it is what made the red side red.
   (The classic one-time "reprieve" for reds who joined is left out: it was a launch offer.)
8. **Sworn gear kept at death.** A capped hole in full loot, as in the classic game. **Recommended: yes**, 21 days, rank caps.
9. **Tax range.** −25 % to +50 % instead of one third to three times. **Recommended: narrower**, so a held town cannot wreck the living
   market or the shop purses.
10. **Greenhand guild members** are removed when the master swears the guild (classic), after the master sees the list. **Taken.**
11. **Currency name.** "War marks". **Taken.**
12. **Offline.** Online only; the offline world shows the places. **Taken.**
13. **Faction creatures** (the classic gave silver for certain monsters). **Recommended: not in the first build.**

## Sources

- uo.com, Publish 8 (5 December 2000), the faction system: <https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/2000-2/2000-publish-08-5th-december/>
  (joining, one per account, young accounts refused, guild joining, load balancing, 7-day resign, kill points and deficit, ranks,
  silver, sigil timers and carrier rules, town offices, 33 % skill loss for 20 minutes, traps, faction items and caps, horses). The
  numbers here come from that page; nothing copies its wording.
- Repo: `docs/design/UOR_AUDIT_AND_PLAN.md` (UOR-8), `docs/STANDING_DECISIONS.md`, `docs/server/GUILDS.md`, `docs/design/PVP_LAW.md`,
  `docs/design/GREENHAND.md`, `docs/server/THEFT.md`, `docs/server/LOGOUT.md`, `docs/server/SHOP_PURSES.md`.
