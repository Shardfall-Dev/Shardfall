# Guilds and guild wars online (MP-08c)

The old-school guild, online only (the single-player game has nobody to band with). Code: `server/src/world/guilds.ts` (rules,
state, the saved row), `World.guild` / `World.guildCharter` (`server/src/world/world.ts`), the page in `src/online.js` (the Guild
window `PANELS.guildhall`, the bank's guild charter, names over heads). Tests: `tests/server/unit/guilds.test.ts`.

## Decided

- **Owner, 2026-12-11** (UOR plan, `docs/design/UOR_AUDIT_AND_PLAN.md` §6, "everything else ok"): members of two guilds at war may
  fight inside guarded towns without the guards stepping in and without it counting as a crime; hurting anyone else is still a
  crime. Factions (two sides, one red) come later, not here.
- **Picked without the owner** (he was away; the standing rule "keep the UO spirit, take the recommended route"; each is one constant
  or one rule in `guilds.ts`, easy to change):
  - Founding costs **5,000 gold** (`GUILD.foundCost`, `P.GUILD_FOUND_COST`), paid at any **bank** counter, the bank's gold first,
    then the pack's. The classic deed cost about a dozen suits of plate; at our smiths' prices (plate 420) that is about 5,000.
  - The guild's **Charter Stone** is kept in the bank's registry: the classic guildstone stood in a house, and there are no houses
    yet. When housing lands (MP-08h) the guildmaster may place the stone in a guild house; nothing else changes.
  - Ranks: one **guildmaster**, **officers**, **members**. The master and officers invite; officers remove plain members, the master
    anyone; only the master grants titles, changes ranks, hands the guild over, writes the charter and deals with other guilds.
  - A guild holds at most 100 members; wars, alliances and waiting offers together at most 16. Invitations stand 30 s, offers 3 days.
  - **War needs both masters**: one declares, the other accepts (or declares back). **Either side ends a war or an alliance at once.**
    After a war ends the same two guilds wait 10 minutes before a new one (no flicker wars). Allies are only friends: an ally's
    wars are not yours (that came after the era).
  - **A war outlasts leaving it by two minutes** (`GUILD.linger`, the law's aggression window): a member who resigns or is removed,
    and two guilds that end their war (or a guild that ends), still count as at war for 120 s. So nobody can leave mid-fight and turn
    the other side's lawful blows, the kill or the loot into crimes, murder counts or a guard call (security review).
  - Diplomacy is paced: a master's declarations, answers, withdrawals and endings at most every 5 s; a refused declaration or
    offer waits 10 minutes before it may be made again to the same guild; a guild has at most 16 offers waiting on it, apart from
    the 16 wars, alliances and offers of its own, so others cannot fill its slots.
  - An invitation that stands is never replaced by another guild's; the invited page opens the Guild window only when no other
    window is open.
  - At most 500 guilds in a realm (`GUILD.maxGuilds`), which keeps the one saved row well under its 2 MB limit for the alpha (about
    15,000 members). Beyond that the registry moves to its own tables.
  - Abbreviations that could pass for staff (GM, MOD, DEV, …) are refused, and so are letters that draw as nothing.
  - A **Greenhand** may join a guild, but the Greenhand standing still forbids harm either way (`shared/greenhand.js`): an enemy
    who is a Greenhand cannot be fought, its name is not drawn orange, and it may not loot an enemy's fresh body either.
  - Veiled Identity and Borrowed Form hide the guild tag (as the classic incognito did); the law still knows who is at war.
  - The master resigning hands the guild to the senior officer (else the senior member); the last member out ends the guild. The
    founder cannot resign until the founding write has committed.

## Messages

- `counter { op: 'charter', at, name, abbr }` at a banker (refused on a server without the living world, and while the founder's
  last trade or theft is still being saved: those pair writes cannot carry the guilds row): a value command (retry key, confirmed after commit, put back if it
  throws). Journal row `counter.charter`, category **`guild_found`** (a sink of 5,000), detail `{ guild: { id, name, abbr } }`.
- `guild { op }`: `view`, `dir`, `invite { nid }`, `accept`, `decline`, `resign`, `remove { id }`, `rank { id, rank }` (`master`
  hands the guild over), `title { id, title }`, `charter { text }`, `show { on }`, and for the master `declare { g, k }`,
  `answer { g, k, yes }`, `withdraw { g, k }`, `end { g, k }` (`k` is `war` or `ally`). Shapes: `shared/protocol.js`.
- Members hear `combat { k: 'guild', g: view | null, msg? }` after each change and after the welcome; the invited character
  `combat { k: 'ginvite', from, name, guild, abbr, until }`; a `dir` asker `combat { k: 'gdir', list: [{ id, name, abbr, n }] }`
  (at most once a second); everyone in view `combat { k: 'gtag', t, g?, ga? }` when someone's guild or tag changes. A player's
  `actor.enter` carries `g` (guild id) and `ga` (abbreviation, unless hidden). Refusals: `combat { k: 'refused', what: 'guild' }`.
- The welcome's `authoritative.guild` says the server does guilds. No protocol version change (the rules hash changed with
  `shared/law.js`, so an older page is told to reload).

## The law

`shared/law.js` gained one hook, `atWar(a, v)`, which the server's realm law points at `Guilds.atWar`; the offline game leaves it
null. `lawfulAttack` is true when the attacker (or a pet's owner) and the victim are in guilds at war, so an attack makes no
criminal, a kill is no murder (nothing to report), and the guards, who answer only greys and reds, stay out of it. Looting an
enemy's body is no crime either (`lawLooted`; a Greenhand still waits, `bodyRefusal`). Criminals and murderers stay grey and red to everyone.

## Saving

The registry is the realm's living system **`guilds`** (`game.world_state`, one row per realm: guilds, members `{ id, name, rank,
title, show, at }`, relations, offers, recently ended wars), written with the world save every minute and at shutdown. A crash can
lose at most the last minute of membership changes, as with the other world rows.

A founding is atomic: the new guild is **pending** until the founder's item write commits, and that write carries the guilds row
(`Gateway.saveItems` asks `World.guildDue` and captures `guilds` with the items, as the ground is carried for a drop). A world save
never writes a pending guild, and a later world save cannot overwrite it because writes are snapshotted in queue order. So the
database has either the gold and no guild, or the guild and no gold, never one without the other. Restoring checks every field and
drops what is malformed (a member in two guilds, a duplicate name, an unknown rank), never inventing anything; two masters become
one, none gets the senior officer.

## Deleted characters

Deleting a character takes it off its guild's roll as resigning does (the senior officer, then the senior member, leads after a
master). A guild it was alone in is kept until the character is purged, so a restored character finds it again. The gateway tells the
world at once (`World.characterDeleted`); at start and after the hourly purge `guildSweep` (`server/src/app.ts`) does the same for
deletions the world missed.

## Still open

- Guild houses and placing the Charter Stone wait for housing (MP-08h).
- Factions (Crown's Oath and Scarlet Pact, working names) build on this later (UOR plan).
