# Closed beta: one shared sign-up code

One code, the same for everyone. A new player opens the game, chooses **Create an account**, types the code once, ticks "I am 16 or older, and I understand … characters … are wiped before launch", confirms the e-mail and plays. Code: `server/src/auth/beta.ts`; tests: `tests/server/beta-code.test.ts`.

## No code (owner, 2026-12-24)

Set the `BETA_CODE` secret to the word `open`. Nobody is asked for a code. The 16+ and wipe tick, the e-mail confirmation, `BETA_MAX_ACCOUNTS` (every account made in the beta counts, with a code or without) and the per-address limits stay, and an old code that somebody still types is accepted.

Deploy a version that knows `open` **before** setting it: an older one refuses to start with it. To ask for a code again, put a real code in the secret.

## Settings (GitHub → Settings → Environments → staging)

| Name | Where | Meaning |
|---|---|---|
| `BETA_CODE` | environment **secret** | the code: 8 or more letters and digits, at least one of each. Capitals, spaces and dashes do not matter. Pick a random one, not a word and a year |
| `BETA_MAX_ACCOUNTS` | environment **variable** | how many accounts the code may make. Empty: 50. `0`: no new accounts |

Neither set: anyone can sign up, as before. The limit without a code: nobody can sign up.

**To change one:** edit it in GitHub, then Actions → Deploy server → Run workflow → the realm, tick **settings_only**. That restarts the version already running; nothing is built. Players are disconnected for the restart, so not in the middle of an evening unless the code has leaked.

- **Stop new accounts:** `BETA_MAX_ACCOUNTS` = `0`. Everyone who has an account keeps playing.
- **The code leaked:** put in a new `BETA_CODE`. Accounts made with the old one keep working. A sign-up not finished yet needs the new code.
- **Open sign-up to all, after the beta:** deleting the two in GitHub is not enough on purpose; also run `fly secrets unset BETA_CODE BETA_MAX_ACCOUNTS -a <app>`.

The first use needs a normal deploy of a version that has this feature. The deploy fails if the code is set and the running version does not ask for it.

## What counts

- Only accounts made with the code in force count. A new code starts again from nought, so the total can grow by the limit each time.
- A deleted account keeps its place. A new `SESSION_ENCRYPTION_KEY` also restarts the count.
- One address (an IPv6 /64) can make 5 accounts and send 10 sign-ups a day, asks for 10 password resets a day, and gets 10 wrong codes in 15 minutes. All of them start afresh when the server restarts.
- Everyone together can send 250 sign-ups in a day (`MAIL_REALM`), so the 300 e-mails of the free Brevo plan leave room for password resets. Raise it with the mail plan. After that, new players are told to come back tomorrow, and the log says so.
- How many so far: `select beta_code, count(*) from game.accounts where beta_code is not null group by 1;` (`beta_code` is a keyed fingerprint, never the code).

## Guests

With `BETA_CODE=open` people may play as guests before signing up (`GUEST_PLAY`). They take none of these places until they add an email. With a real code there are no guests. [GUESTS.md](GUESTS.md).

## Supabase

"Allow new users to sign up" stays **on**: the game server signs people up through it. Anyone can call Supabase directly with the public key and make a Supabase user there, but that user gets no game account without the code, whether they come by password, e-mail link, reset link, Google, Discord or Apple.

E-mails: Supabase's own mailer sends only a couple an hour and only to the project's team, so the realm needs its own SMTP (Authentication → Emails → SMTP, Brevo) and Authentication → Rate Limits → e-mails per hour at 100. Brevo's free plan sends 300 a day.
