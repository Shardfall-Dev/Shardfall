# Search ranking (SEO) for anniabreen.com

Added 2026-12-18 (owner: "Can we do SEO for Google?"). What the generators write, what `tests/check-site.py` keeps true, and what only the owner can do.

## What the build writes
- **Home title and description** (`HOME_TITLE`, `HOME_DESC` in `tools/site/build_site.js`): the name plus what the game is in generic words (browser sandbox MMORPG, classic isometric, full loot, no classes). Trademarks are never keywords: the home `<head>` (title, description, Open Graph, structured data) names none. The body copy keeps the owner's marketing line (STANDING_DECISIONS, 2026-12-14) and the "independent, not affiliated" footer.
- **Every page**: its own title (`Page · Anniabreen Online`) and its own 70 to 175 character description (front matter `description`; without one, the first real paragraph). Canonical, `og:*`, `twitter:*` with image alt, `og:locale`, `robots: index,follow,max-image-preview:large`. Chapters in preparation and the 404 are `noindex` and left out of the sitemap.
- **Structured data**: home has `Organization`, `WebSite` and `VideoGame` (category, publisher, screenshots; no price, no date, no player count: FEATURE_TRUTH); inner pages and every wiki page have `BreadcrumbList`; dispatches also have `NewsArticle`.
- **Sitemaps**: `/sitemap.xml` (dispatches carry `lastmod`) and `/wiki/sitemap.xml`, both named in `robots.txt`, which keeps `/play/` and `/admin/` out of search.
- **Wiki**: a description from each page's first paragraph, not a line that changed every build.

## Rules for new pages
Give every page front matter `description` (70 to 175 characters, plain words, no feature-row ids or badge words). Use generic category words (sandbox MMORPG, browser game, full loot, isometric); never a trademark as a keyword. `tests/check-site.py` fails on weak or duplicate descriptions, a trademark in the home head and missing structured data.

## Only the owner can do
Search Console and Bing Webmaster Tools need the owner's Google/Microsoft sign-in and DNS access:
1. Search Console (https://search.google.com/search-console), Add property, **Domain**, `anniabreen.com`. Copy the TXT record it shows.
2. Cloudflare, DNS, Add record: type TXT, name `@`, content the value Google gave (keep proxy irrelevant for TXT). Back in Search Console press Verify.
3. Search Console, Sitemaps: submit `sitemap.xml` and `wiki/sitemap.xml`. Then URL Inspection on `https://anniabreen.com/`, Request indexing.
4. Bing Webmaster Tools (https://www.bing.com/webmasters): Import from Google Search Console (one click after step 3), or add the site and verify with a CNAME/TXT record the same way. Submit the same two sitemaps.
5. GitHub, repository Settings, Pages: tick **Enforce HTTPS** (http://anniabreen.com currently answers 200 instead of redirecting). Keep www redirecting to the bare domain (it does today).
6. Later, once there is a Discord invite and social accounts, link them from the site; ask to add `sameAs` to the Organization data.
Rankings take weeks; the brand name "Anniabreen" is unique, so it should rank first soon after indexing.

## Visitor counting and verification tags (owner, 2026-12-19)
`site/content/site.json` holds `analytics.cloudflareToken` (Cloudflare Web Analytics, cookieless), `verification.google` (Search Console HTML-tag `content` value) and `verification.bing` (Bing `msvalidate.01` value). `tools/site/analytics.js` writes them into every site and wiki page head; all empty means no change. While a token is set the footer says visits are counted without cookies. A malformed value fails the build. Checked by `tests/check-site.py`. The Search Console HTML file (`verification.googleFile`) is written at the root by `tools/site/root_files.js`; never remove it. Domain-level TXT verification (steps above) still works without any code.
