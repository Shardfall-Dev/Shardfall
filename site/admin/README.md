# The news panel (anniabreen.com/admin)

Owner, 2026-12-16: write, edit and publish Royal Dispatches from a browser or a phone, with no code and no cost.

- **What it is:** [Sveltia CMS](https://github.com/sveltia/sveltia-cms) (free, MIT), loaded from unpkg by `index.html`, set up
  in `config.yml`. It is git-based: **Publish** commits `site/content/news/<date>-<slug>.md` straight to `main`, and the Pages
  workflow rebuilds the site (live in about two minutes). Edits and deletions are commits too, so every change can be undone.
- **Who can publish:** only GitHub accounts that can write to this repository.
- **Published by** `.github/workflows/pages.yml` (copies this folder's `index.html` and `config.yml` to `/admin/`).
- **Discord:** `.github/workflows/news-discord.yml` posts each *new* dispatch to Discord once the repository secret
  `DISCORD_NEWS_WEBHOOK` holds a webhook URL of the announcements channel. Without it, nothing is posted.

## Signing in

**Simplest (no setup): a GitHub token.**

1. GitHub → your picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** →
   **Generate new token**.
2. Name `News panel`, expiry 1 year, **Repository access: Only select repositories → Shardfall**.
3. **Permissions → Repository permissions → Contents: Read and write.** Nothing else. **Generate** and copy it.
4. Open `https://anniabreen.com/admin/` → **Sign In with Token** → paste. The token stays in that browser only.

**Optional later: a "Sign in with GitHub" button** (free Cloudflare Worker, about 10 minutes):

1. Cloudflare → Workers → deploy [sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth) (its "Deploy to Cloudflare"
   button). Note the worker address, for example `https://sveltia-cms-auth.<you>.workers.dev`.
2. GitHub → Settings → Developer settings → **OAuth Apps** → New: homepage `https://anniabreen.com`, callback
   `<worker address>/callback`. Copy the Client ID and make a Client secret.
3. In the worker's Settings → Variables: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (as a secret), `ALLOWED_DOMAINS` =
   `anniabreen.com`.
4. Put `base_url: <worker address>` under `backend:` in `config.yml` (a one-line PR).

## Writing a dispatch

Title, date, a one or two sentence summary (shown in the news lists and on Discord), then the text. Keep to the site's rules in
`site/content/README.md`: no "Free" pricing words, no classic-UO place names, say plainly what is playable. The clerks'
optional fields (badges, feature rows, sources) can stay empty. After publishing, `python3 tests/check-site.py` runs in CI on
the next pull request; a dispatch that breaks a rule shows up there.
