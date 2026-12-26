# Where newcomers stop

Few visitors become players, and until 2026-12-25 nothing said where the others stopped or whether the game had broken for them.
The server now counts how many people a day take each step, and collects the errors their browsers meet
(`server/src/ops/steps.ts`; in the page `tools/web/steps.js`).

## Reading it

- **Every morning after 9:00 Warsaw** the server posts yesterday's numbers in the private `#player-alerts` channel, without a
  mention. A day with nothing to tell is not posted.
- **In the game:** Account → Game Master → "Newcomers, step by step": the last 14 days, and the errors with their stacks.
- **In the database** (read only):

```sql
select day, step, n from game.step_counts where step <> 'told' and day > current_date - 14 order by day desc, n desc;
select day, n, build, browser, place, message from game.browser_errors order by day desc, n desc limit 50;
```

Never print either into a GitHub Actions log: the repository is public.

## The steps

| Step | Counted when | By |
| --- | --- | --- |
| `open` | the page starts loading | page |
| `loaded` | the title or sign-in screen is drawn | page |
| `play` | Play is pressed on the title | page |
| `back` | Play was pressed by somebody still signed in (a part of `play`) | page |
| `guest` | somebody started playing as a guest, before signing up (GUESTS.md); also counted under `play`, `character`, `world` and the minutes | server |
| `form` | the sign-up form is shown | page |
| `signup` | the sign-up form was accepted | server |
| `account` | the first sign-in made the game account: the email is confirmed | server |
| `character` | the account's first character was made | server |
| `world` | the account entered the world for the first time | server |
| `min1` `min5` `min10` `min30` | a new account has played that long in all | server |

A day ends at midnight in Warsaw. `open` to `form` include returning players; from `signup` on it is new players. People who
sign up today and confirm tomorrow are on two days, so read a week rather than a day. A sign-up for an address that already has
an account still counts as `signup` (the page answers the same, and so does this). The minutes are the account's Greenhand time:
somebody who renounces it early stops counting there.

## Which ad brought them

The link of an ad ends in `utm_content=a` or `utm_content=b`:

```
https://test.anniabreen.com/?utm_source=reddit&utm_medium=ad&utm_campaign=beta1&utm_content=a
```

A visitor who opened the page by such a link counts as always, and once more under that ad for `open`, `play`, `guest`, `world`,
`min1` and `min5`. The morning post then has a line "From ad a", the Game Master page a second table, and `game.step_counts` rows
such as `open:a` (the query above shows them too). Any other `utm_content` is ignored; the other `utm_` parts are not read, so do
not use `a` or `b` in links that are not ads. A new ad needs its letter in three places: `tools/web/steps.js`, `ADS` in `steps.ts`,
and the check on `game.accounts.came_by`.

- `guest` to `min5` go by the guest's account, which carries the letter (`came_by`). Somebody from an ad who makes an account with an
  email instead of playing as a guest counts for the ad only in `open` and `play`: the link in the email opens a page without it.
- The letter stays in the page's address, nowhere in the browser. Opening the game later by another link counts for no ad, but a
  guest the ad brought still does.
- One person who opens both ads counts under both, and once in the day's total.

## What is left out

Headless browsers and robots, load bots, sign-ups on the game mailbox's plus-addresses, Game Masters and `PLAYER_ALERT_SKIP`.
The page's own steps cannot know an account, so the owner opening the page counts there.

## Privacy

- Only day totals are written: no account, name, address or browser. The player notice says so (`site/content/pages/privacy.md`).
- A guest an ad brought has the ad's letter on the account until five minutes of play are counted, else for six days (then the hourly
  sweep takes it off); it goes with the account's deletion, and the account export shows it. The notice says so.
- To count a visitor once a day the server keeps a keyed hash of step (and ad), address prefix and browser in memory. The key is random,
  made anew each day and never written. A restart forgets it, so a visitor may count twice on a day with a deploy.
- Error texts are cleaned on the server (`scrub`): email addresses, IP addresses, link queries, long codes and long quotations go.
  They are deleted after 30 days. The browser is kept only as "Safari 18, iPhone".
- The page stores nothing in the browser. The offline build sends nothing at all.

## Limits

`POST /api/steps` takes only the page's five step names (and an ad's letter), 30 a minute from one address and 200 a day. `POST /api/browser-error`
takes 10 a minute from one address, 200 kinds a day, and a page sends five at most. Both need the page's own origin. Counts sit
in memory for up to a minute; a crash loses that minute. Nothing in the game waits for any of it.
