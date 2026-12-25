# What beta players keep at launch

Owner, 2026-12-25: everyone who played the beta keeps their **character names** and gets a **beta cape** and the title **Beta Veteran**
at launch. No gold, no other items, no power. The website, the sign-up form and the FAQ promise it.

## Who is on the list

An account with a **confirmed e-mail address** and **a character that has been in the world**. No minimum time. Kept names are those of
characters that were played and are not deleted, so at most five for each account. Left out: guests ([GUESTS.md](GUESTS.md); one who adds and confirms an email is on it from then on, with the character played as a guest), load bots, our own
sign-up tests (`anniabreen+...`), deleted accounts and accounts under a ban when the list is written.

## How it is recorded (beta realm)

- `game.accounts.first_played_at`: set when a character of the account first enters the world. Those who had played before the
  update were filled in by the migration.
- `game.accounts.beta_email_key`: a one-way code (scrypt, fixed salt) of the confirmed address, set at sign-in and at each check with Supabase.
  At the start the server asks Supabase for those who have not signed in since. The address itself is never written to the game database.
- "Beta realm" means `BETA_CODE` or `BETA_MAX_ACCOUNTS` is set. Leave them set on the test realm until the list is exported.

The code is the same on every realm on purpose: launch has a new database and may have a new Supabase project, so the confirmed address is
all that says who somebody is. Somebody who has the list can test whether an address they already know is on it. **Keep the file private:
never in the repository, a chat, or an Actions artifact of this public repository.**

## Launch day: bring the list over

Do this after production is deployed and **before its doors open**. Each command takes the database from `DATABASE_URL` (and `DATABASE_SSL`).

1. Close sign-ups on the test realm and let the last players leave. Test realm: `npm run beta:list -- export beta-list.json`. It prints
   how many players and names there are, and how many played without a confirmed address.
2. Production: `npm run beta:list -- import beta-list.json`. It is all or nothing, and can be run again with a newer file.
   It names any character name that somebody else has already taken there.
3. Production: `npm run beta:list -- status`. The numbers must match step 1.
4. Only then open the doors. Put `BETA_CODE` and `BETA_MAX_ACCOUNTS` on production only if launch itself is limited; a realm with them set
   records beta players and does not recognise those from the list.
5. Keep the test database, its Supabase project and the file (with the backups) until players have settled in. Then delete them.

The production log says "no beta list on this realm" at each start while the list is missing.

## What happens at launch

- Signing in with the same confirmed address ties the account to its line on the list, once, whichever way the player signs in.
- A kept name is refused to everyone else (409 `name_kept`). The roster shows the player which names are waiting.
- Each character of that account gets the title and one beta cape in the pack as it enters the world, with a journal row (`keepsake`).
  The cape cannot be traded, sold, dropped, stored in a house, stolen or lost at death. If it is missing it is given again.
- Deleting the account removes the line and frees the names.

Code: `server/src/accounts/beta-keepsake.ts`, `server/src/ops/beta-list.ts`, `Characters.keepsake` and `Characters.create`
(`server/src/characters/service.ts`), the cape in `src/furniture.js` (`SF.BETA_KEEPSAKE`), the title in `src/creation.js` (`HONOURS`).
Tests: `tests/server/beta-keepsake.test.ts`, `tests/server/unit/beta-keepsake.test.ts`.
