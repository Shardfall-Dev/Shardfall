# Leaving the world (D-05, the logout rule)

Owner decision, Asmax, 2026-12-06: "Disconnected character same like in oldschool UO make research". This settles D-05
(`MP_RISK_REGISTER.md`, risk R-15). Code: `server/src/world/logout.ts`, `World.restOf`, `server/src/realtime/gateway.ts`
(`onClose`, `hello`, `endConn`). Tests: `tests/server/unit/logout.test.ts`, `tests/server/logout.test.ts`.

## The classic rule (research)

What the old shards did, in their own words:

- The official manual: if you do not use a safe log out option, your character will remain in the game for five minutes
  after you log out. Logging out in an inn or in your own house, or at a secure camp (Camping skill: a fire, then a bedroll),
  makes the character disappear at once, and these are the only ways to do so
  ([Ultima Online manual, mocagh.org](https://www.mocagh.org/origin/uoblackthornuk-manual.pdf)).
- uo.com: a character logged off elsewhere remains in game for five minutes, where it can be attacked. Instant logout needs a
  safe place (inns and taverns, your own house, a house where you are a friend or co-owner, a camp) and no combat flag: after
  hitting or being hit, wait two minutes before logging out, or the character stays the full five minutes even in a safe place
  ([uo.com, Concluding a Play Session](https://uo.com/?p=10697)).
- UOGuide (community): the same five minutes and the two-minute combat condition
  ([Log Out](https://uoguide.com/Log_Out)); a camp takes about 30 seconds to become secure, then a bedroll logs out at once,
  and camping works even when the character is flagged for combat ([Camping](https://www.uoguide.com/Camping)).
- uo.com, the new-player (young) status: "You can log out instantly from anywhere" while the status lasts
  ([uo.com, Young Player Program](https://uo.com/?p=10695), read 2026-12-06).
- A lost connection was handled like a logout: the client simply stopped, and the character stayed for the same five minutes
  unless it stood somewhere safe. None of the pages above treat a disconnect differently.

## Shardfall's rule

| Where the character is when its player leaves | What happens |
| --- | --- |
| Inside an inn (any inn's rooms, its wing, the King's Rest upstairs) and out of combat for 2 minutes | Leaves the world at once (a lost connection keeps the 10 s reconnect grace, so a phone that drops for a moment comes back seamlessly) |
| A Greenhand (a new player's first 5 hours, `docs/design/GREENHAND.md`), anywhere, even straight after a fight | Leaves at once (`safeRest` answers `'greenhand'`) |
| By its own secure campfire with a bedroll in the pack (`CAMPING.md`: about 30 s of tending makes it secure) | Leaves at once, even straight after a fight |
| Anywhere else, or in an inn within 2 minutes of a fight | Stays in the world for 5 minutes, where creatures (and later players) can attack it, then leaves |

- "Leaves" covers every way out: the Leave button, closing or reloading the page, signing out (`/api/auth/logout`, logout
  everywhere, a password change) and a lost connection. A closed account, a GM kick and a server restart still remove the
  character at once. A character cannot be deleted while it is in the world (playing, lingering or in its reconnect grace) or
  while a write of it is still being saved (409 `in_world` / `saving`, PL-05-02): deleting and restoring used to pull a body
  out of a fight at once and bring it back whole.
- "Combat" is the server's `lastCombat`: a blow given or taken, a harmful spell. A character resurrected since counts as out of
  combat.
- Coming back within the five minutes resumes the same body where it stands (no leave, no join for others).
- One character per account per realm, as before, but a character that is lingering (or plays outside a safe place) cannot be
  swapped out: another character of the account is refused (`error { code: 'in_world' }`, with the seconds left) until it is
  gone. From a safe place, switching characters works as before.
- Player houses will count as safe places when housing comes online (MP-08).
- Whether other players may attack and loot a lingering body is part of the PvP and full-loot rules (D-06, MP-07-00); this rule
  only decides how long the body is there. Creatures already attack it.

## Settings

`LOGOUT_LINGER_SECONDS` (default 300, 0 to 3600). A value of 10 or less turns the rule off: a dropped connection keeps only the
reconnect grace, sign-outs leave at once, and another character takes over. The server test suites run with 0
(`tests/server/helpers.ts`) and so does `tests/e2e/online_flow.py`; `tests/server/logout.test.ts` runs the rule with 15 s.

The inns are exported from the build into `server/data/resources.json` `inns` (`src/online.js onInnSource`,
`tools/export-world.py`): each `[x0, y0, x1, y1, name]` is the inside of an inn's walls.
