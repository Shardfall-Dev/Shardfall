# Launching the online realm: what to click

This is the owner's checklist for putting the Shardfall server online. Buying hosting and opening the realm are the owner's
decisions. Nothing in the repository buys, creates or deploys anything by itself: every deploy is a button press or a command
that someone runs.

The background, and the reasons for each setting, are in [DEPLOYMENT.md](DEPLOYMENT.md), [BACKUPS.md](BACKUPS.md) and
[RUNBOOKS.md](RUNBOOKS.md). The files these steps use:

| File | What it is |
| --- | --- |
| `server/deploy/secrets.example.env` | every secret and setting the server needs, with where each value comes from |
| `server/deploy/deploy.sh` | `secrets` / `check` / `deploy` / `status` for `staging` or `production` |
| `server/deploy/fly.staging.toml`, `fly.production.toml` | the Fly.io apps: one Machine, Frankfurt, health check, 30 s to save on stop, migrations before each release |
| `.github/workflows/deploy.yml` | **Actions → Deploy server → Run workflow**: the one-click deploy (production takes a backup first) |
| `.github/workflows/backup.yml` | a daily encrypted off-site backup and a monthly restore drill, off until you switch them on |

Recommended plan (owner approved 2026-12-15; prices checked 2026-12-15, before VAT): Supabase Pro $25, a 1 GB Fly.io Machine
in Frankfurt $6.70, the domain `anniabreen.com` at Cloudflare $10.46 a year, Cloudflare Free in front of the site **and** the
realm (DDoS shield, WebSockets included), Brevo free email (300 a day), Cloudflare R2 backup storage free under 10 GB. That is
about **$33 a month**. Staging adds a Supabase Free project in a separate Free organisation (a second project in the Pro
organisation costs $10 more) and a 512 MB Machine ($3.69) that can be stopped between tests. The owner's phone walkthrough is
the "Launch hosting plan" page; the steps below are the same, for a PC.

**No PC?** Every step works from a browser: put the values in the GitHub environment (secrets `FLY_API_TOKEN`, `DATABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, optional `DATABASE_CA_CERT`, later `CF_ORIGIN_SECRET`; variables
`PUBLIC_URL`, `SUPABASE_AUTH_URL`) and run **Actions → Deploy server**. Its first step (`deploy.sh sync`) creates the Fly app if
it is missing, makes `SESSION_ENCRYPTION_KEY` and `METRICS_TOKEN` once, and stores everything on Fly. A repository secret `METRICS_TOKEN`
(a random 48-character value from the password manager) replaces the generated one on every realm, so the realm watch
(`realm-watch.yml`) can read `/api/metrics` for integrity, save-queue and suspicious-activity alerts. `FLY_API_TOKEN` must then
be an organisation token (Fly dashboard → Tokens), because an app token cannot create the app.

## 1. Sign-ups (you; about 30 minutes)

1. **Fly.io**: sign up, add a card (Billing), and install flyctl on your PC (`pwsh -c "iwr https://fly.io/install.ps1 -useb | iex"`).
   Then run `fly auth login`.
2. **Supabase**: sign up and make an organisation. Create **two projects** in region **Central EU (Frankfurt)**:
   `shardfall-staging` (Free) and `shardfall` (upgrade this one to **Pro**). Save each database password in your password
   manager.
3. **Cloudflare**: sign up, then buy the domain (Domain Registration). Turn on **R2** (it asks for a card; the free tier is
   enough).
4. **Brevo**: sign up (Free), Settings → Senders, domains → Domains → add the domain, add the DNS records it shows in
   Cloudflare (proxy off), Authenticate. Then SMTP & API → SMTP → generate an SMTP key.

## 2. Each Supabase project (you, or Claude with dashboard access)

Do this in staging first, then in production.

1. Authentication → Providers → Email: on, **Confirm email** on, minimum password length 10.
2. Authentication → URL Configuration: Site URL `https://play.<domain>`. Redirect URLs `https://play.<domain>/api/auth/callback`
   and `https://play.<domain>/?online=account`. Staging uses `staging.<domain>` in both places.
3. Authentication → Emails → SMTP: host `smtp-relay.brevo.com`, port `587`, user = the Brevo SMTP login, password = the Brevo
   SMTP key, sender `noreply@<domain>`, name `Anniabreen Online`. Authentication → Rate Limits: emails per hour 100.
4. Copy these into `server/deploy/.env.staging` or `.env.production` (`cp server/deploy/secrets.example.env server/deploy/.env.production`;
   git never sees these files):

| Secret | Where it is in Supabase |
| --- | --- |
| `DATABASE_URL` | **Connect** → Session pooler (port **5432**, never 6543), with your database password |
| `DATABASE_CA_CERT` | Database → Settings → SSL Configuration → **Download certificate**; paste the whole file |
| `SUPABASE_AUTH_URL` | Project Settings → API → Project URL, plus `/auth/v1` |
| `SUPABASE_ANON_KEY` | Project Settings → API keys → publishable / `anon` |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API keys → secret / `service_role` |
| `SUPABASE_SECRET_KEY` | Project Settings → API keys → Secret keys → **New secret key** (`sb_secret_…`); then Authentication → Rate Limits → switch on **Enable IP address forwarding**. Without both, Supabase counts all players as the server's one address |
| `PUBLIC_URL` | `https://play.<domain>` (staging: `https://staging.<domain>`) |
| `SESSION_ENCRYPTION_KEY` | run `openssl rand -base64 32` (a different value per realm) |
| `METRICS_TOKEN` | run `openssl rand -hex 24` |

Also note the **Postgres version** (Database → Settings, for example 17). The backups need it (`PG_MAJOR` below).

## 3. Fly apps and the first deploy (Claude can do all of this with a deploy token; or you run these four commands)

```sh
fly apps create shardfall-staging          # if a name is taken, pick another and change `app` in server/deploy/fly.staging.toml
server/deploy/deploy.sh secrets staging    # checks .env.staging the way the server would (names only, never values), then stores it on Fly
server/deploy/deploy.sh deploy staging     # build, migrations, ONE Machine, health and readiness checks
fly certs add staging.<domain> -a shardfall-staging
```

In Cloudflare DNS, add the `_fly-ownership.staging` TXT record that `fly certs setup staging.<domain> -a shardfall-staging`
prints, and a CNAME `staging` → `shardfall-staging.fly.dev` with the **proxy on** (orange cloud): Cloudflare's shield carries
the WebSocket, and Fly still issues its certificate through the proxy once the TXT record is there (`fly certs check`). Set
Cloudflare SSL/TLS to **Full (strict)** and **Always Use HTTPS** on. Then lock the back door, in this order:

1. Make a random string of 32+ characters (a password manager's generator).
2. Cloudflare → Rules → Transform Rules → **Modify Request Header** → create: when Hostname is in `staging.<domain>`,
   `play.<domain>` → **Set static** header `x-origin-secret` = the string. Deploy.
3. GitHub environment secret `CF_ORIGIN_SECRET` = the same string, then run the deploy workflow.

From then on the server refuses requests that did not come through Cloudflare (403, except `/api/health` and `/api/ready`
for Fly's checks) and takes the player's address from Cloudflare's `CF-Connecting-IP` header, which it believes only together
with the valid secret, so per-address limits keep working. Leave Cloudflare's managed transform "Remove visitor IP headers"
off: it takes that header away. Without the secret, behind the orange cloud, every player would share a few Cloudflare
addresses and hit `WS_MAX_PER_IP`; so never turn the orange cloud on for the realm without step 3. Removing the secret from
GitHub does not remove it from Fly: `fly secrets unset CF_ORIGIN_SECRET -a <app>`.

Then open `https://staging.<domain>`, make an account, and play.

If you want the Game Master, sign in once, copy your account id into `GM_ACCOUNT_IDS`, put `npm run gm:hash` output in
`GM_PASSWORD_HASH`, then run `deploy.sh secrets` and `deploy.sh deploy` again.

**Claude then runs the 2-hour soak on staging** and fixes anything it finds before production.

## 4. One-click deploys from GitHub (you; 10 minutes)

Go to the repository's Settings → Environments. Create `staging` and `production`. On `production`, tick **Required reviewers**
and add yourself, so a production deploy waits for your click. In each environment:

- Secret `FLY_API_TOKEN`: the output of `fly tokens create deploy -a <app>` (the token works only for that one app).
- Variable `PUBLIC_URL` (optional): `https://staging.<domain>` or `https://play.<domain>`. The deploy checks that address.
- Variable `FLY_APP` (optional): only if you renamed the app.

From then on: **Actions → Deploy server → Run workflow → staging or production**. Players online are told 5 minutes and 1 minute
before the restart, so a run with players takes about 5 minutes longer (DEPLOYMENT.md, *Warning players before a deploy*).

## 5. Production

Do steps 2 and 3 with `production`: `fly apps create shardfall-realm`, `deploy.sh secrets production`, the first deploy,
`fly certs add play.<domain> -a shardfall-realm`, and the `play` CNAME. After that, use the workflow button for deploys. Before
you open the realm to players, decide whether alpha characters are wiped. A wipe means a fresh production database, not a
script.

**Before the doors open, bring the beta list over** ([BETA_KEEPSAKE.md](BETA_KEEPSAKE.md)): export it from the test realm, import it
into production, check it with `status`. Keep the test realm's database and its Supabase project until that is done. Players were
promised their names, a cape and a title, and a name somebody else takes first cannot be given back.

## 6. Backups (you, 15 minutes; then automatic)

1. On your PC: `winget install FiloSottile.age`, then `age-keygen -o shardfall-backup.key`. The line `# public key: age1…` is
   the **recipient**. The file holds the **private key** (`AGE-SECRET-KEY-1…`). Keep the file in your password manager, not
   in the repository and not in R2.
2. Cloudflare → R2: create bucket `shardfall-backups` (location: EU). Then go to **Manage API tokens** → Create → Object Read &
   Write, limited to that bucket. Note the Access Key ID, the Secret Access Key, and the S3 endpoint
   `https://<account-id>.r2.cloudflarestorage.com`.
3. GitHub → Settings → Secrets and variables → Actions:
   - **Repository variables:** `BACKUPS_ENABLED` = `true`, `PG_MAJOR` = the Postgres version, `BACKUP_S3_BUCKET` =
     `shardfall-backups`, `BACKUP_S3_ENDPOINT` = the endpoint, `BACKUP_AGE_RECIPIENT` = the `age1…` key.
   - **`production` environment secrets:** `DATABASE_URL` and `DATABASE_CA_CERT` (the production values),
     `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, and `BACKUP_AGE_IDENTITY` (the `AGE-SECRET-KEY-1…` line, for
     the monthly drill).
4. Actions → Database backups → Run workflow → `backup`, then again with `drill`. Both should pass. After that, a backup runs
   every night at 02:17 UTC, and a restore of the newest copy is drilled on the 1st of each month. A production deploy takes
   its own backup first. GitHub emails you when a scheduled run fails.

## What still needs you after launch

- Every 6 months: renew the Apple sign-in secret, if Apple sign-in is on ([DEPLOYMENT.md](DEPLOYMENT.md) §3).
- After each monthly drill, add a row to the drill log in [BACKUPS.md](BACKUPS.md) (the run's summary has the numbers).
- When an incident happens: [RUNBOOKS.md](RUNBOOKS.md).
