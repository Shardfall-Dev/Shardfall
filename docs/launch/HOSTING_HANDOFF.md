# Hosting handoff (2026-12-16, end of the hosting thread)

This is where hosting stands, what is still open, and what the owner does next, in order. The launch-lead thread takes it from
here. Background: `docs/server/LAUNCH.md` (runbook), `docs/server/DEPLOYMENT.md` (sign-in providers), `docs/STANDING_DECISIONS.md`
("Hosting and repository", "Online only from launch, and easy sign-up"). The owner's phone walkthrough page for Parts A and B is
the "Launch hosting plan" artifact.

## 1. What exists now

| Piece | State |
| --- | --- |
| Domain | `anniabreen.com`, bought at Cloudflare (registrar), DNS at Cloudflare |
| Website | GitHub Pages, custom domain `anniabreen.com` saved. Records: 4 × A `@` → 185.199.108.153, .109, .110, .111 and CNAME `www` → `shardfall-dev.github.io`, all **DNS only (grey cloud)**. Checked 2026-12-16 22:40 UTC: `https://anniabreen.com/launch/` serves the site with a valid certificate, `http://www.anniabreen.com/` redirects to `https://anniabreen.com/`. The Pages root `/` is still the offline game (until the launch-day site PR). |
| Test realm (staging) | Fly.io app **`anniabreen-test`** (fra, 512 MB, one Machine), deployed 2026-12-16 by Actions → Deploy server → staging (run 49919430180): migrations ran, `/api/health` ok, `/api/ready` database true and auth true. Reached only at `https://anniabreen-test.fly.dev` until DNS is added. |
| Production realm | **Not deployed.** Fly app name from `server/deploy/fly.production.toml` (`shardfall-realm`) unless the production environment gets a `FLY_APP` variable (suggest `anniabreen-play`). Deploying waits for the owner's approve click (required reviewer) and his launch calls. |
| GitHub environment `staging` | Secrets: `FLY_API_TOKEN` (Fly org token, full access), `DATABASE_URL` (test project session pooler, eu-west-1, port 5432), `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (legacy keys), `SUPABASE_SECRET_KEY` (sb_secret). Variables: `SUPABASE_AUTH_URL` = `https://rjhebukcwwyfkaibhvdk.supabase.co/auth/v1`, `PUBLIC_URL` = `https://test.anniabreen.com`, `FLY_APP` = `anniabreen-test`. No reviewer. |
| GitHub environment `production` | Required reviewer: the owner. Same secret names with the production project (ref `devzvdqrdupunwvixikh`, Frankfurt, pooler eu-central-1:5432); variable `SUPABASE_AUTH_URL` = `https://devzvdqrdupunwvixikh.supabase.co/auth/v1`. **Still missing:** variable `PUBLIC_URL` = `https://play.anniabreen.com` (and optionally `FLY_APP`). |
| Supabase | Production project on Pro (Frankfurt); test project in a separate Free organisation (Ireland). Both: custom SMTP through Brevo (port 587), URL configuration done, rate limits raised (sign-ups and sign-ins 600, token refreshes 1,800 per 5 min). Production: "Enable IP address forwarding" on (pairs with `SUPABASE_SECRET_KEY`, PR #576). No `DATABASE_CA_CERT` anywhere, so the server connects with `DATABASE_SSL=no-verify` (encrypted, certificate not checked). |
| Fly | Owner's account, card added. |
| Brevo | Free plan (300 mails a day), domain authenticated. |
| Owner's secrets | In his Bitwarden (database passwords, pooler URIs, Brevo key, Fly org token, Supabase secret keys). Never in chat or the repo. |

Merged on `main`: #557 secret scan (gitleaks), #563 origin lock + phone deploy (`deploy.sh sync`, `env-from-ci.ts`), #576
Supabase IP forwarding (`SUPABASE_SECRET_KEY`).

## 2. Open pull requests (all `hold`)

| PR | What | Merge |
| --- | --- | --- |
| #588 | Discord sign-in (`OAUTH_DISCORD_ENABLED`) next to Google; `ONLINE_ONLY=true` in `fly.production.toml`: the realm marks its page with `Server-Timing: sf-online-only` and the title offers Play Online only. Soak failure fixed at 4a0318db (the first version fetched `/api/config`, which 404s on static hosts). | Hand merge (`deploy.yml`); changes `src/`, so it takes the next version |
| #589 | Website and wiki tables fit the page (compact, then one card per row); new CI suite `tests/site-smoke/tables.py` (53 problems before, 0 after) | Hand merge (`ci.yml`), no-bump |
| #594 | News panel at `anniabreen.com/admin` (Sveltia CMS), Discord announcement workflow, front matter reader for the panel's YAML, this handoff | Hand merge (`pages.yml`, new workflow), no-bump |

## 3. The owner's next steps, in order (one at a time)

1. **Enforce HTTPS on the website.** GitHub → Shardfall repo → **Settings** → **Pages** → tick **Enforce HTTPS** (it may already
   be ticked; the http → https redirect worked on 2026-12-16).
2. **Certificate for the test realm.** fly.io dashboard → app **anniabreen-test** → **Certificates** → **Add certificate** →
   `test.anniabreen.com`. Fly then lists the records it wants.
3. **DNS for the test realm.** Cloudflare → anniabreen.com → **DNS** → **Records** → **Add record**:
   - CNAME, name `test`, target `anniabreen-test.fly.dev`, **Proxy status off (grey)** for now.
   - The validation record exactly as Fly shows it (usually CNAME `_acme-challenge.test` → `test.anniabreen.com.<id>.flydns.net`,
     grey). Wait until Fly shows the certificate as issued.
4. **Turn on the shield.** Cloudflare → **SSL/TLS** → **Overview** → **Full (strict)**. Then DNS → the `test` record → Proxy
   status **on (orange)**. The site records (`@`, `www`) go orange too once GitHub's certificate is in place (step 1). Check
   `https://test.anniabreen.com/api/health` answers `{"ok":true…}`.
5. **Origin secret** (the realm then refuses anything that did not come through Cloudflare). Bitwarden → **Generator** → a random
   password of 40 characters, letters and digits only; save it as "CF origin secret".
   - GitHub → Settings → **Environments** → **staging** → **Add environment secret** `CF_ORIGIN_SECRET` = that value (later the
     same in **production**).
   - Cloudflare → **Rules** → **Transform Rules** (Rules → Overview → **Request Header Transform Rule**) → name "origin secret",
     **Custom filter expression**: Hostname **equals** `test.anniabreen.com` (later add `play.anniabreen.com` with **Or**) →
     **Set static** header `x-origin-secret` = the value → **Deploy**.
   - Then Claude runs Actions → Deploy server → staging again. The deploy's own smoke test sends the header.
   - Order matters (`docs/server/LAUNCH.md`): orange cloud first, origin secret second.
6. **Google sign-in** (with the game's Gmail).
   - console.cloud.google.com → project picker → **New project** "Anniabreen Online".
   - **Google Auth Platform** (APIs & Services → OAuth consent screen) → **Get started**: app name Anniabreen Online, support email
     the game Gmail, Audience **External**, contact email → Create. **Branding** → Authorized domains: `anniabreen.com` and
     `supabase.co`. **Audience** → **Publish app** (only basic email/profile scopes: no Google review needed).
   - **Clients** → **Create client** → Web application, name "Supabase" → **Authorized redirect URIs**:
     `https://devzvdqrdupunwvixikh.supabase.co/auth/v1/callback` and `https://rjhebukcwwyfkaibhvdk.supabase.co/auth/v1/callback`
     → Create; copy the Client ID and Client secret into Bitwarden.
   - Supabase, **both** projects → **Authentication** → **Sign In / Providers** → **Google** → enable, paste Client ID and secret →
     Save.
   - GitHub → Environments → staging (and production) → **Add environment variable** `OAUTH_GOOGLE_ENABLED` = `true`. Claude
     redeploys staging and tests the button on `https://test.anniabreen.com`.
7. **Discord sign-in** (after #588 is merged). discord.com/developers/applications → **New Application** "Anniabreen Online" →
   **OAuth2** → copy Client ID, **Reset Secret** and copy it → **Redirects**: the same two Supabase callback URLs → Save. Supabase,
   both projects → Sign In / Providers → **Discord** → enable, paste → Save. GitHub environment variable `OAUTH_DISCORD_ENABLED` =
   `true` (staging, production). Redeploy staging.
8. **News panel** (after #594 is merged). GitHub → picture → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**: name "News panel", expiry 1 year, Repository access **Only select
   repositories → Shardfall**, Repository permissions **Contents: Read and write** → Generate, copy. Open
   `https://anniabreen.com/admin/` → **Sign In with Token** → paste. Optional later: "Sign in with GitHub" through a free
   Cloudflare Worker (`site/admin/README.md`).
9. **Discord announcements** (when the Discord server exists). Announcements channel → **Edit Channel** → **Integrations** →
   **Webhooks** → **New Webhook** → **Copy Webhook URL**. GitHub → Settings → **Secrets and variables** → **Actions** → **New
   repository secret** `DISCORD_NEWS_WEBHOOK` = the URL.
10. **Production** (launch, after his launch calls): production environment variables `PUBLIC_URL` = `https://play.anniabreen.com`
    (and `FLY_APP` if wanted), `CF_ORIGIN_SECRET` secret; Actions → Deploy server → **production** → he approves the run; then
    the Fly certificate and DNS for `play` exactly as steps 2–4, and `play.anniabreen.com` added to the Transform Rule.

## 4. Launch day (owner decision 2026-12-16: no single-player once the public realm is up)

- The realm flips by itself: production runs `ONLINE_ONLY=true` (#588), so its page offers Play Online only.
- The website flips with **one small PR made on the day** (not pre-built, the site changes too fast): `pages.yml` publishes the
  site at `/` and the wiki at `/wiki/`, stops publishing the offline game, keeps `/admin/`; `site/content/release.json` gate
  `open` with `playUrl` `https://play.anniabreen.com`; `check-site.py`'s gate checks updated; old `/launch/` paths redirect.
  The offline build stays in the repository for CI, tests and trailer capture.
- `tools/site/build_site.js` `SITE_URL` still says `https://shardfall-dev.github.io/Shardfall/launch/` (canonical and share
  links); change it to the custom domain in that PR.

## 5. Gotchas

- **No Fly, DNS or `*.fly.dev` access from the cloud sandbox** (proxy allowlist). Health is checked by the Deploy workflow's smoke
  test, or with the cloud browser. Fly certificates are added by the owner in the Fly dashboard.
- **The GitHub environments API is blocked** through the sandbox proxy (`repos/…/environments/…`, also Pages API): environment
  secrets and variables are set by the owner by hand. Workflow dispatch works (`deploy.yml` workflow id 451586225).
- Exactly **one** Fly Machine per realm; never scale to two (fencing, ADR-0001). Fly health checks do not restart a stalled
  Machine: `fly machine restart` (a watchdog is a follow-up).
- Supabase: session pooler port **5432**, never 6543. All auth calls come from the Fly IP; without `SUPABASE_SECRET_KEY` +
  "Enable IP address forwarding" the per-IP limits are realm-wide (the raised limits cover it meanwhile).
- `production` requires the owner's approval click for every deploy run.
- Open follow-ups: watchdog restart on a stalled tick, free uptime alarm, R2 off-site backups (`backup.yml`, repo var
  `BACKUPS_ENABLED`), a `DATABASE_CA_CERT` to switch the database link to `verify`.
