# The first hour: one line of help, and a first fight that suits the hand

Built 2026-12-27 after the owner's brief on keeping new players and the report `docs/audits/2026-12-27-new-player-retention-v0353.md`
(findings NPE-01 to NPE-15). Code: `src/newtips.js`, the practice drills in `src/game.js` (`TUT_PRACTICE`) and `server/src/world/quests.ts`.

## Rules
- **One line, never a wall.** A Greenhand's errand box (`#obj`) carries at most one smaller line. It follows what is going on, is never
  pressed away, blocks nothing, changes no rule and is not saved. "Stop tracking" in the journal switches it off. A veteran never sees it.
- **It says what this character can do.** `newFight()` looks at the weapon, at Magery and at the bar. Keys come from the player's own
  bindings, on a controller from the layout in use (`tipBtn`), on a phone it names the thumb buttons.
- **Order:** a ghost's way back; near a practice creature: hurt (under half) > spell > attack; otherwise: a cap or gloves to put on >
  the person, body or door Interact would use. From the fifth errand on, the last one is quiet.

## The first fight
- `ease: true` on the market, lane and yard drills: hit points = `SF.practiceHp(hp, skill)` = hp x (0.45 + 0.55 x skill / 30), never more
  than hp, where skill is the weapon in hand or Magery, whichever is better. Same function offline and on the server.
  The cemetery skeleton and every wild creature are unchanged. Practice creatures give no loot, so nothing is gained by it.
- A drill sends only as many creatures as the step still asks for, and takes back the rest when the step is done.
- Practice creatures do attack a Greenhand first (wild ones do not); Hale says so.

## Paying the opening errands (RM1, RM2)
They pay by themselves. With a full pack the reward stays owed, the journal shows it with **Claim**, and it is paid once when it fits.
The server decides; the page only asks again when the pack has changed.

## Acceptance (`tests/world-smoke/newcomer_play.py`, keys only, no state set)
Swordsman, mage and blacksmith each finish the first errand within 60 s with more than 24 hit points left.
Measured offline before and after: mage 0 of 3 rats in 45 s, down to 12 hit points > done in 12 s with 50 to 52 left; blacksmith 2 of 3
in 45 s, down to 27 > done in 15 to 22 s with 57 to 60 left. These are scripted runs, not real players.

## Not claimed
Whether real newcomers stay longer. That is read from the day counts in `docs/server/NEWCOMER_STEPS.md` after a deploy.
