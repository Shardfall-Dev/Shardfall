# Help menu and the GM help queue (MP-08d)

Backlog row MP-08-* in [MP_BACKLOG.md](MP_BACKLOG.md); plan row UOR-2d in [UOR_AUDIT_AND_PLAN.md](../design/UOR_AUDIT_AND_PLAN.md).
Decided 2026-12-11 under the owner's standing "take the recommended route, keep the UO spirit" rule (the owner was away): the
classic help menu. A player pages a Game Master with a category and a few words, the server keeps the page in a queue with
a snapshot of the moment, and Game Masters claim, go to and close pages. No chat window is added (owner rule): a GM's reply
reaches the player as a journal line.

## Player side

- **Where.** Online only: **Help** on the bottom bar, Options → *Help* → **Page a Game Master**, and on another player the
  target frame's ⋯ → **Report** (opens the window on *Report a player* with that player chosen).
- **Categories** (`P.HELP_CATS`): `stuck`, `harass` (report a player), `bug`, `other`. Text up to `P.HELP_TEXT_MAX` (400)
  characters, cleaned (control characters out, spaces collapsed); at least 8 characters except for *stuck*.
- **One page at a time** per character (a unique index on open and claimed rows). The player sees *waiting* or *a Game
  Master has your page* and can **Withdraw** it. When a GM closes it the player is told, with the GM's reply if one was
  written (`combat { k: 'help', ph: 'closed', reply? }`). The player never sees the GM's note or who handled it.
- **Limits.** One new page per account every 2 minutes (a withdrawn page counts), 10 a day. Refusals come back as
  `combat { k: 'refused', what: 'help', reason }`.
- **Report.** The reported character must be in the realm now (as for ignore); otherwise describe them in the text.

## What a page carries (`game.help_pages`)

Realm, account, character and its name, category, text, the reported character (id and its own name, never a borrowed
one), position (x, y, sect), and `context`:

- `near`: up to 20 characters within 24 tiles (id, own name, distance);
- `heard` (**reports only**): the overhead lines the reporter's own page was sent in the last 5 minutes (at most 30), as the
  gateway sent them (`Gateway.say` → `Entry.heard`). Nothing the player could not see: an ignored speaker's lines were never
  sent, so they are not there. Lines carry the speaker's real character id (GMs see through a borrowed name);
- `ghost`: whether the character was a ghost.

The panel tells the player that the lines seen go with a report.

## "I am stuck": the self-help journey

`help { op: 'stuck' }`: stand still for `P.HELP_STUCK_WAIT` (30) seconds and the server moves the character beside the
nearest town shrine (from a dungeon level or another sealed pocket: Abeerdoom). Refused for ghosts (they return to their
shrine anyway), upstairs in a building (walk down), criminals, within 2 minutes of combat, while rooted, or over the carrying
limit (as Rune Recall). Moving more than 0.75 tiles, a fight or a crime gives it up; everything but the limit is checked again
at the moment of the move. Once every `P.HELP_STUCK_HOURS` (6) hours per **account**: each journey is a closed row
(`self_help`), written before the move, so the limit survives a restart and a journey that cannot be recorded is not made.
Pets stay where they were, as with a stuck teleport of old.

## Game Master side

Routes (`server/src/gm/pages.ts`), each audited in `game.audit_events` (`gm.pages_read`, `gm.page_read`, `gm.page_claim`,
`gm.page_goto`, `gm.page_unstick`, `gm.page_close`, `gm.page_refused`):

| Route | Permission | What |
| --- | --- | --- |
| `GET /api/gm/pages?status=&about=&character=&limit=` | read | the queue (default `active`: open and claimed, oldest first); `about` = reports about one character |
| `GET /api/gm/pages/:id` | read | one page with its heard lines |
| `POST /api/gm/pages/:id/claim` | help | take it; the player is told. A claim left 30 minutes may be taken by another GM |
| `POST /api/gm/pages/:id/goto` | help | your own character in the world (another tab or device) moves to where it was filed |
| `POST /api/gm/pages/:id/unstick` | help | the paging character is moved to the nearest town |
| `POST /api/gm/pages/:id/close { note, reply? }` | help | close with a note (GMs only) and an optional reply the player is shown |

`help` is a moderator's and an admin's permission ([GAME_MASTER.md](GAME_MASTER.md) "Roles"); an observer reads only.
**goto** and **unstick** need the page claimed by you; no GM acts on a page filed by their own account. The online GM tools
(header → *GM tools*) list the queue with these buttons.

## Retention and the account

Hourly (`HelpPages.purge`): a page nobody answered in 14 days is cancelled; a closed or cancelled page's heard lines are
erased 30 days after it closed and the row 180 days after. The account export lists the pages it filed (no notes, no heard
lines); deleting the account deletes them.

## Tests

`tests/server/unit/help.test.ts` (rules, protocol), `tests/server/help.test.ts` (the real gateway and routes: snapshot,
limits, roles, claim/close, goto/unstick, the journey and its limit, own pages refused, retention, export), and the browser
flow `tests/e2e/online_flow.py` (Report from the target frame on a phone, page sent, withdrawn).

## Open

- Jail / GM teleport of any character to any place, and a GM "invisible" mode, wait for in-world GM powers online.
- Greenhands can also call a **guide** (a trusted player a GM appointed) from the same window: [GUIDES.md](GUIDES.md).
