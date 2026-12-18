# Anticheat audit (2026-12-18, main v0.324)

Internal engineering record. Owner question (Asmax, 2026-12-18): "Any anticheat that will work on PC, Mac, phones etc?"

**Answer in one line:** installed anticheat (Easy Anti-Cheat, BattlEye, Vanguard) only runs inside installed PC games; nothing of
the kind runs in a browser or on a phone, and the game's code is public, so hiding or scrambling the client would stop nobody. For a
browser MMO the anticheat is the server: it decides every step, swing, spell, loot drop, trade and skill gain, so a modified
client can ask for things but never make them happen. This audit checked that, closed the gaps it found, and added flags for
the cheats a server cannot simply refuse (scripts and bots). It works the same on every device because none of it runs on the
device.

## What the server already enforces (checked in main)

| Cheat | Status | Where |
| --- | --- | --- |
| Speed hack, teleport, walking through walls | Refused: the client sends only direction intents (one per tick); the server simulates every step with the shared movement and collision rules and never takes a position or speed from a client. Flooding intents is flagged (`input_flood`, high). | `World` movement, `shared/movement.js`, `gm/watch.ts` |
| Attack or cast faster, further, through walls | Refused: swing timers, reach, stamina, mana, reagents, precast hold and line of sight (town walls and shut doors since O-01) are the server's. Peace stance refuses swings. | `world.ts`, `SF_COLLISION.sightCut` |
| Making gold or items (dupes) | Refused: items have server ids; split/merge/drop/take, trades (one pair transaction with a conservation check), vendors, banks, crafting outcomes and loot are the server's; a deleted or deleting character cannot write items (PL-05 F-01/F-02). | `characters`, `trade`, `ledger` |
| Fast skill gains | Gains happen only on the server's own skill checks; fast gainers are flagged (`skill_gain`). | `world.ts` `learned` |
| Message flooding / server overload | 20 messages a second per connection (bucket of 40), closed after repeated abuse; 16 KiB frames; strict message schemas; admission caps per account, address and realm. Flagged (`action_flood`). | `realtime/gateway.ts`, `shared/protocol.js` |
| Old or modified game build | A client built from other rules is refused at hello (`release_mismatch`). | `release.ts` |
| Many accounts from one place, failed sign-ins, GM password guessing | Flagged (`accounts_per_ip`, `signin_failed`, `gm_signin_failed`); GM sign-in needs the allow-list and a two-factor code. | `gm/watch.ts`, `gm/routes.ts` |
| Acting on a cheater | GM panel: review flags, mute or suspend (PL-11-01). Nothing is ever banned automatically. | `gm/suspicions.ts`, `gm/sanctions.ts` |

## Gaps found and fixed in this PR

| # | Gap | Fix | Test |
| --- | --- | --- | --- |
| A-1 (PL-05 O-04) | Every per-address limit (API rate limits, sign-in limit, the WebSocket per-address cap) used the full IPv6 address. A phone or home line owns a whole /64, so a script could step round any limit by changing the last half of its address. | One helper, `server/src/ops/addr.ts` (`addrPrefix`, `rateKey`): IPv6 counts by its /64 everywhere (rate limits, admission, the moderators' and banner war's address hashes). | `tests/server/unit/anticheat.test.ts`, `admission.test.ts` |
| A-2 (O-05) | `resync` had no pace of its own; each one rebuilds several realm-wide lists, so a modified client could load the server 20 times a second. | One resync per 2 s a connection (`RESYNC_GAP_MS`); the ones in between fold into one answer when the gap ends (a client that lost its place still recovers). Counted in `/api/metrics` (`counters.resyncPaced`). | `tests/server/net-order.test.ts` |
| A-3 (O-07) | Online, a ghost's speech reached living players in clear text (offline it is moans unless Spirit Speak), so a dead player could scout and report in game, and any client could read it. | The server sends the living a moan; ghosts and characters with Spirit Speak open hear the words. The words never leave the server for anyone else. | `tests/server/net-order.test.ts` |
| A-4 | No sign of bots or scripts: a macro running unattended, or a bot program playing, looked like any player. | Two new flags (moderator review only, never automatic): `machine_cadence`, one kind of command sent 40 times in a row with a spread under 8 ms (no human hand is that even; timed on arrival, so network jitter can only hide a script, never make a person look like one), and `marathon`, an account active 18 of the last 24 hours. Limits are host secrets like the others (`SUSPICION_THRESHOLDS`). Migration `20261218150000_suspicion_bot_signals.sql` widens the table's signal check. | `tests/server/unit/anticheat.test.ts`, `tests/server/suspicions.test.ts` |
| A-5 | Nothing stopped a sign-in bot or an account farm at the door beyond the per-address rate limit. | Optional **Cloudflare Turnstile** ("I am human") on email sign-up, sign-in and password reset, verified on the server. **Off until the owner sets `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`** (free in the Cloudflare dashboard; steps in `docs/server/DEPLOYMENT.md` §3b). Works in every browser: PC, Mac, phones, Steam Deck. Google, Apple and Discord sign-in are unchanged. | `tests/server/unit/anticheat.test.ts`, `tests/server/captcha.test.ts` |

The load-test verdict sets `machine_cadence` and `marathon` aside: load bots are scripts on timers that play for hours, so those
flags on them are the detector working (`BOT_PATTERN_SIGNALS`, `tests/server/load/verdict.ts`).

## Still open (not cheats a client can force; low)

- PL-05 O-06: door changes go to every viewer in the realm (a modified client learns of doors opening far away). Send to viewers
  in range only.
- PL-05 O-08 (vendor lock-out in a co-owned house) and O-09 (a few world claims saved outside the claimer's transaction): from the
  PL-05 audit, unchanged here.
- Visibility leaks in general: the server sends actors within the interest radius, so a modified client could draw a wider view
  or show hidden-but-sent details. Hidden and stealthed characters are already left out of what others receive; a full
  "send only what this character could see" pass is a larger job, worth doing before a public PvP launch.

## Owner calls (flagged, nothing decided here)

1. **Is unattended macroing or a bot program against the rules?** Classic play allows macroing paced by each action's own cooldown
   (`SK.POLICY.antiMacro` false). The new flags only show a moderator who to look at; what they do then is a rules question.
2. **Turn on Turnstile?** It needs the two keys from the Cloudflare account (free). Recommended before the public launch.
3. **Real limits:** set `SUSPICION_THRESHOLDS` as a Fly secret (public defaults are for development).

## How it was checked

Unit suite (`npm run test:unit`) and the server suites touched (`captcha`, `suspicions`, `net-order`, `realtime`, `admission`,
`pl05-security`, `characters`, `banner`) against PostgreSQL 16, Supabase Auth and Mailpit from `server/dev/docker-compose.yml`.
`auth.test.ts` "Google / Apple plumbing" fails the same way on main without these changes (local Auth container has no Google
provider set up); it is not touched here. Nothing was sent to staging or production.
