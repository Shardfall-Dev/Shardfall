# Website art (Anniabreen Online)

Owner picked style C (gold pointed arch and crystal shard) on 2026-12-14. Ludo batch `website`, 28 credits of 110
(ledger `docs/art/bestiary2/ludo_ledger.tsv`). Ludo asset URLs expire, so everything here is a downloaded copy (WebP).
Prompts were plain text, no references, no lettering in any image. Original art: no UO IP.

| Folder | Contents |
| --- | --- |
| `logo/v1` | `logo-mark.svg`, `logo.svg` (vertical lockup), `logo-horizontal.svg`, PNGs 1024/512/180/32, `favicon.ico`, `og-card-1200x630.png`, and the four Ludo emblem candidates `logoC2-*`. The SVGs are hand-built by `tools/website-logo/build_logo.py` (emblem drawn from the picked Ludo candidate; "ANNIABREEN / ONLINE" outlined from Cinzel, SIL OFL, so no font loads). |
| `masthead/v1` | `masthead-hero.webp`: Abeerdoom from the west road at dusk (Ludo createImage 16:9). Three alternates in `passA/`. |
| `ornaments/v1` | gold dividers, border strips, corner pieces, wax seals (flat gold on plain ground; remove the ground at build time). |
| `heraldry/v1` | arms of the Crown's Oath (blue, gold stag under crown) and the Scarlet Pact (scarlet, broken chain and shard), per the lore bible. |
| `chapters/v1` | eight ink-and-wash chapter illustrations: world, law, crafting, guilds, guide, atlas, news, 404. |
| `icons/v1` | twelve navigation icons, one gold silhouette family. |
| `textures/v1` | parchment (2) and dark stone (2), seamless 1024 tiles. |
| `passA/` | the first-round candidates (logo directions A, B, C; masthead options), recompressed to 1024 px previews. |

Re-render the SVGs and PNGs: `python3 tools/website-logo/build_logo.py Cinzel.ttf assets/art/website/logo/v1`
(needs `fonttools`; Cinzel from the google/fonts repository).
