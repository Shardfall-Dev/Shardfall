# Greenhand guides (UOR-9c)

Plan row UOR-9c in [UOR_AUDIT_AND_PLAN.md](../design/UOR_AUDIT_AND_PLAN.md): the era's volunteer companion programme, under our
own name. Built 2026-12-13 under the owner's standing go-ahead (take the recommended route, keep the UO spirit). Online only: the
single-player game has no other players to guide.

## In short

- A **Game Master appoints** a trusted player's **account** as a guide (GM tools → *Greenhand guides*, or
  `POST /api/gm/guides { characterId, on }`). Never an account still under the Greenhand standing, never the GM's own account.
  Taking the standing away is the same route with `on: false`.
- A guide's name carries the tag **(guide)** for everyone (sent as `gd: 1` with the guild tag; a disguise or a borrowed form hides
  it, as it hides the guild's abbreviation).
- A **Greenhand calls for a guide** from the Help window (**Call a guide**, a few words, optional). One call at a time, one new call
  every 2 minutes, 6 an hour. Every guide in the realm (not of the caller's own account) is told in the journal and sees the call
  in their Help window with the Greenhand's name, words and nearest town.
- **One guide takes it** (`Answer`); the Greenhand is told who is coming. A guide holds one call at a time.
- The guide may **step once to the Greenhand's side** and **step back** within 10 minutes. Both steps need the guide innocent,
  alive, two minutes out of combat, not rooted, not over the carrying limit, not bearing a town's standard, not upstairs and not
  on a deck. The step to a Greenhand is refused when the Greenhand is down a dungeon level, upstairs, aboard a ship, in another
  realm, or inside a house the guide may not enter (the travel spells' rule). At most 4 steps to Greenhands per guide account an
  hour. Each step is written to the account's security events (`guide.goto`, `guide.return`) so a Game Master can see if the help
  is used as travel.
- The call ends when the guide **finishes** it, the Greenhand **withdraws** it, the Greenhand leaves the world, or after
  **15 minutes**. A guide who leaves the world, loses the standing or becomes grey or red no longer answers; a call it held waits
  again for another guide.

## Where it lives

| Part | File |
| --- | --- |
| Rules and the desk of live calls (pure) | `server/src/world/guides.ts` (`GUIDE`, `LINES`, `GuideDesk`) |
| Messages, notices, steps | `server/src/realtime/gateway.ts` (`guide`, `guideState`, `guideLeave`, `guideExpire`, `setGuide`) |
| What the rules need from the world | `server/src/world/world.ts` (`guideFacts`, `guideHouseRefusal`, `setGuide`, `gd` in `guildTagOf`) |
| Appointment routes, the account flag, step audit | `server/src/gm/guides.ts` (`GuideBook`, `registerGuideRoutes`) |
| Storage | `game.accounts.guide_since`, `guide_by` (migration `20261213030000_account_guides.sql`) |
| Protocol | `shared/protocol.js` `guide { op }`, `P.GUIDE_OPS`, `P.GUIDE_TEXT_MAX` |
| Client | `src/online.js` (Help window: *Ask a guide*, *Guide: Greenhands calling*; GM tools list), `src/nameplate.js` tag |

## Protocol

Client: `guide { op: 'call', text }`, `{ op: 'cancel' }`, `{ op: 'status' }`, `{ op: 'take', id }`, `{ op: 'goto' }`,
`{ op: 'return' }`, `{ op: 'done' }`. Server: `combat { k: 'guide', ph: 'state', me, call, held?, calls?, back?, guides, msg? }`
(the whole state of that character, sent after every change that concerns it), `combat { k: 'guide', ph: 'appointed' | 'revoked' }`,
refusals `combat { k: 'refused', what: 'guide', reason }`.

## Decisions taken (recommended defaults; the owner may change them)

1. Guides are **appointed by Game Masters**, per account, not chosen by playtime: the era's companions were vetted volunteers.
2. A guide may **step to a Greenhand once per call** and back within 10 minutes; never into dungeon levels, upper floors, decks
   or houses it may not enter. The era's companions could reach young players; the limits keep it from being free travel.
3. Calls are **live only** (kept in memory): a restart ends them, and a Greenhand simply calls again.

## Tests

`tests/server/unit/guides.test.ts` (protocol, rules, the desk) and `tests/server/guides.test.ts` (the real gateway and routes:
appointment and its refusals, the mark at the hello, a call seen by every guide, one taker, the step and the step back with its
audit rows, revoking and leaving hand the call back, expiry, no step into a dungeon level).

## Open

- No offline part (nobody to guide). A browser e2e case for the Help window can follow with the next online flow pass.
