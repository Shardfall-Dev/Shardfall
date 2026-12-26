# Deeds and the titles they earn

Why: the audit of 25 December 2026 found nothing to aim for after the first evening: much work, but no list of what a character has done. The
details below are the builder's reading of that audit, not the owner's own specification.

## Rules

- **Recognition only.** No gold, no items, no power, no levels. A title does nothing but show.
- **Never a number about other players**: not how many have done a deed, nor who was first (owner's no-counter decision, 2026-12-25).
- **No places given away.** The page names a named foe only once you have beaten it, and never says where any of them keeps
  (docs/design/WILD_PLACES.md).
- Our own names only. A new deed's name and title follow CLAUDE.md's naming rules.

## Where things are

| What | Where |
| --- | --- |
| The deeds, the counting, the titles (pure, game and server) | `src/deeds.js` (`SF.DEEDS`) |
| The journal page, and the counting offline | `src/deeds-ui.js`, state in `P.cx.deeds` |
| Who is credited online | `server/src/world/deeds.ts` |
| Saved online | `game.characters.deeds`, written with the character's progress |
| Messages | `deed { op: 'view' \| 'wear', title }`, `combat { k: 'deeds' }`, `look { title }` (`shared/protocol.js`) |

A character carries `{ m, d, w }`: counts (each stops at the most any deed asks for), deeds done with their time, and the title worn. Skills,
finished work, the king's audience, a house and a guild are not counted twice; they are read as facts (`D.facts`, `D.sync`), online once every
5 seconds for each character.

## What counts

- A creature counts for whoever brought it down, by blade, spell, wound or pet.
- A dungeon's lord, a blood altar's champion and a named foe count for everyone who struck it in the last 2 minutes and stands within 40 m,
  whoever struck last, and for their party members within 40 m.
- Practice creatures, other people's pets, summons and a Game Master event's creatures count for nobody.
- Characters from before deeds were kept get what their facts already show, once, with one line and without a date. Kills and crafts from
  before were never counted, so they start at none.

## Titles

One title at a time, before the skill title. Nothing chosen: the beta's title if the character has it, else the skill title alone. "Skill
title only" puts every title away. Under a disguise or a borrowed name or shape others see only the skill title, or it would give its wearer
away.

## Adding a deed

One row in the list in `src/deeds.js`. Never reuse or rename an id: it is what saves hold. A new counted key needs an event in `D.keys`; send
it from the game (`questEvent` / `deedNote`) and from the server (`questHappened` / `deeds.note`) alike.
