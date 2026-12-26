# Playing before signing up

Owner, 2026-12-25 ("Yes, guests can play first"): a stranger plays online with one press, before giving an email address. The guest
character is deleted after 7 days unless the player adds one; then the same character stays, with everything on it.
Code: `server/src/auth/guests.ts` (the rules and the sweep), `auth/routes.ts` (the routes), `src/guest.js` (the screens).
Tests: `tests/server/guests.test.ts`, `tests/e2e/guest_flow.py`.

## Settings

| Setting | Meaning |
| --- | --- |
| `GUEST_PLAY` | `true` switches it on. Off by default; on in `server/deploy/fly.staging.toml`, not yet in `fly.production.toml`. |
| `GUEST_MAX` | how many guests may exist at once (default 300; 0 = none) |

With a real `BETA_CODE` in force there are no guests, whatever `GUEST_PLAY` says; `BETA_CODE=open` or no beta is needed. Switched
off, guests made before are not let into the world, and may still add an email to keep the character. The Turnstile check
(`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`), where set, covers this door too; the server logs a warning when guests are on without it.

## What a guest is

An ordinary game account without a Supabase user: `auth_subject` is `guest:` and random, `guest_until` says when it ends. Whoever
holds the session cookie is the guest. One character, at most two made in a day. Routes refuse guests (`guest_account`) unless they
say `requireSession({ guest: true })`.

## How guests count

- **Beta places:** a guest takes none and has a separate number, `GUEST_MAX`. Adding an email goes through the same door as any
  sign-up (`Beta.admit`) and takes a place then. However many guests come, sign-up by email stays open. A full beta takes no new guests.
- **In the world:** guests hold at most half of the ordinary connections (`GUEST_SHARE`). While a full realm has a waiting line, no
  new guest comes in and none stands in the line.
- **Per address:** 3 new guests in 24 hours, 9 from one IPv6 /48, counted in the database.
- **16+:** the box is ticked before the account is made; when is kept in `beta_accepted_at`.
- **Bans, suspensions, mutes:** no guest from an address where a sanctioned account played in the last 30 days, or from a browser that
  was signed in to one. The answer names no reason. Signing up by email is as before.
- **Ownership:** a guest cannot own what would be left behind: no house (or share in one), vendor, contract, bounty, crier's advert
  or sworn side.
- **Surveying is allowed:** with the surveyor's rod alone a guest may ask whether land is good (the errand "A Plot of One's Own" asks it of
  everybody). With a house deed in the pack the answer is about placing it, and a guest is told to add an email.

Known limits: a shared address with a banned player on it takes no guests for 30 days; guests a banned person had already made
elsewhere are banned one by one.

## Keeping the character

The guest gives an email and a password (the Keep button in the game, or the characters screen). The confirmation email is the usual
one. At that Supabase user's first sign-in the guest's account row becomes theirs (`adoptGuest`): same id, same character. In the
same browser the running game goes on under the new session (`Gateway.guestKept`); a guest session elsewhere ends. With the email
opened on another device the player signs in there with the password and has the character too. Google and Discord (where on) do the
same with `?keep=1`; if that sign-in already has an account, nothing changes and the page says so. Signing in to an older account
leaves the guest behind; the page warns first.

An email asked for in the last day gives the guest up to one day more. If the address was confirmed but nobody signed in yet
(a full beta, say), the character waits 30 days.

## What goes, and when

An hourly sweep (`Guests.purge`) deletes, as an account deletion does, never while the character is in the world or being saved:

- guests whose 7 days are over;
- guests who never came into the world, after an hour;
- only when every guest place is taken: guests who played less than two minutes in all, not in the last day, and asked for no email.

`game.guest_starts` is kept 2 days, `game.account_addresses` (keyed hashes, never an address) 30 days.

A guest is not on the list of who gets something at launch ([BETA_KEEPSAKE.md](BETA_KEEPSAKE.md)), however long they played: it takes a
confirmed email. Once the character is kept, playing it as a guest counts. The title, the banner and the Keep form say so.

**Coming back** (2026-12-26). `/api/session` answers `known: true` to a browser that is signed out but was last signed in to an account with an
email (`Guests.returning`, read from the `sf_known` cookie). The title then puts Sign in above the guest start. Without it, a player who
had signed out, or had kept the character from their phone, was offered a second, empty guest.
