# The official website of Anniabreen Online

Owner brief: "Official website master project" (Asmax, 2026-12-14, project thread "Build the official Anniabreen Online website").
The brief was written under the old name; the public name is **Anniabreen Online** (owner decision 2026-12-14, `docs/STANDING_DECISIONS.md`).
The repository keeps the name Shardfall.

| File | What it is | Stage |
| --- | --- | --- |
| [STAGE1_PLAN.md](STAGE1_PLAN.md) | Audit, design system, sitemap, content architecture, wireframes, asset inventory, screenshot plan, logo and Ludo batch, task breakdown for Stages 2 to 7 | 1 |
| [FEATURE_STATUS.md](FEATURE_STATUS.md) | The feature status register: one row per public feature with its badge, code and tests. Every page cites it | 5 (S5-1) |
| [LORE_CANON.md](LORE_CANON.md) | Canon register (what the game already establishes, with sources), contradictions, proposed lore direction, owner flags | 1 → 3 |
| [../lore/LORE_BIBLE.md](../lore/LORE_BIBLE.md) | The lore bible: history, eras, Abeerdoom and Lord Scottish, the two banners, every town and dungeon, trade and outlaws, faith, legends, in-world texts, name register, owner flags L1–L12 | 3 |

Rules every stage follows:

- Only what is in `main` is described as playable. Status words: **Playable (offline)**, **Playable online (verified)**, **In testing**, **Coming soon**. See STAGE1_PLAN §5.4.
- No fabricated dates, numbers, players, reviews, awards, server status or screenshots.
- The public Play button stays **disabled** ("Coming December 2026") until the owner opens the gate. The game build at the Pages root and every dev/QA route keep working.
- No classic-UO names, art or logos. Naming Ultima Online descriptively is allowed only as the 2026-12-14 owner decision says.
- No Ludo spend without the owner's yes to a priced batch (STAGE1_PLAN §8).

## Site generator (S2-2)

`node tools/site/build_site.js <outDir>` builds the website from `site/content/` (pages, news, `nav.json`, `release.json`,
`screenshots.json`, `featured.json`) and `site/src/` (partials, CSS, JS, self-hosted OFL fonts, optimised art). `pages.yml` publishes it at
the domain root (owner, 2026-12-17); the offline test build is at `/play/`, old `/launch/` links redirect (`tools/site/root_files.js`). Rules: a Contents entry without a page becomes a "chapter in preparation" page; a link to a
page not written yet shows as plain text (listed in the build report; `--strict` fails on it); an unknown `rows:` id fails the build;
the release gate in `release.json` renders every Play button disabled. `tests/check-site.py` builds the site and checks every page.
Art: `python3 tools/site/optimize_art.py` shrinks `assets/art/website/` into `site/src/img/` (outputs are committed).
Trailer and screenshots live in `site/media/`. Known gap for S5-2: the wiki's own header still has a "Play the game" link.
