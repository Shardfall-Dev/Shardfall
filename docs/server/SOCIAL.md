# Social features online (Stage 08)

Backlog row MP-08-* in [MP_BACKLOG.md](MP_BACKLOG.md). One slice per PR. Speech itself is the classic overhead line
(`shared/chat.js`, `say`): no chat window, heard within `CHAT.RANGE` tiles, cleaned and rate limited by the server.

## MP-08a — Ignoring another player's speech (done)

- **Message.** `ignore { op: 'add' | 'remove', id }`, `id` the other character's id (presence and `actor.enter` carry it). No
  protocol version change; the release rules hash keeps older pages out. Answered with
  `combat { k: 'ignore', list, msg }`; refused with `combat { k: 'refused', what: 'ignore', reason }`.
- **Rules** (`server/src/world/ignore.ts`). Only a character in your realm right now can be added (the presence list every
  page in the realm already has); anyone on the list can be taken off, online or not. Not yourself. At most
  `P.IGNORE_MAX` (100) entries; a second add of the same character changes nothing. An entry is `{ id, name }`: the name is
  the character's own name, the one the presence list shows everyone, never a borrowed one (Veiled Identity), so the list
  reveals nothing a page could not already see.
- **Effect.** The gateway does not send the ignored character's overhead speech to you (`Gateway.say`), whatever name or
  shape the speaker wears. Everyone else hears it as before. It is one way: you still speak to them. The ignored character
  is never told.
- **Saved.** `game.characters.ignores` (jsonb array, migration `20261206090000_character_ignores.sql`, additive, default
  `[]`), written with the position save like the hotbar; given back as `character.ignores` in the welcome. Back in the
  world before the write, the live list wins.
- **Page.** Choose another player, press ⋯ in the target frame: **Ignore** or **Hear again** (an *Ignored* chip shows while
  ignored). Options → *Ignored players* lists everyone on the list with **Hear again**. `chatHear` also drops a line from
  someone on the list, should one arrive.
- **Tests.** `tests/server/unit/ignore.test.ts` (rules and protocol), `tests/server/realtime.test.ts` "ignore: …" (over the
  real gateway: not heard by the ignorer, heard by others, refusals, saved on sign-out, back in the welcome, removed).

## MP-08b — Parties (done)

The old-school party, decided without the owner by the standing rule "keep the UO spirit, take the recommended route" (owner
away 2026-12-11; easy to change: the rules are in one file). Parties have no offline counterpart: the single-player game has
nobody to party with.

- **Message.** `party { op: 'invite', nid }` (another character in view), `{ op: 'accept' }`, `{ op: 'decline' }`,
  `{ op: 'leave' }`, `{ op: 'remove', id }` (leader only; `id` a member's character id), `{ op: 'loot', on }`. No protocol
  version change; the release rules hash keeps older pages out; the welcome's `authoritative.party` says the server does it.
  The invited character hears `combat { k: 'pinvite', from, name, until, msg }`; every member hears `combat { k: 'party', id,
  leader, members: [{ id, nid, name, loot }], msg? }` after each change (`members: []` once you are out), and every 2 s
  `combat { k: 'pstat', m: [[nid, hp %, x, y, ghost]] }` for the other members in its realm. Refusals:
  `combat { k: 'refused', what: 'party', reason }`.
- **Rules** (`server/src/world/party.ts`, `World.party`). Inviting someone with no party makes you the leader of a new party
  once they accept; in a party only the leader invites. At most `P.PARTY_MAX` (10) members. Nobody already in a party can be
  invited. An invitation stands 30 s (`PARTY.inviteFor`), one per invited character (a newer one replaces it), and a character
  invites at most every 2 s. When the leader leaves, the longest-standing member who is in the world leads (one whose place is only kept, when nobody else is left); a party left with one member ends. An invitation
  from someone the invited player ignores (MP-08a) goes nowhere and nobody is told.
- **Shared kills** (2026-12-26, [../design/QUEST_DIFFICULTY.md](../design/QUEST_DIFFICULTY.md)). A member's killing blow counts for every living member
  within `PARTY.questNear` (20 m) of them, for the Winter Ledger's dungeon steps only (`PARTY_KILL`, `quests.ts`). Work that asks for your
  own weapon, board hunts, deeds and loot are not shared.
- **Greenhands and outlaws** (owner 2026-12-17; GP-03 of the 2026-12-17 gameplay audit). No invitation or acceptance between a
  Greenhand and a grey or red. When a member of a party turns grey or red, the party step (every 2 s) takes the party's
  Greenhands out (`greenhandsToDrop`, `World.partyLaw`; they hear `PARTY_LINES.greenhandLeft`, the others the usual leave line;
  stat `partyLawDrops`). Their standing is never touched. Until then `World.partyLoot` already refuses party looting between a
  Greenhand and a grey or red, either way. A party of veterans keeps its grey members (the law's own rules apply).
- **Effects.** Members see each other's health and place (the Party window, green dots on the minimap). A member who switches
  on *Let my party loot my body* (`loot`, off by default) may be looted by any other member without the loot-rights crime
  (`World.partyLoot` in `lawLooted`; a Greenhand may then take too, since it is no crime). Nothing else changes: an attack on a
  member is judged by the law like any other, beneficial spells already need no party, and there is **no party chat**: speech
  stays overhead (no chat window, standing decision).
- **Not saved.** A party lives in the world process: a character that leaves the world (after the logout linger, D-05) leaves
  its party; a server restart ends every party.
- **A dropped line keeps its place** (2026-12-30, from the playtest `docs/qa/2026-12-29-phone-pad-party.md`). A member whose
  connection dropped or whose page reloaded keeps its place for `PARTY.keepFor` (5 minutes from the drop), also when its body has
  already left the world (a Greenhand's does after 10 seconds). The others hear it, and the Party window shows *lost the connection,
  place kept*. A leader still leads; anyone may leave, and a leader may remove the missing member. Meanwhile nobody may loot by party
  right what is theirs. Leaving the world on purpose from a safe place leaves the party at once, as before. A kept place ends at once when its
  character is deleted.
- **Page.** Another player's target frame ⋯ offers **Invite to party** (or **Remove from party** for the leader, with a *Party*
  chip on members); an invitation opens the **Party** window with Accept / Decline; your own target frame has **Party** while
  you are in one. The window lists members (★ the leader, health, distance or *far away*), the loot switch and Leave party.
- **Tests.** `tests/server/unit/party.test.ts` (rules, protocol, status, ignore, leaving the world, loot rights),
  `tests/server/trade.test.ts` "party: …" (over the real gateway).

## MP-08d — Help menu, player reports and the GM help queue (done)

The classic help menu: page a Game Master (stuck, report a player, bug, other), one page at a time with a snapshot of the
moment, a GM queue with claim, go to, send to town and close, and the self-help journey to a town for the stuck. Full rules:
[HELP.md](HELP.md).

## Still open
- **Trade requests** from an ignored player: once secure trade (MP-06-02, PR #340) is in, an ignored character's trade
  offer should be refused silently too.
- **Guilds** are done online (MP-08c): [GUILDS.md](GUILDS.md). They have no offline counterpart. Guild chat stays overhead
  speech (no chat window).
- **Housing and player vendors** wait on the owner's housing/vendor priority and the ownership layer.
