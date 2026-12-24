# Deploying the Shardfall server

Nothing in this repository creates paid resources. This is a guide for the repository owner. Prices change: check them before
you sign up (figures below were read from the providers' pricing pages in November 2026).

## What runs where

| Piece | Recommended | Why |
| --- | --- | --- |
| Identity + database | **Supabase** project (Free to start, Pro when it matters) | managed Auth (email, Google, Apple) and PostgreSQL in one place |
| Game server (HTTP + WebSocket, always on) | **Fly.io** Machine, `shared-cpu-1x` 256–512 MB, one region near the database | long-lived WebSockets, TLS included, per-second billing |
| Static game | GitHub Pages (as today) | offline play only; the server also serves the game for online play |

Supabase Free: 50,000 monthly active users, 500 MB database, 2 projects, **projects pause after a week of inactivity** and have
no backups — fine for the alpha, not for real players. Pro (from $25/month): 8 GB database, daily backups (7 days), no pausing.
Fly.io: a `shared-cpu-1x` 256 MB Machine is about $2.19/month running all month (plus a dedicated IPv4 if you want one; the
shared IPv4 / IPv6 are free). Alternatives that keep WebSockets alive: Railway, Render (paid instance — free instances sleep),
any small VPS with Caddy. Serverless platforms (Vercel / Netlify functions, Cloudflare Workers without Durable Objects) do
**not** fit: the gateway holds connections and runs a tick.

## 1. Supabase project (one per environment: staging, production)

1. Create the project (region near your players). Note: Project URL, publishable/anon key, secret/service_role key, the
   database connection string (Settings → Database; session pooler or direct connection on port 5432 — the server uses
   ordinary sessions and advisory locks, so not the transaction pooler on 6543).
2. Authentication → Sign In / Providers → Email: enable, **Confirm email on**, minimum password length 10.
3. Authentication → URL Configuration: Site URL `https://play.your-domain`, Redirect URLs `https://play.your-domain/api/auth/callback`
   and `https://play.your-domain/?online=account` (staging gets its own entries). Nothing else.
4. Authentication → Emails → SMTP: configure a real sender (Supabase's built-in mailer is rate limited and meant for testing).
5. Authentication → Settings: enable **manual identity linking** if you want players to link Google/Apple to an existing account.
6. Apply the schema: `DATABASE_URL=… npm run migrate` from your machine or as a release step (or `supabase db push`).

## 2. Google sign-in (optional)

Needs a Google Cloud project. APIs & Services → OAuth consent screen (app name, support email, your domain); Credentials →
OAuth client ID → Web application; Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`. Paste the
client id and secret into Supabase → Providers → Google, enable it, then set `OAUTH_GOOGLE_ENABLED=true` on the server.

## 2b. Discord sign-in (optional)

Discord Developer Portal → New Application → OAuth2: copy the Client ID, reset and copy the Client Secret, and add the redirect
`https://<project-ref>.supabase.co/auth/v1/callback`. Paste both into Supabase → Authentication → Sign In / Providers → Discord,
enable it, then set `OAUTH_DISCORD_ENABLED=true` on the server (GitHub environment variable for the phone deploy).

## 3. Sign in with Apple (optional)

Needs a paid **Apple Developer Program** membership. In Certificates, Identifiers & Profiles: an App ID with Sign in with Apple;
a **Services ID** (this is the web client id) with domain `<project-ref>.supabase.co` and return URL
`https://<project-ref>.supabase.co/auth/v1/callback`; a **Sign in with Apple key** (.p8). Generate the client-secret JWT from the
key (Supabase's Apple guide has a generator), paste Services ID and secret into Supabase → Providers → Apple, then set
`OAUTH_APPLE_ENABLED=true`. **The Apple client secret expires every 6 months** — put the rotation in a calendar; when it lapses
Apple sign-in fails with `invalid_client`. Apple shares the name only on the first sign-in and may give a private relay address:
the game handles both (display name optional, relay addresses accepted).

## 3b. "I am human" check at sign-in (optional, Cloudflare Turnstile)

Free. Cloudflare dashboard → **Turnstile** → *Add widget*: the game's hostname(s), widget mode **Managed**. It gives a **site key**
and a **secret key**. Set both on the realm (`fly secrets set TURNSTILE_SITE_KEY=… TURNSTILE_SECRET_KEY=…`); one without the
other stops the server at start. Email sign-up, sign-in and password reset then show the check and the server verifies each token
with Cloudflare (`server/src/auth/captcha.ts`); Google, Apple and Discord sign-in are not affected. Works in every browser (PC,
Mac, phones, Steam Deck). **Do not also turn on captcha in Supabase → Auth → Bot protection**: a token is good once, and the
server spends it. Leave both keys unset to switch it off. `/api/metrics` `captcha` shows passed / failed / unavailable counts.

## 4. The server on Fly.io

Use the files in `server/deploy/` rather than `fly launch` (which makes a second Machine and its own fly.toml). The click-by-click
order is in [LAUNCH.md](LAUNCH.md):

```sh
fly apps create shardfall-realm                 # the name in server/deploy/fly.production.toml
server/deploy/deploy.sh secrets production      # server/deploy/.env.production (template: secrets.example.env), checked first
server/deploy/deploy.sh deploy production       # or Actions → Deploy server
fly certs add play.your-domain -a shardfall-realm   # then the _fly-ownership TXT and the CNAME, proxy on + CF_ORIGIN_SECRET (LAUNCH.md)
```

`fly.production.toml` sets `NODE_ENV=production`, `TRUST_PROXY=1` (one hop: Fly's proxy appends the player's address to
X-Forwarded-For, and `true` would believe the left-most entry, which the client writes), `kill_timeout` 30 s, the
`/api/health` check and `release_command = "npm run migrate"`. `deploy.sh` deploys with `--ha=false` and fails if the app
then has more than one Machine. Supabase signs its database certificates with its own root CA: put it in `DATABASE_CA_CERT`
(the image's entrypoint makes Node and `pg_dump` trust it), or `DATABASE_SSL=verify` fails with "self-signed certificate in
certificate chain".

In `fly.toml` keep one Machine always running (`min_machines_running = 1`, `auto_stop_machines = "off"`): stopping it would drop
every WebSocket. Health check path `/api/health` (it also names the `build` and `commit` the realm runs); readiness (database + Auth reachable) is `/api/ready`. One Machine is the
supported topology for now — presence lives in memory, so a second Machine would split the lobby.

**Memory and garbage collection.** The entrypoint gives Node a larger space for new objects by machine size (64 MB from 2 GB of
memory, 32 MB from 1 GB, Node's own choice below that); `NODE_NEW_SPACE_MB` sets it by hand, `0` leaves it to Node. It costs up to
three times its size in memory. On a machine with one processor the server also gives Node's background threads the lowest
priority (`server/src/background.ts`), so they work between ticks; `lowered` in the "server ready" log line is how many it moved;
`NODE_BACKGROUND_NICE=0` switches that off.

Release order: `npm run migrate` (migrations are additive and run under an advisory lock; Fly runs it as the release command,
and a failed migration leaves the running server alone) → the one Machine is replaced (`strategy = "rolling"`; never bluegreen
or canary, which run two processes on one realm). Fly's health check only takes a failing Machine out of routing; it does not
restart it, so a stalled tick (503) still needs `fly machine restart` (RUNBOOKS.md). On shutdown
the server tells connected clients it is restarting (`kicked: server_restart`) and they reconnect.

**Warning players before a deploy.** `deploy.sh deploy` and `deploy.sh settings` (so the *Deploy server* workflow too) tell everyone
online "The server restarts for an update in 5 minutes.", four minutes later "… in 1 minute.", and restart a minute after that.
The image is built first, so the time given holds (the migration then adds up to about a minute); a build that fails warns nobody.

- Nobody online: no wait. Everyone left after the first notice: the rest of the wait is skipped.
- Nothing to set up. The script asks on the Machine itself (`fly ssh console`, with the `FLY_API_TOKEN` the deploy already has) and
  `server/src/ops/restart-notice.ts` answers only calls from the Machine that carry a key derived there from `SESSION_ENCRYPTION_KEY`.
  From outside, the address is a 404. All it can do is say those two sentences and count the players connected.
- A notice that cannot be sent never stops a deploy: the run shows a warning and goes on. If only the second one fails, the time
  the players were given is still waited out. A running server from before this feature is deployed as it always was, without a warning.
- An urgent fix: tick **skip_warning** in the workflow (or `SKIP_WARNING=true`), which also goes back to the one-step build and deploy.
- Test: `tests/server/restart-notice.test.ts` runs the real `deploy.sh`, with a stand-in for flyctl, against a real server and players.

**The living world (step 1, [LIVING_WORLD.md](LIVING_WORLD.md)).** The server keeps the world's own state in
`game.world_state` and restores it at start, so:

- Run `npm run migrate` before the first deploy of this version. Without the table the server refuses to start (it never
  starts a fresh world over a saved one it cannot read).
- Run **exactly one Machine per realm**. A newer process takes the realm's epoch at boot; the older one is fenced at its next
  save, stops saving the world and reports 503 on `/api/health` so the host stops it. During a deploy that is the wanted
  hand-over; two Machines left running would keep replacing each other.
- The world lives only while a process runs. For "the world goes on with nobody playing" the Machine must be always on
  (no auto-stop, `min_machines_running = 1`). Time the server was down is caught up at the next start, within caps.
- Shutdown saves the world last, after every character.

## 5. Operations

- **TLS**: terminated by Fly (or your proxy). `PUBLIC_URL` must be `https://` in production; the server refuses otherwise, sets
  `Secure` / `__Host-` cookies and HSTS, and the client uses `wss://`.
- **Secrets**: only in the host's secret store. Never in the repository, the static build, logs or URLs.
  `SESSION_ENCRYPTION_KEY` rotation signs everyone out. Rotate the service_role key from the Supabase dashboard if exposed.
- **Backups** ([BACKUPS.md](BACKUPS.md), MP-09-03): `npm run db:backup` takes one consistent snapshot of the game's data with
  a manifest (SHA-256, migrations, a fingerprint of every table and each realm's economy); `npm run db:restore` restores only
  into an empty database and refuses anything that does not match; `npm run db:drill` does both against a scratch database.
  `.github/workflows/backup.yml` runs it daily, encrypted with age, to Cloudflare R2, and drills a restore of the newest
  copy monthly (`server/deploy/backup-offsite.sh`; switched on in LAUNCH.md step 6). Supabase Pro's own daily
  backups (7 days) are a second copy; Supabase Auth users are backed up with the project, not by this tool.
  Incidents (database down, dupe, leaked secret, split brain, saving behind): [RUNBOOKS.md](RUNBOOKS.md).
- **Metrics**: `/api/ready` reports database / Auth reachability, open connections, present characters, takeovers,
  reconnects, refused messages, world ticks and tick overruns. Fly's dashboard shows request rates and memory; logs are JSON
  (pino) with request ids and no secrets.
- **Abuse**: rate limits are per IP (sign-in 10/min, overall 300/min) and per session (character creation). Behind a proxy set
  `TRUST_PROXY` to the number of proxies in front (Fly.io: `1`) so the real client IP is used; `true` trusts every
  X-Forwarded-For entry, including ones the client wrote itself. Game sockets (MP-01-03): at most 3 per account (`WS_MAX_PER_ACCOUNT`), 30 per
  client address (`WS_MAX_PER_IP`; without `TRUST_PROXY` behind a proxy every player shares the proxy's address and the 31st is
  refused), 2000 per process (`WS_MAX_CONNECTIONS`, answered 1013 "server full"), and a socket must say hello within 10 s
  (`WS_HELLO_SECONDS`). Of the process's places, the last 12 (`WS_RESERVED_PLACES`; a tenth when the total is under 120) are kept
  for players who dropped and are coming back, meaning their character is still in the world, and the last 2 of those
  (`WS_RESERVED_GM`) for Game Masters. So a full realm refuses new arrivals at 108 of 120. They wait in line and go in by themselves (`docs/server/WAITING_LINE.md`: `WS_LINE_MAX`, `WS_LINE_HOLD_SECONDS`). A player
  coming back first replaces its own old connection, or the oldest one that has not said hello within 2 s (`gaveWay`).
  The production realm (`fly.production.toml`) runs tighter: 2 per account, 10 per address, 120 in all (the proposed certified capacity). Phone networks and some schools and offices put many people behind one IPv4 address (carrier NAT), so 10 per address can turn real players away: they see "Too many players are connected from your address right now…", and the server logs `connection refused: too many from one address (WS_MAX_PER_IP)` once a minute per address (last IPv4 part masked) and counts `refusedIp`. Watch both in the first days; to raise the limit change `WS_MAX_PER_IP` in `fly.production.toml` and deploy. Any env change restarts the machine (a normal stop: everyone saved first), so there is no change without a restart. Refusals are counted in `/api/ready` and `/api/metrics` (`refusedAccount`, `refusedIp`, `refusedFull`,
  `helloTimeouts`). Never set `TRUST_PROXY` on a server players reach directly: anyone could then claim any address.

## Rollback

- **Code**: `fly releases` → `fly deploy --image <previous image>`; or revert the merge commit and redeploy.
- **Schema**: migrations only add (this release creates the `game` and `game_meta` schemas). To remove Server Foundation v1
  entirely: stop the server, then `drop schema game cascade; drop schema game_meta cascade;` — this deletes all online accounts'
  game data (Supabase Auth users stay; delete them in the dashboard if wanted).
- **Game**: the offline game does not depend on the server. Reverting this branch's build (`Shardfall_v0.36.html`) to the previous
  one removes the Play Online button; offline saves are untouched either way.

## GitHub Pages

Pages serves static files only. It keeps publishing the newest build for offline play; its Play Online screen says that online
play needs the server. Do not put any server secret into the static build — none is needed.
