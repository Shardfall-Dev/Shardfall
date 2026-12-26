# The owner's live page

The owner asked on 2026-12-26 for "a live webpage with simple password for me to check: who, where, when, from where". It is
`/players` on the realm (test server: https://test.anniabreen.com/players), made for a phone. It asks for new numbers every 15
seconds while it is on the screen.

## What it shows

- **In the world now:** name, guest or signed up, playing or idle (nothing done for 3 minutes; the game's own pings do not count),
  the place (town and nearest keeper, dungeon level, or distance from the nearest shrine), since when, time played, quests done and
  the current one, and site, country and device (NEWCOMER_STEPS.md, "Where they come from"). "Left, still standing there" is a
  character whose player disconnected.
- **New players of the last 30 days**, with where they were last seen.
- **Day totals of 14 days**, and by site, country and device.

Characters of `PLAYER_ALERT_SKIP`, the Game Masters and our tests are marked "yours or a test" and are not in the number at the top,
the list of new players or the totals. The skip list is read only where the player pings are on (`PLAYER_ALERT_WEBHOOK`).

Time played is counted up to 5 hours (the Greenhand clock); then, or when the standing was given up, it says "at least". "Since" starts
again when the server restarts. Country and device of somebody online are those of the connection; the site is known only for accounts
made since it is recorded, and for 30 days. No email, account id or IP address is sent to the page.

## The password

- **Nothing to set up:** the server makes one from `SESSION_ENCRYPTION_KEY` and posts it with the address to the private Discord channel
  `#player-alerts`, once, and again under every morning post. Capitals, spaces and the dash do not matter.
- **Your own:** GitHub → Settings → Environments → staging → Environment secrets → `PLAYERS_PAGE_PASSWORD`, 8 characters or more, then
  the next deploy. It is never posted anywhere. Changing it ends every sign-in, and so is the remedy if it gets out.
- Never write it in the repository, an issue or a pull request.
- Without a password and without the Discord channel there is no page.

A sign-in lasts 30 days on that device. One address gets 8 tries in 10 minutes, and after 60 wrong ones in an hour from everywhere nobody
new gets in until the hour is over (those signed in stay in). Search engines are told not to list the page.

Code: `server/src/ops/live-page.ts` (password, data), `live-page-html.ts` (the page), `whereabouts.ts` (places in words),
`Gateway.inWorld()`. Tests: `tests/server/live-page.test.ts`, `tests/server/unit/whereabouts.test.ts`.
