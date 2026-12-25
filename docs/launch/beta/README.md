# Closed beta on the test realm (PL-13-01)

Prepared 2026-12-23, checked 2026-12-24. **State on 2026-12-24:** v0.331 is on the test server with the shared code set up, the
privacy page is published, and the beta is **not open yet**: opening it waits for the owner's "all good". Nobody has been sent an
invite. Opening, posting and inviting each need the owner's yes. The repository is public: keep testers' names and e-mail addresses out of it.

| File | For |
| --- | --- |
| [WELCOME.md](WELCOME.md) | the one page each tester gets |
| [TEST_FIRST.md](TEST_FIRST.md) | what testers should try first |
| [DISCORD_WAVES.md](DISCORD_WAVES.md) | the Discord side: posts, limits, leaks and what is still missing |
| [BUG_REPORTS.md](BUG_REPORTS.md) | the Discord template, the GitHub form and how reports are read |

## Decided (owner, 2026-12-23)

- **First wave:** 5 to 10 people the owner knows, then anyone from Discord up to the limit.
- **Age:** testers are 16 or older.
- **When:** announced evening sessions.
- **Wipe:** beta characters are wiped before launch. Players keep their names and get a beta cape and a title (`docs/server/BETA_KEEPSAKE.md`).
- **Server:** the bigger test machine (performance-1x, about $0.05 an hour) while a session is on.

- **One shared code** (10:10 UTC, then 11:24): half public, 50 accounts, at most 30 playing at once. The video is out.

## How a tester gets in: the shared code

**Merged** (#851) and on the test server; not open until the owner says yes. On **Create an account** a tester types the code, ticks "16 or older" and the wipe
notice, and confirms by e-mail. The code creates only a set number of accounts. It needs Supabase sign-ups **on**; someone
who signs up with Supabase directly, or through Google or Discord, gets no game account without the code. Settings, leaks and
what is still missing: [DISCORD_WAVES.md](DISCORD_WAVES.md). **Never put the code in this repository.**

Invite message (draft, send privately):

> You're in the Anniabreen Online closed test, for people 16 or older.
> 1. Open https://test.anniabreen.com and press **Play**, then **Create an account**.
> 2. Enter your e-mail, a password (10 characters or more) and the code **<code>**.
> 3. Open the confirmation link we mail you. Create a character.
>
> Read the welcome page: <link>. Test characters will be wiped before launch; you keep your character name and get a beta cape and a title. Please don't pass the code on.

## Fallback: hand-made accounts (no code needed)

Use this only if the code is not ready. It cannot run at the same time as the code, which needs sign-ups on: turn them back on
only once the version with the code is deployed. The game server has no invite list of its own: anyone who can reach the realm and sees
**Create an account** can register while the test project in Supabase allows sign-ups. The address is named in this public
repository, so close sign-ups before the first tester.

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

Invite message for the fallback (draft):

> You're in the Anniabreen Online closed test, for people 16 or older. We use your e-mail only to sign you in.
> 1. Open https://test.anniabreen.com and press **Play**.
> 2. Press **Forgot your password?**, enter this e-mail address, and open the link we mail you **in the same browser**, within
>    an hour. Set your password (10 characters or more).
> 3. Create a character. Test characters will be wiped before launch; you keep your character name and get a beta cape and a title.

This flow is read from the code (`server/src/auth/routes.ts`) and **has not been run on the test realm**. Run it once with a
second address of the owner's before inviting anyone.

## Before anyone plays

What is still missing: [DISCORD_WAVES.md](DISCORD_WAVES.md#what-is-still-missing-now-that-the-video-is-out).

Before each session: Actions → **Staging machine size** → `performance-1x 2048`; afterwards back to `shared-cpu-1x 512`. A
**Deploy server** run also puts the small size back, so deploy first, then resize, and do it before testers arrive.

While the beta is open, load tests and soaks share this realm and its database: run them only outside sessions, and tell
testers before every redeploy.
