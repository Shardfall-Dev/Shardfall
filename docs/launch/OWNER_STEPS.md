# Owner steps for hosting (in order, one at a time)

Asmax does these by hand in the services' dashboards; the launch lead walks him through them one message at a time and checks
each with the ops workflows (`ops-probe.yml`, `realm-watch.yml`) or the deploy smoke test. Keys and passwords go only into
Bitwarden and GitHub secret boxes, never into chat. Background for steps 1–10: `HOSTING_HANDOFF.md` §3 (PR #594); this list
is the same order with the Cloudflare Access gate fitted in (owner "yes", 2026-12-17 00:45 UTC).

| # | Step | Where | Check |
| --- | --- | --- | --- |
| 1 | Enforce HTTPS on the website | GitHub → repo Settings → Pages | `http://anniabreen.com` redirects to https |
| 2 | Certificate for `test.anniabreen.com` | Fly → app anniabreen-test → Certificates | Fly lists the DNS records it wants |
| 3 | DNS for the test realm (grey) | Cloudflare → DNS → Records | Fly shows the certificate issued |
| 4 | Shield on: SSL/TLS **Full (strict)**, `test` record orange, then `@` and `www` orange | Cloudflare | `https://test.anniabreen.com/api/health` ok; site still loads |
| **4b** | **Cloudflare Access on `anniabreen.com/play`** (below) | Cloudflare Zero Trust | a private window gets the PIN page; an allowed email gets in |
| 5 | Origin secret (`CF_ORIGIN_SECRET` + Transform Rule) | Bitwarden, GitHub staging env, Cloudflare Rules | redeploy staging; direct `*.fly.dev` refused, through Cloudflare 200 |
| 6 | Google sign-in | Google Cloud, both Supabase projects, GitHub vars | button works on test realm |
| 6b | GM two-factor (after #612): TOTP MFA on in both Supabase projects; each GM enrolls once in the GM panel with an authenticator app | Supabase → Authentication → Multi-Factor; in-game GM panel | GM sign-in asks for the 6-digit code; without it GM tools stay locked on staging/prod |
| 7 | Discord sign-in (after #588) | Discord developers, Supabase, GitHub vars | button works |
| 8 | News panel token (after #594) | GitHub fine-grained token, `anniabreen.com/admin/` | signs in |
| 9 | Discord announcements webhook | Discord channel → Integrations | secret `DISCORD_NEWS_WEBHOOK` saved |
| 10 | Production (launch only, after his go) | GitHub production env, Actions → Deploy → production | — |
| + | Off-site backups (R2 bucket + age key pair) | Cloudflare R2, his PC once | `backup.yml` backup and drill runs green |
| + | Suspicious-activity thresholds (after #613): JSON from the lead into Fly secret `SUSPICION_THRESHOLDS` on staging and production (never in the repo) | Fly → app → Secrets (or a workflow) | `/api/metrics` shows `suspicion.secretThresholds: true` |
| + | Realm watch alerts | `fly tokens create readonly` → repo secret `FLY_WATCH_TOKEN`; Discord webhook → `OPS_ALERT_WEBHOOK`; a random 48-character value from Bitwarden → repo secret `METRICS_TOKEN` (then the lead redeploys staging) | watch run shows CPU balance; a test alert arrives |

## Step 4b: Cloudflare Access on `/play` (free Zero Trust plan, up to 50 users)

Do it after step 4: Access only sees traffic on **orange-cloud** records.

1. Cloudflare dashboard → **Zero Trust** (left menu). First time: choose a **team name**, e.g. `anniabreen` (it becomes
   `anniabreen.cloudflareaccess.com`, players see it on the PIN page), then pick the **Free** plan. It may ask for a card even
   for Free; nothing is charged on Free.
2. **Settings → Authentication → Login methods**: **One-time PIN** is there by default. Nothing to add.
3. **Access controls → Applications → Create new application → Self-hosted and private → Add public hostname**:
   - Domain: `anniabreen.com`, Subdomain empty, **Path: `play`** (no star: `play/*` would leave `/play` itself open; a plain
     `play` covers `/play`, `/play/` and everything under it).
   - Name: "Play (closed)". Session duration: 1 month.
4. **Policies → Add a policy**: name "Allowed players", Action **Allow**, Include → **Emails** → the addresses he chooses (one per
   line). Save.
5. Identity providers: leave **One-time PIN** ticked. **Create**.
6. Check (the lead does it with the cloud browser or a workflow): `https://anniabreen.com/play/` shows the Cloudflare PIN page;
   `https://anniabreen.com/launch/` and `/wiki/` still open without it.

### Caveats (lead, 2026-12-17)

- **It is a soft gate, not secrecy.** The repository is public, so the offline game file (`Shardfall_vX.Y.html`) can be read on
  GitHub itself. Access keeps casual visitors and search engines out; it does not hide the game from someone determined.
- **Every copy of the game on Pages must be under `/play`.** Today the Pages root `/` and `/Shardfall_vX.Y.html` serve the
  offline game (HOSTING_HANDOFF §1). If `pages.yml` still publishes it anywhere else, that copy is ungated. The marketing PR #587
  moves it; check its published paths before step 4b.
- **`shardfall-dev.github.io/Shardfall/...`** redirects to the custom domain (GitHub does this once a custom domain is set), so it
  lands on Cloudflare and Access. Not yet checked by the lead (the sandbox cannot reach Pages): checked after step 4b.
- **GitHub Pages certificate renewal behind orange cloud.** GitHub renews the Pages certificate over plain HTTP; Cloudflare passes
  that through, but if GitHub ever shows "certificate error" for the domain, set the `@`/`www` records grey for an hour, let it
  renew, then orange again. With Full (strict) a lapsed origin certificate shows players a 526 error, so the realm watch (or the
  lead) checks the site after renewals (about every 90 days).
- Access does not touch the realm (`test.`/`play.anniabreen.com`): the game server has its own sign-in. Only the website path is
  gated.
- Free plan limit: 50 Access users. The closed beta (20–50 testers) fits; a larger public test needs the gate lifted, not a paid plan.
