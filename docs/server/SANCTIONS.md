# Bans, suspensions and mutes (PL-11-01)

Online only. A Game Master puts a sanction on a player's **account** (every character of it), always with a reason the player
is shown. Code: `server/src/gm/sanctions.ts`; table `game.account_sanctions` (migration `20261217030000_account_sanctions.sql`,
additive); tests `tests/server/sanctions.test.ts`.

| Kind | Who may | How long | What it does |
| --- | --- | --- | --- |
| `mute` | moderator, admin (`sanction`) | 1 minute to 30 days | overhead speech and notice-board posts refused with the reason and end time; nobody hears the player. They keep playing, trading and paging a GM. An order to the tillerman of their own ship still works, silently. |
| `suspend` | moderator, admin (`sanction`) | 1 minute to 365 days | sign-in refused (`account_suspended`, with the end time and reason); every session revoked; every socket closed at once with `kicked { reason: 'suspended', text }`; a character left lingering from an earlier logout leaves too |
| `ban` | admin only (`ban`) | permanent | as a suspension, with `account_banned` / `banned` |

- Lifting (`POST /api/gm/sanctions/:id/lift {reason}`) keeps the row with who lifted it, when and why. Only an admin lifts a ban.
- A GM cannot sanction or lift on their own account. Only an admin may sanction another Game Master's account.
- Enforcement reads the database, never memory, so it survives restarts: `Sessions.create` refuses the sign-in,
  `Sessions.lookup` refuses any session (HTTP and the sockets' periodic check) of an account under a ban or suspension in force,
  and each join reads the account's mute. A sign-in through Google or Discord lands on the sign-in page with
  `auth_error=account_banned|account_suspended`; signing in with email and password shows the reason.
- Audit (`game.audit_events`): the GM's `gm.sanction`, `gm.sanction_lift`, `gm.sanction_refused`, `gm.sanctions_read`; the
  player's account gets `account.sanctioned` and `account.sanction_lifted` (written in the same transaction as the sanction) and
  `login.refused_sanction` on each refused sign-in.

## Routes (GM session, CSRF; two-factor where `GM_REQUIRE_MFA` is on: [GAME_MASTER.md](GAME_MASTER.md))

- `POST /api/gm/sanctions { kind, reason, minutes?, characterId | characterName | accountId }` — exactly one target; `minutes`
  for mute and suspend, never for a ban; the reason at least 8 characters. Answers `{ sanction, sockets }`.
- `POST /api/gm/sanctions/:id/lift { reason }`.
- `GET /api/gm/sanctions?accountId=&characterId=&active=1&limit=` — newest first, with the account's character names (any GM).

The online GM panel (`src/online.js`, Game Master) has a form for these (character name, what, hours, reason) and the list of
sanctions in force, each with Lift.

Ban evasion (a new email, a new account) and appeals are community rules (PL-11-03), not code.
