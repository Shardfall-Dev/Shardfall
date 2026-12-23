# Closed beta on the test realm (PL-13-01)

Prepared 2026-12-23. **Nothing here has been sent, switched on or published, and nobody has been invited.** Every such step
needs the owner's yes. The repository is public: keep testers' names and e-mail addresses out of it.

| File | For |
| --- | --- |
| [WELCOME.md](WELCOME.md) | the one page each tester gets |
| [TEST_FIRST.md](TEST_FIRST.md) | what testers should try first |
| [DISCORD_WAVES.md](DISCORD_WAVES.md) | the second wave: places through Discord, and what must be true before the video |
| [BUG_REPORTS.md](BUG_REPORTS.md) | the Discord template, the GitHub form and how reports are read |

## Decided (owner, 2026-12-23)

- **First wave:** 5 to 10 people the owner knows.
- **Age:** testers are 16 or older.
- **When:** announced evening sessions.
- **Wipe:** beta characters are wiped before launch.
- **Server:** the bigger test machine (performance-1x, about $0.05 an hour) while a session is on.

Suggested and not yet confirmed: a Discord role **Closed beta** that the owner hands out, because anyone can give themselves
`Playtester` when joining. Nothing on Discord has been changed.

## How a tester gets in (no code needed)

The game server has no invite list of its own. Anyone who can reach the realm and sees **Create an account** can register
while the test project in Supabase allows sign-ups. The address is named in this public repository, so close sign-ups before
the first tester.

**Once, in Supabase, test project only** (menu names as of 2026-12, may differ slightly):

1. Authentication → Sign In / Providers → turn **Allow new users to sign up** off.
2. Authentication → Users: look through the existing accounts and remove any you do not recognise (load-test bots are ours).

**For each tester:**

1. They send their e-mail address to the owner in a private message, never in a channel.
2. Authentication → Users → **Add user → Create new user**: their address, a long random password nobody keeps, **Auto
   Confirm User** ticked.
3. The owner sends them the invite message below. They choose their own password with **Forgot your password?**.

Do **not** use Supabase's **Invite user** button. Its link does not work with our sign-in: Supabase does not support the
secure (PKCE) flow for invites, and the server has no handler for the other kind.

To remove a tester, ban or suspend them in the in-game GM panel ([SANCTIONS.md](../../server/SANCTIONS.md)).

Invite message (draft):

> You're in the Anniabreen Online closed test. It is for people 16 or older, in evening sessions we announce ahead.
> We use your e-mail address only to sign you in.
> 1. Open https://test.anniabreen.com and press **Play Online**.
> 2. Press **Forgot your password?**, enter this e-mail address, and open the link we mail you **in the same browser**, within
>    an hour. Set your password (10 characters or more).
> 3. Create a character. Read the welcome page: <link>
>
> This is a test. Characters will be wiped before launch. Please don't share the address.

This flow is read from the code (`server/src/auth/routes.ts`) and **has not been run on the test realm**. Run it once with a
second address of the owner's before inviting anyone.

## Before the first tester

Needed to start:

- [ ] DNS for `test.anniabreen.com` done and the certificate issued (owner steps in [OWNER_STEPS.md](../OWNER_STEPS.md)).
- [ ] The current `main` deployed to the test realm, with no load test or soak running on it.
- [ ] Sign-ups closed (above), and the sign-in walk-through done once, including the password mail.
- [ ] A Game Master account working on the test realm, with its authenticator code, so help pages are read and a griefer can
      be removed ([GAME_MASTER.md](../../server/GAME_MASTER.md)). Not checked: whether it is already set up there.
- [ ] Before each session: Actions → **Staging machine size** → `performance-1x 2048`; afterwards back to
      `shared-cpu-1x 512`. A **Deploy server** run also puts the small size back, so deploy first, then resize. Resizing
      restarts the machine: do it before testers arrive.
- [ ] Testers told that characters are wiped before launch.

The [release gates](../RELEASE_GATES.md) also ask a closed beta for the Cloudflare shield with origin lock, off-site backups
and published community rules (drafts in PR #820). Starting without them is the owner's call, recorded in
[GO_NO_GO.md](../GO_NO_GO.md).

While the beta is open, load tests and soaks share this realm and its database: run them only outside sessions, and tell
testers before every redeploy.

## If we want the server to enforce invites (not built)

Closing sign-ups in Supabase is enough for this beta. Two small changes are possible later:

1. **Hide the button.** `/api/config` also reports whether Supabase has sign-ups closed (the server already reads
   `disable_signup` from Supabase settings), and `src/online.js` then hides **Create an account** and says "Invite only".
   Today the button stays and answers "New accounts are closed right now."
2. **Our own list**, only if the list must live outside Supabase: a server secret with the invited addresses, checked where a
   session is created (`server/src/auth/sessions.ts`), with a refusal message and tests. It also covers Google and Discord
   sign-in without relying on a Supabase switch.

Recommendation: change 1 when convenient, not 2.
