# Analytics

We measure to learn which content brings people who stay, not to celebrate views. Real numbers only; a number we cannot measure
is written "not measured", never estimated in public.

## What we track and where

| Metric | Where it comes from | Notes |
| --- | --- | --- |
| Video retention (average view duration, % viewed, 3 s and 30 s hold) | YouTube Studio, TikTok and Instagram insights | For shorts, the 2 s hook decides most of it |
| Click-through rate (impressions → views) | YouTube Studio | Thumbnails and titles |
| Website visits, by source | Website analytics (owner decision M6; recommended Cloudflare Web Analytics: no cookies, no consent banner) | UTM tags below |
| Discord joins and retention (joined → still there after 7 days) | Discord Server Insights (Community servers) | |
| Playtest registrations | Sign-up form / Discord role count (M7) | |
| Account registrations | Server: `game.accounts` created per day (aggregate count only) | Online realm only |
| First-time players | Server: characters that entered the world for the first time per day | Aggregate only |
| Returning players | Server: accounts that played on 2+ days in the week / day 1, day 7 return | Aggregate only |
| Community engagement | comments, replies, Discord messages per active member, Reddit comment count on our posts | Quality notes beat totals |

Privacy: player data stays on the server. Reports use counts, never names, emails or IP addresses. No third-party trackers on
the game page. Analytics on the website is cookieless and is disclosed on the privacy page.

## Links with UTM tags

Every link we post carries `utm_source`, `utm_medium` and `utm_campaign` so the website analytics can tell which post brought
the visit:

```
https://anniabreen.com/?utm_source=<platform>&utm_medium=<video|post|bio|email>&utm_campaign=<phase>-<series>-<slug>
e.g. ?utm_source=youtube&utm_medium=video&utm_campaign=b-craft-ore-to-blade
```

Platforms: `youtube`, `shorts`, `tiktok`, `instagram`, `reddit`, `discord`, `facebook`, `x`, `email`, `forum`. Phases: `a`–`e`.
The video factory writes the tagged link into each approval sheet.

A paid ad links straight to the game with `utm_content=a` or `b`; the server counts those visitors step by step for each ad
(`docs/server/NEWCOMER_STEPS.md`, "Which ad brought them"). Use those two values for ads only.

## Server-side counts (after launch)

A small read-only report script (to be written when the realm opens; not in this PR) reads aggregate counts from the realm's
database: accounts created, first entries into the world, active accounts per day, day-1 and day-7 return. It never exports
personal data and runs on the server or against a read replica, not against a live player's session.

## Weekly report (every Sunday, from the first week the accounts exist)

Saved as `/mnt/project-files/marketing/reports/<yyyy-mm-dd>.md`:

1. **Headline**: the one thing we learned this week.
2. **Published**: every asset with platform, link, date.
3. **Per asset**: views, retention (avg % viewed), CTR (YouTube), website visits from its UTM link, Discord joins that day.
4. **Funnel**: website visits → Discord joins → playtest sign-ups → accounts → first-time players → returning players (day 7).
5. **What converted**: the top three assets by website visits and by Discord joins per 1,000 views, and what they had in common
   (series, hook, length, platform).
6. **What did not**: the bottom three, and why we think so.
7. **Community**: questions people asked most, complaints, ideas worth a ticket.
8. **Next week**: volume per platform (raise only what converts, cut what does not), series mix, experiments (one at a time).

Rules: compare like with like (a short with a short); give a format at least three posts before judging it; never publish
internal numbers without the owner's say.
