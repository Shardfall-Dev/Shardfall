# site/content

Editorial source for the official Anniabreen Online website (STAGE1_PLAN §5). `S3-2` wrote the first set; the generator
(`tools/site/build_site.js`, task S2-2) and integration (S6-1) wire it.

Format: Markdown with the front matter of STAGE1_PLAN §5.2, plus these conventions the generator must support:

- `rows:` lists the `docs/website/FEATURE_STATUS.md` row ids every claim on the page relies on. A claim uses only the badge its
  row carries. The builder should fail on an unknown id.
- `{.dropcap}` on its own line makes the next paragraph start with a drop capital.
- A block quote beginning `> **Box. Name.**` is a plain "box" (marginal note), rendered out of the in-world voice.
- `:::youtube <video id> <poster> <title>`, a caption line and `:::` hold a YouTube video: a poster of our own that loads the player
  only when it is pressed.
- `discord: announced` keeps a dispatch out of #dev-log when its news has its own post in #announcements.
- A `## What is playable` table closes each rules page; its badge words are the status badges of §5.4.
- Links are written relative to the page and end in `.html`. `home-intro.md` is data for the home page, in sections
  (`## Masthead`, `## In Anniabreen`, `## Four ways to live` …); sprite figures and trailer poster are placeholders for S4-2.
- `og_image` names a screenshot id that S4-2 creates; until then the shell shows the section default.
- Lore: only `[C]` statements of `docs/lore/LORE_BIBLE.md` are told as fact. Proposed items (L1 to L12) appear only as things a
  character says in their own voice (the dead naming their killers, the road rules, the Ashfen outlaw's view).

Pages: `home-intro`, `about/index`, `law/index`, `law/notoriety`, `law/death`, `law/roads`, `law/combat`, `faq`, `community`.
`about/devices` and `news/index` are written by S3-3 and S3-5.

World (`S3-4`): `world/index`, `world/history`, `world/abeerdoom`, `world/atlas`, `world/wilds`, `world/banners`, `world/writings`, `world/towns/index` and one page per town (`abeerdoom`, `vespar`, `mynoc`, `brackenwold`, `moonglen`, `saltmarsh-quay`, `southwatch`), `world/dungeons/index` and one per dungeon (`sunken-bell`, `liars-keep`, `hollowdeep`, `gilt-maw`, `sorrowstone`, `wyrmhold`). Screenshots are set in the page body as `![caption](media/shots/<id>-800.webp)` with the staging note in the figure caption; the atlas page shows `media/atlas/atlas-1600.webp` and lists the hotspots of `atlas-hotspots.json` in plain text so S6-1 can lay the clickable overlay over it.
