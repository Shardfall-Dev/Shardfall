# A Discord ping when somebody plays

The owner asked on 2026-12-24 to be pinged on their phone when somebody starts playing on the test server. The game server
sends the message itself (`server/src/ops/player-alerts.ts`); no scheduled job or agent checks anything.

## What arrives

In the private channel `#player-alerts`, with a mention of the Discord server's owner:

- `New player: <character> just entered the world. Came from YouTube. Country: Poland. On a phone.` for an account's first character to
  enter (`New guest: …` for a guest). What is not known is left out (NEWCOMER_STEPS.md, "Where they come from").
- `<character> is playing.` for anyone else coming online.

No address or account is ever in it, and nothing finer than the country.

- `Who is playing, live`, once, with the address and password of the owner's live page (LIVE_PAGE.md); the morning post repeats them.

## When it stays quiet

- The same account back within 30 minutes of last playing (reconnects, deploys, switching characters).
- Accounts in `PLAYER_ALERT_SKIP` (ids or character names) and the GM accounts (`GM_ACCOUNT_IDS`).
- Test accounts: load bots (`loadbot:…`) and sign-up tests on the game mailbox's plus-addresses.
- After 20 pings in an hour.

## Setup

Nothing by hand. "Deploy server" → staging runs `tools/discord/alerts.mjs`, which finds or makes the channel and its webhook
with the server's bot and stores the address as a Fly secret. It is never printed. The bot needs Manage Channels and Manage
Webhooks; without them the step warns and the deploy goes on without pings.

To stop the pings: mute or delete the channel in Discord (the next deploy makes a deleted one again), or remove the secret:
`fly secrets unset PLAYER_ALERT_WEBHOOK` and drop the workflow step.

Discord being down or slow changes nothing in the game: the post is not waited for and its failures are only logged.
