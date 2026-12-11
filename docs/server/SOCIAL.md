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

## MP-08d — Help menu, player reports and the GM help queue (done)

The classic help menu: page a Game Master (stuck, report a player, bug, other), one page at a time with a snapshot of the
moment, a GM queue with claim, go to, send to town and close, and the self-help journey to a town for the stuck. Full rules:
[HELP.md](HELP.md).

## Still open
- **Trade requests** from an ignored player: once secure trade (MP-06-02, PR #340) is in, an ignored character's trade
  offer should be refused silently too.
- **Parties and guilds** have no offline counterpart yet (player parties, guild membership and roles); they need a design
  the owner agrees first. Party or guild chat must stay overhead speech (no chat window).
- **Housing and player vendors** wait on the owner's housing/vendor priority and the ownership layer.
