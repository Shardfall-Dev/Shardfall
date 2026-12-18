# Suspicious-activity log (PL-03-06)

The online server keeps a log of activity that a moderator should look at: gold or items gained very fast, skill gains faster
than play allows, a stream of trades, a client sending movement or actions faster than the game runs, many failed sign-ins,
wrong Game Master passwords, and many accounts from one address. **It never acts by itself.** A moderator reviews each flag in
the online GM panel, marks it reviewed with a note, and may mute or suspend the account there ([SANCTIONS.md](SANCTIONS.md)).

Code: `server/src/gm/watch.ts` (the counting, pure), `server/src/gm/suspicions.ts` (the table and the GM routes). Table
`game.suspicious_activity` (additive migration `20261217040000_suspicious_activity.sql`). GM panel: `src/online.js`
(`onGmSuspicionsHtml`). Tests: `tests/server/unit/suspicion-watch.test.ts`, `tests/server/suspicions.test.ts`.

## Signals

Each signal is a count per subject over a sliding window. When the window's total reaches the limit, one row is written; the
same signal and subject is not flagged again until a whole window has passed.

| Signal | Subject | What is counted | Severity |
| --- | --- | --- | --- |
| `gold_gain` | character | Gold gained from a source (loot, shop sales, quests, work orders, …), from another character (a trade) or off the ground, **less** gold the character put down on the ground. Not counted: cashed bank notes, GM grants, the journal's opening and reconcile rows, gold taken back from one's own vendor, house or contract escrow. | review |
| `item_gain` | character | Items (not gold) that came to the character from somewhere else (a pile, remains, a chest, another character, a vendor), less items it put somewhere else. Made or gathered items are not counted: the actions pace them. | review |
| `skill_gain` | character | Skill and stat gains by use. A paid lesson at a trainer is not counted. | review |
| `trade_churn` | character | Completed trades and player-vendor deals it took part in. | review |
| `input_flood` | character | Movement intents its client sent. The tick is 20 a second, so 1,200 a minute is all a client can use; a speed hack can only send more (the server simulates every step and never takes a position or speed from a client). | high |
| `action_flood` | account | Messages refused by the connection's rate limit. | review |
| `signin_failed` | hashed address | Wrong email-or-password sign-ins. | review |
| `gm_signin_failed` | account | Wrong Game Master passwords and wrong authenticator codes (a missing code or an authenticator not set up yet is not counted). An account that is not a GM trying counts too. | high |
| `accounts_per_ip` | hashed address | Different accounts that entered the world from the address. Households, schools and cafés share one, so this is only ever a reason to look. | review |
| `machine_cadence` | character | (anticheat audit 2026-12-18) One kind of command sent 40 times in a row at intervals no human hand keeps: a spread under 8 ms around a mean of at least 250 ms (`CADENCE` in `watch.ts`). A script on a timer does that; a person reacting to the game does not. Timed on arrival, so network jitter can only hide a script, never make a person look like one. Walking, pings, resyncs and hotbar saves are not judged. | review |
| `marathon` | account | (same) Minutes the account sent gameplay commands in (walking included). The default flags 18 active hours in 24: an unattended macro or a shared account, rarely one person. | review |

The gold, item and trade signals read the economy journal's character rows as they are recorded (`Ledger.observe`), so they see
exactly what the journal records. Skill gains and movement intents come from the world (`World.watch`), action floods,
addresses and the bot-pattern signals (`SuspicionWatch.acted`) from the gateway, failed sign-ins from the sign-in routes.

Whether scripted or round-the-clock play is against the rules is the owner's call (macroing paced by each action's own server
cooldown is classic and allowed, `SK.POLICY.antiMacro` false). These two signals only show a moderator who to look at.

## Limits are a host secret

`SUSPICION_THRESHOLDS` is JSON, read at start; any signal it leaves out keeps its default, and anything malformed stops the
server (a typo must never switch a signal off quietly):

```
SUSPICION_THRESHOLDS={"gold_gain":{"limit":50000,"minutes":60},"input_flood":{"limit":1800,"minutes":1}}
```

`limit` is at least 1; `minutes` is a whole number from 1 to 10080 (a week). The defaults in `watch.ts` (`DEFAULT_THRESHOLDS`)
are public, so they are for development and tests only: a public limit is one a cheat can stay just under. Without the secret,
production still runs on the defaults, logs a warning at start, and `/api/metrics` shows `suspicion.secretThresholds: false`;
the GM panel says so too. Set the real limits as a Fly secret (`fly secrets set SUSPICION_THRESHOLDS='…'`), never in the repo.

Tune them from the flags: a limit that flags honest play is too low; one that never flags anything in a busy week may be too high.

## Addresses

Addresses are never stored in the clear. A subject or detail address is `a:` + the first 16 hex characters of an HMAC-SHA256
under `SUSPICION_ADDR_SECRET` (else `BANNER_ADDR_SECRET`, else a random key for this process), IPv6 by its /64. Set one of the
secrets so a hash means the same address across restarts. Loopback addresses (127.0.0.0/8, ::1) are ignored: on the host every
address is a player's (behind Cloudflare and Fly, with `TRUST_PROXY`), and the load bots and tests all come from loopback.

## Reviewing (GM routes)

| Route | Permission | What it does |
| --- | --- | --- |
| `GET /api/gm/suspicions?all=0|1&signal=&accountId=&limit=` | `read` (observer and up) | The flags, newest first (open ones unless `all=1`), with the character's name, the account's characters and any sanction in force; `open` counts by signal; `watch` the aggregate counters. Audited `gm.suspicions_read`. |
| `POST /api/gm/suspicions/:id/review {note}` | `sanction` (moderator and up) | Marks the flag reviewed with what was found (3–1,000 characters, kept). 409 if already reviewed. Audited `gm.suspicion_review`. |

Acting on a flag is a sanction: the panel's **Mute or suspend…** fills the character into the sanctions form. A flag never
changes anything for the player.

## Alerts

- Every flag is a `warn` log line `suspicious activity` with the signal, severity, account and character ids, value and limit
  (no address).
- `/api/metrics` carries `suspicion: { secretThresholds, flags, suppressed, sinkErrors, bySignal, tracked }`: counts only,
  nothing about a player. The realm watch (PL-03-01) can alert when `flags` rises, especially `bySignal.input_flood` and
  `bySignal.gm_signin_failed`.

## Memory, restarts and retention

Counters live in memory, bucketed per minute, and start again after a restart (a flag already written stays); windows nobody
touched for a day are dropped hourly. Writing a flag never waits inside a game transaction: a failed write is logged and counted
(`sinkErrors`). Rows: a reviewed one is deleted 180 days after review, an unreviewed one after a year (hourly purge); an
account's rows go when the account is deleted.

## Bot soak

The acceptance asks for no false positives in a 2 h bot soak (`npm run test:soak -- --mode soak --bots 100 --hours 2`). The
soak reads `/api/metrics`; its report now carries `suspicion` (flags by signal) and the run fails if any flag is raised.
Against a hosted staging realm (`load-staging.yml`, `soak-staging.yml`) every bot connects from the one GitHub runner, so
`accounts_per_ip` flags the runner's address, not the bots' play: for a hosted target only, the verdict sets that one signal
aside (it stays in the report). Every other signal, flags the per-signal counts do not explain, and every flag on a local or
in-process target still fail the run (`tests/server/load/verdict.ts` `suspicionFlags`, `tests/server/unit/load-verdict.test.ts`).
Load bots are scripts on timers that play for hours, so `machine_cadence` and `marathon` flagging them is the detector working,
not a false positive: the verdict sets those two aside on every target (`BOT_PATTERN_SIGNALS`; they stay in the report).
