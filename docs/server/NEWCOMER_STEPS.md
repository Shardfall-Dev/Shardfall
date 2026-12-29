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

A row with `place` = `request` and a message such as "No answer to GET /api/session" is not an error in the game: the browser sent
that request (three times, when it only asks) and got no answer. Many such rows from many browsers mean the realm was away; a few from
one kind of browser point to something on the player's side, such as a blocker, a VPN or a network filter. In brackets: "at once" was stopped inside the
browser (a blocker, an extension), "after 3 s" got lost on the line; "Brave" is that browser, whose own line says Chrome. "Answered only
the older way" got through at the third try, by XMLHttpRequest: something stands in front of that browser's fetch.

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
| `rats` | a new character was paid for the first errand, Rats at the Market (from 2026-12-27) | server |
| `bigrat` | a new character was paid for the second errand, The Big One | server |
| `court` | a new character met Lord Scottish for the first time (from 2026-12-27) | server |
| `errand` | a new character finished the first errand somebody gave them, whichever way it ended (until v0.356 a letter sold or kept was not counted) | server |
| `fell` | a Greenhand died; every death counts | server |
| `min1` `min5` `min10` `min30` | a new account has played that long in all | server |
| `again` | an account that played on an earlier day came into the world; once a day. New and old accounts | server |
| `day1` | the part of `again` whose account was made the day before. Compare it with `world` of that day | server |

A day ends at midnight in Warsaw. `open` to `form` include returning players; from `signup` on it is new players. People who
sign up today and confirm tomorrow are on two days, so read a week rather than a day. A sign-up for an address that already has
an account still counts as `signup` (the page answers the same, and so does this). `rats` and `court`
count characters, so a second character of one account counts again. The minutes are the account's Greenhand time:
somebody who renounces it early stops counting there.

## How and where their visits end

From 2026-12-27 on (nothing before that can be filled in). When a Greenhand's character leaves the world, the stay counts once as
`end:<how>:<mark>` and once as `stop:<where>`. The mark is the last one the account had reached in all its play: `min0` (under a
minute), `min1`, `min5`, `min10`, `min30`. So `end:closed:min0` = 4 means four stays ended by a closed page within the first minute.

| How | Meaning |
| --- | --- |
| `left` | pressed Leave world, or signed out: on purpose |
| `closed` | the page was closed, or left for another (the browser said goodbye) |
| `lost` | the line broke and nobody came back: a dead network, a phone that put the page to sleep, a crashed browser |
| `error` | the page or the line ended within a minute after an error of the game in that browser: our fault first |
| `restart` | the server restarted under them |
| `other` | another character, a Game Master, too slow a line |

`resume:<how>` counts who was back before the character left the world: a reload (`resume:closed`) or a repaired line (`resume:lost`).
It is not an ending. **Where:** `start` before the first market rat, `rats` among them, `king` on the way to the king, `court` after
him with no errand of anybody's done, `errands` later, `ghost` dead at that moment.

A character stays in the world for some minutes after its player is gone (LOGOUT.md), so an ending is counted then, not at once.

Read with care: these are stays, not people (one person who comes three times ends three stays). `lost` is mostly what cannot be told apart:
a browser killed by a phone says nothing. A proxy may also turn a goodbye into `lost`; compare the two in the first days after a
deploy before trusting the split. `error` goes by address and browser, so two people behind one address with the same
browser can be mixed up. Below some tens of newcomers a day no percentage here means anything.

```sql
select step, sum(n) from game.step_counts where (step like 'end:%' or step like 'stop:%' or step like 'resume:%') and day > current_date - 7 group by 1 order by 2 desc;
```

## Which errands they give up

From 2026-12-30 on. For Greenhands, somebody's errand (not the opening rats) counts as `quest:<id>:take` when it is taken, `quest:<id>:done` when it
is finished, whichever way, and `quest:<id>:held` for each errand still in hand when a stay ends. The morning post sums them up and names the five
most often left in hand. An errand taken often and seldom done is worth a look; it does not say why, and most who hold an errand when they
leave would have left anyway. Compare it with errands of the same giver, not with nothing.

```sql
select split_part(step, ':', 2) as quest, sum(n) filter (where step like '%:take') as taken, sum(n) filter (where step like '%:done') as done, sum(n) filter (where step like '%:held') as held
  from game.step_counts where step like 'quest:%' and day > current_date - 14 group by 1 order by 2 desc nulls last;
```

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

## Where they come from

Owner, 2026-12-26: "we need stats where they coming from and who they are". `server/src/ops/arrival.ts`; recorded from the first deploy
with it, nothing before that can be filled in. Three things, no finer: the **site or app** that led here, the **country**, and **phone,
tablet or computer**.

- **For each new player:** in the Discord alert when they first enter, and in the game under Account → Game Master → "New players" (the
  last 30 days: names, site, country, device, guest or email, time played, first and last visit).
- **Totals a day:** the morning post ("Came from", "Countries", "Playing on"), and the tables under "Newcomers, step by step".

```sql
select a.created_at, array_agg(c.name) as names, a.guest_until is not null as guest, a.came_from, a.came_country, a.came_device, a.greenhand_s / 60 as minutes
  from game.accounts a join game.characters c on c.account_id = a.id where a.created_at > now() - interval '1 day' group by a.id order by 1 desc;
select day, step, n from game.step_counts where step like '%:from:%' or step like '%:land:%' or step like '%:on:%' order by day desc, n desc;
```

Rows are named `open:from:youtube`, `play:land:PL`, `world:on:phone`; counted for `open`, `play`, `world` and `min5`. `open` and `play`
count visitors, also returning ones; `world` and `min5` count new players. A visitor counts under the first site of the day only.

**The site** is, in this order: `from=` in the game's address, `utm_source=`, the page that linked here (host only). Our website puts
`from=` on its links into the game, so a visitor who comes from YouTube, reads a page and then presses Play is from YouTube
(`site/src/js/site.js`). Known sites have one name (`SITES` in `arrival.ts`), others their host name, at most 40 a day; made-up words are
`other`. `website` means our website with nothing known before it. `direct` means typed in, a bookmark, or an app that does not say:
Discord's and most phone apps do not, so for our own posts **use links with a source**, for example
`https://anniabreen.com/?utm_source=discord` or `https://test.anniabreen.com/?utm_source=tiktok`.

**The country** is Cloudflare's `CF-IPCountry` header, believed only with the origin secret. It needs Cloudflare → the domain → Network →
**IP Geolocation** switched on; without it the country stays empty and the rest works. A VPN shows the VPN's country.

**Not known:** the site of somebody who confirms the email in another browser, and of a guest or sign-up from before the deploy.
An iPad calls itself a Mac and counts as a computer. Who a guest is in person is not known and not guessed.

## What is left out

Headless browsers and robots, load bots, sign-ups on the game mailbox's plus-addresses, Game Masters and `PLAYER_ALERT_SKIP`.
The page's own steps cannot know an account, so the owner opening the page counts there.

## Privacy

- The steps are written as day totals only: no account, name, address or browser. The player notice says so (`site/content/pages/privacy.md`).
- A guest an ad brought has the ad's letter on the account until five minutes of play are counted, else for six days (then the hourly
  sweep takes it off); it goes with the account's deletion, and the account export shows it. The notice says so.
- A new account carries site, country and device for 30 days (`came_from`, `came_country`, `came_device`; the hourly sweep takes them off), and they go
  with the account's deletion. The account export shows them. Never an address, a full link or a city.
- To count a visitor once a day the server keeps a keyed hash of step (and ad), address prefix and browser in memory. The key is random,
  made anew each day and never written. A restart forgets it, so a visitor may count twice on a day with a deploy.
- The same kind of keyed mark, of address prefix and browser, remembers for a minute that a browser met an error, so that an ending
  after it counts as `error`. In memory only.
- Error texts are cleaned on the server (`scrub`): email addresses, IP addresses, link queries, long codes and long quotations go.
  They are deleted after 30 days. The browser is kept only as "Safari 18, iPhone".
- The page stores nothing in the browser. The offline build sends nothing at all.

## Limits

`POST /api/steps` takes only the page's five step names (with an ad's letter and the site's name), 30 a minute from one address and 200 a day. `POST /api/browser-error`
takes 10 a minute from one address, 200 kinds a day, and a page sends five at most. Both need the page's own origin. Counts sit
in memory for up to a minute; a crash loses that minute. Nothing in the game waits for any of it.
