# The official Discord server: plan and setup guide

Asmax asked on 2026-12-16 for a plan for the game's own Discord server. Part A is the plan. Part B is a click-by-click guide
for the owner. The plan is also data: `tools/discord/server.json`, built by `tools/discord/setup.mjs` through a setup bot and the
manual GitHub workflow "Discord server setup" (it waits for the owner's `DISCORD_SETUP_TOKEN` secret). Claude does not create the
server, the bot or any account. The channel list in
[COMMUNITY_DIRECTORY.md](COMMUNITY_DIRECTORY.md) Part 1 is the short version of this file; this file wins where they differ.

---

## Status (2026-12-19)

The server exists (id `1583650437079375986`, owner Asmax) and is built: roles, channels, Community, AutoMod, onboarding with four
questions, rules screening (8 rules), slow mode, raid and DM-spam alerts to `#mod-log`, server description and join messages in
`#general`. Permanent invite: **https://discord.gg/g5gNRxPzNM**. The bot is named "Anniabreen" and **stays in the server**: it also posts
every website news dispatch into `#dev-log` through a webhook it makes itself ("Royal Dispatches"; `tools/site/news_discord.js`,
workflow `news-discord.yml`), so B8 below no longer applies. The look pass (A13) runs with the workflow's **polish** box
(`tools/discord/polish.mjs` + `polish.json`). What still needs the owner is listed in B7.

---

## Part A: the plan

### A1. What the server is for

1. **The home of the community** until and after launch: news first, then questions, guilds, trading and stories.
2. **The feedback line**: bug reports and suggestions in a form we can act on.
3. **The playtest desk**: who tests, when, and what to test.
4. **Where veterans and newcomers meet**, without newcomers being driven off.

It is not a support desk for account problems (those go through the in-game Help menu and a support address) and not a
marketplace for real money.

### A2. Server settings

| Setting | Value | Why |
| --- | --- | --- |
| Name | Anniabreen Online | the game's name |
| Icon | `site/src/img/logo-mark-180.png` (shield mark) | brand |
| Banner / invite splash | `site/src/img/masthead.webp` cropped to 960×540 | real art; needs boost level 2 for the banner, so the splash comes first |
| Community features | **on** (Server Settings → Enable Community) | gives onboarding, rules screening, announcement channels, forum channels, Server Insights |
| Verification level | **Medium** (registered on Discord for 5 minutes) | stops most fresh spam accounts |
| Explicit media filter | Filter messages from **all members** | |
| Default notifications | **Only @mentions** | so people don't mute the server on day one |
| 2FA for moderation | **on** | a stolen moderator account cannot delete the server |
| `@everyone` permissions | cannot mention @everyone/@here, cannot create invites (optional), cannot use external apps in public channels | anti-raid |
| Safety alerts / raid protection | **on**, alerts to `#mod-log` | |
| Invite link | one permanent invite, created by the owner from `#welcome`, never expiring, used everywhere (website, videos, posts) | one link to count joins |

### A3. Categories and channels

| Category | Channel | Type | Who posts | Purpose |
| --- | --- | --- | --- | --- |
| **START HERE** | `#welcome` | text, read-only | staff | What the game is, what is true today (from FEATURE_TRUTH), links to the website and wiki, the permanent invite |
| | `#rules` | text, read-only (also the rules screen) | staff | Code of conduct (A6) |
| | `#support` | text, read-only | Ticket Tool panel | Private tickets: report a player, account help, press and creators |
| | `#faq` | text, read-only | staff | Ten short answers: when, where, price ("not announced"), platforms, what full loot means, Greenhand, what "staged" means in our videos |
| **NEWS** | `#announcements` | announcement | staff | Launch date when confirmed, releases, events. Other servers can "Follow" it |
| | `#dev-log` | announcement | staff | Developer Diaries, weekly progress, patch notes |
| | `#playtests` | announcement | staff | Playtest windows and what to test; pings the Playtester role |
| | `#events` | text | staff | Event schedule (Q&A, launch night, contests) |
| **THE REALM** | `#general` | text | everyone | Everything; slow mode off unless busy |
| | `#new-players` | text | everyone | Newcomer questions; Greenhand Helpers answer first; no gatekeeping |
| | `#pvp-and-the-law` | text | everyone | Fights, name colours, murder counts, the Banner War |
| | `#crafting-and-trade` | text | everyone | Crafting, price checks, in-game trades (no real money) |
| | `#guild-recruitment` | forum | everyone | One post per guild, tags `PvP` `crafting` `new players welcome` `roleplay`; bumping once a week |
| | `#screenshots-and-videos` | media | everyone | Players' own captures; staff pick one a week with permission |
| | `#lore-and-tales` | text | everyone | Lore, stories, roleplay |
| **FEEDBACK** | `#bug-reports` | forum | everyone | Template (A7); tags `new` `confirmed` `fixed` `can't reproduce` `duplicate` |
| | `#suggestions` | forum | everyone | One idea per post; tags `under review` `planned` `not planned` `done`; staff give a reason |
| | `#playtest-feedback` | forum | Playtester role | Feedback during playtest windows |
| **VOICE** | `Tavern` | voice | everyone | Hang-out |
| | `Guild Hall 1`, `Guild Hall 2` | voice | everyone | For groups |
| | `Town Square` | stage | staff speak | Developer Q&A, launch night |
| **STAFF** (private) | `#staff`, `#mod-log`, `#mod-queue`, `#realm-status` | text | staff | Moderation, AutoMod and bot logs, uptime alerts |
| | `#player-alerts` | text | owner and admins | A ping when somebody starts playing (made by the deploy, `docs/server/PLAYER_ALERTS.md`) |

Fourteen public text channels is plenty for launch. Add language channels (`#polski`, `#deutsch`, …) only when at least
twenty active members ask for one.

### A4. Roles

| Role | Colour | Given by | Can |
| --- | --- | --- | --- |
| `Developer` | gold `#c9a24a` | owner | everything; shown separately |
| `Moderator` | burgundy `#6e1f1f` | owner | timeout, delete, manage threads, see staff channels |
| `Greenhand Helper` | green `#2f4a2e` | moderators, for trusted veterans | pin answers in `#new-players` |
| `Playtester` | parchment | onboarding question or staff | see `#playtest-feedback`, pinged by `#playtests` |
| `Content Creator` | blue `#2a4fa8` | staff, after checking the channel | post in a `#creator-corner` later if needed |
| Interest roles: `PvP`, `Crafter`, `Trader`, `Explorer`, `Roleplayer`, `Tamer` | none (no colour) | onboarding | self-chosen, for pings on topic events |
| Platform roles: `PC`, `Mac`, `Phone`, `Steam Deck` | none | onboarding | helps us know where players are |
| Side roles (later, when the Banner War runs online): `Crown's Oath`, `Scarlet Pact` | heraldry colours | self-chosen | flavour only; never moderation power |

Keep moderation power to Developer and Moderator. No role is bought or given for boosting beyond Discord's own booster role.

### A5. Onboarding (Server Settings → Onboarding)

1. **Default channels**: `#welcome`, `#announcements`, `#dev-log`, `#general`, `#new-players`.
2. **Questions** (all optional, multiple choice):
   - *Which platform will you play on?* PC · Mac · Phone · Steam Deck → platform roles.
   - *What do you enjoy?* PvP · Crafting · Trading · Exploring and dungeons · Taming · Roleplay and lore → interest roles and their channels.
   - *Have you played classic isometric sandbox MMOs before?* Yes, a veteran · No, I'm new → new players get `#new-players` pinned first.
   - *Want to join playtests?* Yes → `Playtester` role.
3. **Server guide**: a welcome sign ("Welcome to Anniabreen. Read the rules, pick what you enjoy, and say hello in #general."),
   new-member to-dos: read `#rules`, introduce yourself in `#general`, read the FAQ.
4. **Rules screening** on, using the A6 rules.

### A6. Rules (paste into `#rules` and the rules screen)

1. Be decent. In the game you may be a murderer; here you are a neighbour. No harassment, hate, threats or personal attacks.
2. In-game conflict stays in-game. No call-outs of real identities, no doxxing.
3. No real-money trading, account selling or account sharing.
4. No advertising other games, servers or your own channels outside `#screenshots-and-videos` (your own Anniabreen content is welcome).
5. Bugs and exploits go to `#bug-reports`. Anything that could be abused goes to a Developer by direct message, not in public.
6. Spoilers for new content go behind spoiler tags for the first week.
7. English in public channels unless a language channel exists.
8. Moderators' decisions can be appealed to a Developer by direct message, calmly.

Consequences: a warning, then a timeout (1 hour to 1 week), then a ban. Spam bots and raids are banned straight away.

### A7. Bug reports and feedback flow

Forum post template (pinned and set as the forum's guidelines):

```
Build or version (Options shows it):
Online or offline:
Platform and browser (e.g. Mac, Safari 18):
What happened:
What you expected:
Steps to make it happen again:
Screenshot or clip (optional):
```

Flow: a moderator tags `new` → a developer reproduces → `confirmed` with a link to the GitHub issue (title only, no exploit
detail in public) → `fixed` with the version that fixes it → the post is closed after a week. Exploits never get a public post:
the moderator deletes it, thanks the reporter by DM and passes it to a Developer.

Suggestions: staff answer each within a week with a tag and one sentence. Once a month `#dev-log` lists suggestions that
became `planned` or `done`, crediting the member (with permission).

### A8. Moderation and anti-spam

**Built-in first (no bot needed):**
- **AutoMod** rules (Server Settings → Safety Setup → AutoMod):
  - *Block mention spam*: more than 5 unique mentions → block, timeout 10 min, alert `#mod-log`.
  - *Block spam content* (Discord's spam model) → block and alert.
  - *Commonly flagged words* → block (profanity off or on as the owner likes; slurs on).
  - *Custom keywords* → block and alert: `free nitro`, `nitro gift`, `steamcommunity.com/gift`, `discord.gg/` (outside staff), `@everyone`
    attempts, `cheap gold`, `buy gold`, `account for sale`, `airdrop`, `crypto giveaway`.
  - *Block words in member profile names*: the same scam keywords.
- **Raid protection and DM-spam detection** on; **join activity alerts** to `#mod-log`.
- **Slow mode** 10 s on `#general` and `#new-players` on launch day only.

**Bots** (Asmax asked for all the important ones at as little cost as possible). Discord's own features do most of the work; three
free bots fill the gaps; two of our own webhooks need no bot at all.

| What | Job | Cost | Notes |
| --- | --- | --- | --- |
| Discord AutoMod, Onboarding, Community, raid protection, Server Insights, forum channels, Events | spam and scam filtering, role picking, rules, raid alerts, statistics, bug forums, Q&A scheduling | €0 | built in; set up by our script |
| **Carl-bot** | message and member logs into `#mod-log` (edits, deletions, joins, leaves), timed bans, extra reaction roles if needed | €0 (free tier covers logging, reaction roles, automod, welcome; premium about $8/month only adds levels, which we do not want) | the main helper bot |
| **Wick** | anti-nuke: stops a hijacked moderator account or bot from mass-deleting channels or banning everyone; join-gate against raids | €0 (free tier) | protects the server itself |
| **Ticket Tool** | private tickets: "Report a player", "Account help", "Press and creators"; each opens a private channel with staff | €0 (free tier) | panel in a `#support` channel |
| Our **patch-notes webhook** (`tools/discord/patch-notes.mjs`, Actions → "Discord patch notes") | posts a version's notes to `#dev-log` when the owner runs it | €0 | no bot; webhook URL in a GitHub secret |
| **UptimeRobot** free monitor → Discord webhook | pings `/api/health` every 5 minutes, posts to `#realm-status` (staff) when the realm goes down or comes back | €0 (free plan: 50 monitors, 5-minute checks) | no bot, no Actions minutes |
| Our **setup bot** (Asmax's own application) | builds the server once from `tools/discord/server.json` | €0 | removed from the server after setup |

**Total: €0 a month.** Optional later: Server Boosts (paid by members or the owner) only for a vanity URL and a banner; never needed.
Avoid: MEE6 (most useful features are premium), levelling and economy bots, any bot that asks members to connect wallets or other
accounts. Prices and free-tier limits are as the bots' sites and a 2026 comparison describe them; check each site when adding.

Permissions rule for third-party bots: accept the permissions their invite asks for only if they match the job above; never
Administrator for Carl-bot or Ticket Tool. Wick needs high permissions to undo a nuke, and its role must sit above the roles it
protects. Put every bot's role below `Developer`.

**Moderators:** the owner plus at least one trusted person before launch, ideally one in a US time zone. Moderators need 2FA.

### A9. Posting rhythm

| What | Where | How often |
| --- | --- | --- |
| A news item (release, event, launch date only when confirmed) | `#announcements` | when there is news, at most 3 a week, `@everyone` only for launch |
| Developer progress | `#dev-log` | weekly (Fridays), plus each Developer Diary video |
| Patch notes | `#dev-log` | each version that changes something players see; plain words, from the README section |
| Q&A | `Town Square` stage | every two weeks, 45 min; questions collected in a thread the day before |
| Screenshot of the week | `#screenshots-and-videos` + our social accounts | weekly, with permission |
| Weekly recap | `#general` (pinned) | Sundays |

The GitHub repository is public; a GitHub webhook posting every merge would be too noisy. Patch notes are written by hand from
the README version sections.

### A10. Christmas and launch plan

Ties into [CONTENT_CALENDAR.md](CONTENT_CALENDAR.md). L is launch day, set by the owner.

| When | In Discord | Outside, pointing to Discord |
| --- | --- | --- |
| Day 0 (server opens, about Dec 19–20) | Welcome post, FAQ, rules; first `#dev-log` ("what is true today") | Invite link on the website Community page, in YouTube/TikTok bios and video descriptions |
| Dec 21–23 | Playtester role opens; first Q&A announced | "Join the Discord for playtests" end card on shorts (only once the server exists) |
| Dec 18 – Jan 6 (Hearthwake, the in-game winter event) | Hearthwake screenshot contest: best winter screenshot from the game; prize an in-game keepsake title, no real-world value | Seasonal short and season's greetings card on X and Facebook |
| Dec 24–26 | Low-key: one greeting post, moderators on rota | — |
| L−3 | Launch date announced in `#announcements` (only when the owner confirms) | the same on every platform |
| L−1 | Launch-night event posted: meet at Abeerdoom's fountain, a developer walks the group to the Mynoc forge (official, labelled) | |
| L | `@everyone` launch post with the Play link the owner approves; slow mode on; staff in `#new-players` and `#bug-reports` | Launch posts on every platform |
| L+1 to L+7 | Daily `#dev-log` note on fixes; launch-night clips from players (with permission) | Developer Diary #2 |

Paid "ads" are not planned (owner decision M8 in [MASTERPLAN.md](MASTERPLAN.md)). If the owner later buys promotion, it points to
the website, and the website points to Discord.

### A11. Links with the website and the game

- **Website**: the Community page and the FAQ carry the permanent invite https://discord.gg/g5gNRxPzNM, and the footer links to it.
  Videos and captions still say "Visit anniabreen.com" (owner, 2026-12-18): the site is the one address we advertise.
- **Discord sign-in for game accounts** ([PR #588](https://github.com/Shardfall-Dev/Shardfall/pull/588), open): players can sign in
  to their game account with Discord. That is a Discord *application* (OAuth) and is separate from the *server*: signing in does not
  join the server and does not read it. Keep them separate at launch. Later options (owner call, not built): offer a "join our
  Discord" button after sign-in (needs the `guilds.join` scope and a bot in the server), or Discord **Linked Roles** to show a
  verified "Player" role.
- **In the game**: the in-game Help menu can mention the Discord with the invite link once the owner wants it (small change, later).
- **Important for messaging**: PR #588 also makes the public realm online-only (`ONLINE_ONLY`) when it launches. Discord copy must
  not promise a single-player mode after launch.

### A12. What we measure

Joins per day and from which invite (Server Insights), members still there after 7 days, messages per active member, bug reports
that became fixes, playtest sign-ups. Into the weekly report ([ANALYTICS.md](ANALYTICS.md)).

### A13. Look and closed channels (`tools/discord/polish.json`)

- **Look.** Categories and channels carry an emblem (`📜│rules`, `💬│general`, `🍺 Tavern`) and a topic in the game's voice. `#welcome`,
  `#rules` and `#faq` hold embed posts in the gold game colour (`#c9a24a`) under painted header banners (`marketing/discord/header-*.jpg`,
  cut from the Instagram triptych painting), one field per rule or question, pinned. Re-running replaces only the bot's own posts.
  Every later bot post (news, patch notes) uses the same colour. The scripts find channels by their plain name, so emblems may change.
- **Announcements.** Each `#announcements` post is a file in `tools/discord/announcements/` (gold embed, painted header made by
  `python3 tools/discord/header.py <painting> marketing/discord/header-<name>.jpg "Title" "Subtitle"`). It is posted by the
  workflow's **announce** input (`tools/discord/announce.mjs`), once only, after the owner has approved that post and the site
  dispatch it links to is live. Videos and posts point to anniabreen.com; the public realm is "Coming soon™".
- **Dates are the day it goes live** (owner, 2026-12-23). An announcement's text writes `{date}`, filled the day it is posted;
  `announce.mjs` refuses a written-out date in the text or a date in the header's file name, and `header.py` refuses a dated
  subtitle, so header art never carries a date. A wrong post is corrected in place, never posted twice: tick **edit** with the
  same **announce** file (or **dispatch** file for `#dev-log`), and the post changes without a new ping.
- **Closed until people come.** A server of empty rooms looks dead, so these are hidden from `@everyone` (Developer and Moderator still
  see them, nothing is deleted). Open one by removing the `@everyone` "View channel" deny in its permissions, and take it out of
  `closed.channels` in `polish.json`:

| Channel | Open when |
|---|---|
| `#pvp-and-the-law`, `#crafting-and-trade`, `#lore-and-tales` | about 50 members, or when `#general` gets several threads on one of them a day |
| `#guild-recruitment`, `#events`, voice `Guild Hall 1/2`, stage `Town Square` | about 150 members, or when the first guilds form / the first event is planned |
| `#playtests`, `#playtest-feedback` | the day the first closed playtest is announced |
| `#support` | once Ticket Tool (B9 step 24) has its panel in it |

Open at launch day at the latest: everything but the staff category.

---

## Part B: setup guide for the owner (about 45 minutes)

One step at a time. Do them in order; each says where to click. The script does the long part (channels, roles, permissions, rules,
onboarding, AutoMod, first posts); you do what only the owner can: create the server and the bot, and click the invites.

### B1. Your account (2 minutes)
- [ ] 1. Discord → **User Settings** (cog, bottom-left) → **My Account** → **Enable Two-Factor Auth**. The owner's account must never be lost.
- [ ] 2. User Settings → **Advanced** → turn on **Developer Mode** (lets you copy ids).

### B2. Create the empty server (2 minutes)
- [ ] 3. Left bar → **+ Add a Server** → **Create My Own** → **For a club or community**.
- [ ] 4. Name: `Anniabreen Online`. Icon: `site/src/img/logo-mark-180.png` (download it from GitHub). Click **Create**.
- [ ] 5. Right-click the server icon → **Copy Server ID**. Keep it for step 14.

### B3. Create the setup bot (5 minutes)
- [ ] 6. Open https://discord.com/developers/applications → **New Application** → name `Anniabreen Setup` → accept the terms → **Create**.
- [ ] 7. Left menu **Bot** → **Reset Token** → **Yes, do it!** → **Copy**. This is the bot's password: paste it only into GitHub in step 11, nowhere else.
- [ ] 8. On the same page: turn **Public Bot off** (only you can add it). Leave the three "Privileged Gateway Intents" off (the script does not need them).

### B4. Add the bot to your server (2 minutes)
- [ ] 9. Left menu **OAuth2** → **URL Generator** → tick **bot** → under Bot Permissions tick **Administrator** (the setup needs it once; the bot is removed in step 21).
- [ ] 10. Copy the generated URL at the bottom, open it in your browser, choose **Anniabreen Online**, **Continue**, **Authorize**.

### B5. Put the token in GitHub (2 minutes)
- [ ] 11. GitHub → Shardfall-Dev/Shardfall → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** → Name
  `DISCORD_SETUP_TOKEN`, Secret: the token from step 7 → **Add secret**.

### B6. Run the setup (5 minutes)
- [ ] 12. GitHub → **Actions** → **Discord server setup** (left list) → **Run workflow**.
- [ ] 13. Branch `main`, paste the server id from step 5, leave **apply unticked** → **Run workflow**. Open the run: the log lists every
  role, channel and rule it would create. Nothing has changed yet.
- [ ] 14. Run it again with **apply ticked**. In about a minute the server has its roles, channels, permissions, Community, onboarding,
  AutoMod rules and the first posts in #rules, #welcome and #faq. Any "WARN" line in the log is a step to do by hand: tell Claude the line.
  Running it again later is safe: it only adds what is missing.

### B7. Finish by hand (10 minutes)
- [ ] 15. Server Settings → **Safety Setup**: turn on **Require 2FA for moderator actions**, **raid protection** and **DM spam** alerts; alerts
  channel `#mod-log`. (Discord allows these only to the owner.)
- [x] 16. (done by the script, 2026-12-19) Server Settings → **Safety Setup → Rules Screening** (members accept the rules before speaking): paste the rules from `#rules`.
- [ ] 17. Server Settings → **Onboarding**: check the four questions and the Server Guide; add the welcome sign "Welcome to Anniabreen. Read the
  rules, pick what you enjoy, and say hello in #general." and the to-dos (read #rules, say hello in #general, read #faq). Turn it on if it is not.
- [x] 18. (done by the script: https://discord.gg/g5gNRxPzNM) `#welcome` → **Invite People** → **Edit invite link** → Expire **Never**, Max uses **No limit** → **Generate** → copy. Send this link to
  Claude in the project: it goes on the website Community page, video descriptions and bios.
- [ ] 19. Right-click your own name in the member list → **Roles** → give yourself **Developer**. Invite one trusted person as **Moderator**
  (ask them to turn on 2FA).
- [ ] 20. Server Settings → **Widget**: leave **off** for now.

### B8. Remove the setup bot (1 minute)
- [ ] 21. Member list → right-click **Anniabreen Setup** → **Kick**. Then in GitHub delete the `DISCORD_SETUP_TOKEN` secret (or, in the developer
  portal, **Reset Token** so the old one stops working). If you ever want to run the setup again, add it back with steps 7–11.

### B9. Add the free bots, in this order (10 minutes)
Each bot's invite opens Discord's "add to server" page: choose **Anniabreen Online**, check the permissions, **Authorize**, then do the bot's
two settings below. All three are free.
- [ ] 22. **Wick** (anti-nuke, anti-raid): invite from its official site (wickbot.com). After adding: Server Settings → Roles → drag the
  **Wick** role just below **Developer**. In the server type `/setup` (or follow its dashboard) and turn on anti-nuke and the join gate with
  default settings; logs to `#mod-log`.
- [ ] 23. **Carl-bot** (logs, timed bans): invite from carl.gg → log in with Discord → choose the server → **Logging**: send message edits,
  deletions, member joins and leaves to `#mod-log`. Leave its levels and premium off. Drag its role below **Wick**.
- [ ] 24. **Ticket Tool** (private tickets): invite from tickettool.xyz → its dashboard → create a panel in a new channel `#support` (the setup script
  made it in START HERE; members can read but not post) with three buttons: "Report a player", "Account help", "Press and creators"; staff role
  **Moderator**, transcripts to `#mod-log`.

### B10. Our two webhooks (5 minutes)
- [ ] 25. Patch notes: `#dev-log` → **Edit Channel** → **Integrations** → **Webhooks** → **New Webhook** → name `Patch notes` → **Copy Webhook URL**
  → GitHub → Settings → Secrets → Actions → new secret `DISCORD_DEVLOG_WEBHOOK` with that URL. To post: Actions → **Discord patch notes** →
  version (e.g. `v0.312`), first unticked to read the text, then ticked to send. (If the repository goes private, also add a repository
  *variable* `PATCH_NOTES_URL` with a public notes page, e.g. the website's news page.)
- [ ] 26. Realm status (after the realm is up): `#realm-status` → Integrations → Webhooks → **New Webhook** → copy URL. At uptimerobot.com
  (free account) → **Add New Monitor** → HTTP(s), URL `https://play.anniabreen.com/api/health`, every 5 minutes → **Alert Contacts** →
  add a **Discord** contact with the webhook URL. Staff now see when the realm goes down or comes back.

### B11. Tell Claude
- [ ] 27. Tell Claude in the project that the server is ready and paste the invite link. Claude updates the website Community page, the press
  kit, the calendar and video end cards in a PR, and can draft the first `#dev-log` post for you to approve.

Later (not needed for launch): a vanity URL (needs boost level 3), Banner War side roles when the war runs online, a "join our Discord"
button after Discord sign-in (owner call, A11).
