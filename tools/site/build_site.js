#!/usr/bin/env node
// Builds the official Anniabreen Online website (STAGE1_PLAN §10.1) from site/content and site/src. No dependencies.
//   node tools/site/build_site.js <outDir> [--strict]
// Pages: site/content/pages/**/*.md (front matter + Markdown subset, conventions in site/content/README.md);
//        site/content/news/*.md (Royal Dispatches); nav.json (the twelve contents entries; an entry without a page becomes a
//        "chapter in preparation" page); release.json (the release gate); screenshots.json + featured.json.
// The gate (release.json): while "closed" every launch Play button is rendered disabled and no page links to the game files.
// release.json "beta" (owner, 2026-12-23) is the one exception: a "Play now" button to the open beta realm.
// Exit code 1 on: unknown FEATURE_STATUS row ids, a page without title, a broken image or asset. Links to pages that do not
// exist yet are rendered as plain text (class "pending") and listed in the report; --strict turns them into failures.
'use strict';
const fs = require('fs'), path = require('path');
const md = require('./markdown');
const ANALYTICS = require('./analytics');
const { liveDate, longDate } = require('./news_date');   // a dispatch is dated the day it went live (owner, 2026-12-23)
const { esc } = md;

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, '_site', 'launch'));
const STRICT = process.argv.includes('--strict');
const read = p => fs.readFileSync(p, 'utf8');
const readJson = p => JSON.parse(read(p));
const C = path.join(ROOT, 'site', 'content'), S = path.join(ROOT, 'site', 'src');
const errors = [], warnings = [];
// Public address (site/content/site.json); --origin=URL builds a preview with another host.
const SITE_CFG = readJson(path.join(C, 'site.json'));
const ORIGIN = ((process.argv.find(a => a.startsWith('--origin=')) || '').slice(9) || SITE_CFG.origin).replace(/\/?$/, '/');
const SITE_URL = ORIGIN + SITE_CFG.launch, WIKI_URL = ORIGIN + SITE_CFG.wiki;
const fail = m => errors.push(m);

function walk(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name), ext) : e.name.endsWith(ext) ? [path.join(dir, e.name)] : []);
}
const copyTree = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); e.isDirectory() ? copyTree(a, b) : fs.copyFileSync(a, b); } };
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] === undefined ? '' : vars[k]);

// ---- inputs -------------------------------------------------------------------------------------------------------------
const release = readJson((process.argv.find(a => a.startsWith('--release=')) || '').slice(10) || path.join(C, 'release.json'));   // --release=fixture.json: test the open gate without touching the real file
const NAV = readJson(path.join(C, 'nav.json'));
const SHOTS = readJson(path.join(C, 'screenshots.json'));
const FEATURED = readJson(path.join(C, 'featured.json'));
const gameFiles = fs.readdirSync(ROOT).filter(f => /^Shardfall_v[\d.]+\.html$/.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const VERSION = gameFiles.length ? gameFiles[gameFiles.length - 1].replace(/^Shardfall_|\.html$/g, '') : 'v0';
const statusFile = path.join(ROOT, 'docs', 'website', 'FEATURE_STATUS.md');
const ROWS = new Set(fs.existsSync(statusFile) ? [...read(statusFile).matchAll(/^\|\s*([A-Z]\d+)\s*\|/gm)].map(m => m[1]) : []);
const partial = n => read(path.join(S, 'partials', n + '.html'));
const LAYOUT = partial('layout'), RAIL = partial('rail'), FOOT = partial('footer');
if (!['closed', 'open'].includes(release.gate)) fail(`release.json: gate must be "closed" or "open", not "${release.gate}"`);
if (release.gate === 'open' && !release.playUrl) fail('release.json: gate is open but playUrl is empty');
if (release.gate === 'open' && release.playUrl && !/^https:\/\/[^/\s]+\//.test(release.playUrl)) fail('release.json: playUrl must be an https:// address');
if (release.beta && !/^https:\/\/[^/\s]+\/$/.test(release.beta.url || '')) fail('release.json: beta.url must be an https:// address ending in /');
if (release.offline && !/^play\/$/.test(release.offline.href || '')) fail('release.json: offline.href must be "play/" (the offline test build)');

// ---- pages --------------------------------------------------------------------------------------------------------------
const pages = new Map();   // out path (law/index.html) -> page
for (const f of walk(path.join(C, 'pages'), '.md')) {
  const rel = path.relative(path.join(C, 'pages'), f).replace(/\\/g, '/').replace(/\.md$/, '');
  const { fm, body } = md.parseFrontMatter(read(f));
  if (!fm.title) fail(`${rel}.md: no title in front matter`);
  for (const id of [].concat(fm.rows || [])) if (ROWS.size && !ROWS.has(id)) fail(`${rel}.md: unknown FEATURE_STATUS row "${id}"`);
  if (/^[a-z]+\/index$|^[a-z/-]+$/.test(rel) && rel !== 'home-intro') pages.set(rel + '.html', { rel: rel + '.html', fm, body, file: f });
  else if (rel === 'home-intro') pages.set('index.html', { rel: 'index.html', fm, body, file: f, home: true });
}
const newsList = walk(path.join(C, 'news'), '.md').filter(f => path.basename(f) !== 'index.md').map(f => {   // news/index.md is the archive's introduction, not a dispatch
  const { fm, body: text } = md.parseFrontMatter(read(f)); const base = path.basename(f, '.md'), date = liveDate(f, fm);
  // the clerk's signature line and any {date} in the text name the live day too
  const body = text.replace(/\{date\}/g, longDate(date)).replace(/^(\*Set down by [^*\n]*?, )\d{1,2} [A-Z][a-z]+ \d{4}(\.?\*)$/m, (_, a, b) => a + longDate(date) + b);
  return { rel: 'news/' + base + '.html', fm, body, file: f, date, slug: base };
}).sort((a, b) => b.date.localeCompare(a.date));
for (const n of newsList) pages.set(n.rel, Object.assign(n, { news: true }));
{ const f = path.join(C, 'news', 'index.md'); if (fs.existsSync(f)) { const { fm, body } = md.parseFrontMatter(read(f)); pages.set('news/index.html', { rel: 'news/index.html', fm, body, file: f, newsArchive: true }); } }
// Contents entries with no page become a "chapter in preparation" page (the book has its binding before all its leaves).
for (const n of NAV) {
  if (n.id === 'home' || n.id === 'wiki' || !n.stub) continue;
  if (n.id === 'news' && !pages.has(n.href)) { pages.set(n.href, { rel: n.href, fm: { title: n.stub.title, description: n.stub.blurb }, body: '', newsIndex: true }); continue; }
  if (!pages.has(n.href)) pages.set(n.href, { rel: n.href, fm: { title: n.stub.title, description: n.stub.blurb }, body: '', stub: n });
}
if (!pages.has('index.html')) pages.set('index.html', { rel: 'index.html', fm: { title: 'Anniabreen Online' }, body: '', home: true });
pages.set('404.html', { rel: '404.html', fm: { title: 'This road is not on any map' }, body: '', notFound: true });

const prefixOf = rel => '../'.repeat(rel.split('/').length - 1);
const pending = new Set();
function linker(rel) {
  return href => {
    if (/^(https?:|mailto:|#)/.test(href)) return { href };
    const [pth, hash] = href.split('#');
    // The wiki lives in the site's wiki/ folder (built by tools/wiki), so any "../wiki/…" or "wiki/…" link means it, whatever the page depth.
    const wk = /^(?:\.\.\/)*wiki\/(.*)$/.exec(pth);
    if (wk) return { href: prefixOf(rel) + 'wiki/' + (wk[1] || 'index.html') + (hash ? '#' + hash : '') };
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), pth));
    // The gate: a link into the game (play/) or to a game build is refused in page text while closed; the one labelled link to
    // the offline test build comes from release.json "offline" and is drawn by the rail, not written in a page.
    if (release.gate === 'closed' && (/Shardfall_v/.test(pth) || /^play(\/|$)/.test(target) || /^(\.\.\/?)+(index\.html)?$/.test(target))) { fail(`${rel}: a link to the game while the gate is closed (${href})`); return { pending: true }; }
    if (target.startsWith('../')) return { href };                      // out of the site
    if (!pages.has(target) && !fs.existsSync(path.join(S, 'img', target))) { pending.add(`${rel} -> ${target}`); return { pending: true }; }
    return { href: pth + (hash ? '#' + hash : '') };
  };
}
const imgMap = rel => src => /^(https?:|\/)/.test(src) ? src : prefixOf(rel) + 'assets/' + src.replace(/^(\.\.?\/)+/, '');

// ---- components ---------------------------------------------------------------------------------------------------------
const NAV_ICON = id => id === 'mark' ? 'logo-mark.svg' : `icon-${id}.webp`;
function navHtml(rel, pre) {
  return NAV.map(n => {
    const here = n.href === rel || (n.id !== 'home' && n.href.includes('/') && rel.startsWith(n.href.split('/')[0] + '/') && !n.href.startsWith('..'));
    const ic = n.icon === 'q' ? '<span class="qmark" aria-hidden="true">?</span>' : `<img src="${pre}assets/img/${NAV_ICON(n.icon)}" alt="" width="26" height="26">`;
    return `<li><a href="${pre}${n.href}"${here ? ' aria-current="page"' : ''}>${ic}<span>${esc(n.label)}</span></a></li>`;
  }).join('');
}
const stripHtml = pre => ['news', 'world', 'guide', 'wiki'].map(id => { const n = NAV.find(x => x.id === id); return `<a href="${pre}${n.href}">${esc(n.label.replace('The ', ''))}</a>`; }).join('');
function playButton(pre) {
  // The online realm's Play button follows the gate. The offline test build (owner, 2026-12-17) gets its own labelled link while
  // release.json "offline" names it; it never says "Play now" and never stands for the online realm.
  const off = release.offline && release.offline.href ? `<a class="btn offline" href="${pre}${esc(release.offline.href)}">${esc(release.offline.label || 'Single-player test build')}</a><p class="small offline-note">${esc(release.offline.note || '')}</p>` : '';
  if (release.gate === 'closed' && release.beta) return betaButton() + off;
  if (release.gate === 'closed') return `<span class="btn off" role="link" aria-disabled="true">Play online: ${esc(release.message)}</span>` + off;
  return `<a class="btn" href="${esc(release.playUrl)}">Play now</a>` + off;
}
// The open beta's button (owner, 2026-12-23; open to all, 2026-12-24): its own address, the clearest thing on the page, with the
// Discord second. While release.json names it, the seal and footer say the beta is open ("message" stays the full launch's line).
const DISCORD_URL = (/class="discord-btn" href="([^"]+)"/.exec(read(path.join(S, 'partials', 'rail.html'))) || [])[1];
const BETA_URL = release.gate === 'closed' && release.beta ? release.beta.url : '';
const SEAL = BETA_URL ? 'Open beta: play now' : release.message;
function betaButton() {
  if (!BETA_URL) return '';
  return `<div class="beta-play"><a class="btn beta" href="${esc(BETA_URL)}">Play now</a><p class="small beta-note">Free open beta in your browser, 16+. 200 places, 50 online at once. Characters are wiped before launch, but once you have added your email you keep your character's name and get a beta cape and a title.</p></div>`;
}
const topPlay = () => BETA_URL ? `<a class="top-play" href="${esc(BETA_URL)}">Play now</a>` : '';
// the Discord invite near the top of the home page, seen on a phone without scrolling (owner, 2026-12-23); same link and emblem as the rail
const MAST_DISCORD = (() => {
  const rail = read(path.join(S, 'partials', 'rail.html')), href = (/class="discord-btn" href="([^"]+)"/.exec(rail) || [])[1], svg = (/<svg[\s\S]*?<\/svg>/.exec(rail) || [''])[0];
  return href ? `<p class="mast-discord"><a class="discord-btn" href="${href}" target="_blank" rel="noopener noreferrer">${svg}<span><strong>Join the Discord</strong><small>News, screenshots and playtests, first</small></span></a></p>` : '';
})();
// The beta video (owner, 2026-12-24; moved from the masthead to its old, smaller place in the page 2026-12-27): click to play with sound, never autoplay, so a phone's first load is only the poster.
function reelHtml(pre) {
  return `<figure class="reel"><div class="video" data-src="${pre}assets/media/reel/beta-reel.mp4" data-label="Video: You got into the beta"><img src="${pre}assets/media/reel/beta-reel-poster.webp" alt="You got into the beta: a painted disc marked BETA on an old computer keyboard" width="720" height="1280" loading="lazy" decoding="async"><button type="button" class="play-tr" hidden><span>Play the video</span></button><noscript><a href="${pre}assets/media/reel/beta-reel.mp4">Watch the video (MP4)</a></noscript></div><figcaption>Painted opening, staged in-game scenes, synthetic voice.</figcaption></figure>`;
}
function masthead(rel, pre, page) {
  const home = !!page.home;
  if (!home) return `<div class="masthead slim" role="region" aria-label="Anniabreen Online"><a href="${pre}index.html" class="mast-logo"><img src="${pre}assets/img/logo-horizontal.svg" alt="Anniabreen Online" width="300" height="121"></a></div>`;
  return `<div class="masthead" role="region" aria-label="Anniabreen Online"><div class="mast-inner"><h1 class="mast-h1"><img class="mast-logo-big" src="${pre}assets/img/logo.svg" alt="Anniabreen Online" width="360" height="145"></h1>` +
    `<p class="tagline">${esc(page.mast.tagline || 'A world worth living in. A world worth dying for.')}</p><p class="lede">${esc(page.mast.lede || '')}</p>` +
    `<div class="mast-actions">` + betaButton() + MAST_DISCORD + `</div>` +
    (BETA_URL ? '' : `<p class="seal"><img src="${pre}assets/img/seal-1.webp" alt="" width="64" height="64"><span>${esc(page.mast.seal || SEAL)}</span></p>`) +   // "Open beta: play now" would only repeat the button
    `</div></div>`;
}
function shot(id) { return SHOTS.find(s => s.id === id); }
function featuredHtml(pre) {
  const s = shot(FEATURED.id); if (!s) return '';
  return `<section class="panel"><h2>Screenshot of the Week</h2><figure class="fig rail-fig"><img src="${pre}assets/media/${esc(s.file)}" alt="${esc(s.caption)}" width="${s.w}" height="${s.h}" loading="lazy"><figcaption>${esc(s.title)} · ${esc(s.place)}</figcaption></figure><p class="small"><a href="${pre}screenshots/index.html">The gallery</a></p></section>`;
}
function dispatchesRail(pre) {
  const list = newsList.slice(0, 3);
  return `<section class="panel"><h2>Latest Dispatches</h2>` + (list.length ? `<ul class="plain">${list.map(n => `<li><span class="date">${esc(n.date)}</span> <a href="${pre}${n.rel}">${esc(n.fm.title)}</a></li>`).join('')}</ul>` : `<p class="small">The clerks have not yet sealed the first dispatch.</p>`) + `</section>`;
}
function badgeRow(fm) {
  const list = [].concat(fm.status || []).map(k => md.BADGE_LABEL[k]).filter(Boolean);
  return list.length ? `<p class="badges" aria-label="Status of the features described">${list.map(([c, l]) => `<span class="badge badge-${c}">${l}</span>`).join('')}</p>` : '';
}
function tocHtml(headings) {
  const h2 = headings.filter(h => h.level === 2);
  return h2.length >= 4 ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ul>${h2.map(h => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul></nav>` : '';
}
function crumbs(rel, title, pre) {
  if (rel === 'index.html' || rel === '404.html') return '';
  const parts = [`<a href="${pre}index.html">Home</a>`];
  const n = NAV.find(x => x.href !== 'index.html' && rel.startsWith(x.href.split('/')[0] + '/') && x.href.includes('/'));
  if (n && n.href !== rel) parts.push(`<a href="${pre}${n.href}">${esc(n.label)}</a>`);
  parts.push(`<span aria-current="page">${esc(title)}</span>`);
  return `<nav class="crumbs" aria-label="Breadcrumb">${parts.join(' › ')}</nav>`;
}
function chapterFor(rel) { const n = NAV.find(x => x.chapter && (x.href === rel || rel.startsWith(x.href.split('/')[0] + '/') && x.href.includes('/'))); return n && n.chapter; }
function chapterFig(rel, pre) { const c = chapterFor(rel); return c ? `<figure class="chapter"><img src="${pre}assets/img/chapter-${c}.webp" alt="" width="720" height="540" loading="lazy"></figure>` : ''; }
function checkedLine(fm) { return fm.checked ? `<p class="checked">Last checked against build ${esc(fm.checked)}. Current build: ${esc(VERSION)}.</p>` : ''; }

// ---- page bodies --------------------------------------------------------------------------------------------------------
// a dispatch with a film (front matter `thumb`) shows its picture under its title: small, and low on the home page
const filmThumb = (n, pre) => n.fm.thumb ? `<a class="dispatch-thumb" href="${pre}${n.rel}"><img src="${pre}assets/${esc(n.fm.thumb)}" alt="Video: ${esc(n.fm.title)}" width="1280" height="720" loading="lazy" decoding="async"></a>` : '';
function homeSections(body) {
  const secs = {}; let cur = null;
  for (const line of body.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const m = /^##\s+(.*)$/.exec(line);
    if (m) { cur = m[1].trim(); secs[cur] = []; } else if (cur) secs[cur].push(line);
  }
  const out = {}; for (const k of Object.keys(secs)) out[k] = secs[k].join('\n').trim();
  return out;
}
const stripAuthorNotes = t => t.split('\n').filter(l => !/^\*[^*].*\*\s*$/.test(l.trim()) || /^\*\*/.test(l.trim())).join('\n');
function homeBody(page, pre) {
  const secs = homeSections(page.body), opts = { link: linker('index.html'), image: imgMap('index.html') };
  page.mast = {}; for (const l of (secs['Masthead'] || '').split('\n')) { const m = /^(tagline|lede|seal):\s*(.*)$/.exec(l); if (m) page.mast[m[1]] = m[2]; }
  let h = `<section class="block beta-video"><h2>Watch the beta video</h2>${reelHtml(pre)}</section>`;
  if (secs['At a glance']) h += `<section class="block glance"><h2>At a glance</h2>${md.render(secs['At a glance'], opts).html}</section>`;
  const strip = ['new-castle-gate', 'new-meteors', 'new-night-inn', 'new-sunken-bell'].map(shot).filter(Boolean);
  h += `<p class="ctas"><a class="btn" href="${pre}guide/index.html">Read the handbook</a> <a class="btn alt" href="${pre}screenshots/index.html">See the screenshots</a> <a class="btn alt" href="${pre}news/index.html">Follow the dispatches</a></p>`;
  if (strip.length) h += `<section class="block"><h2>From the game</h2><div class="gallery home-strip">${strip.map(s => { const f = shotFiles(s); return `<figure class="shot"><a href="${pre}screenshots/index.html"><img src="${pre}assets/media/${esc(f.thumb)}"${f.srcset.length > 1 ? ` srcset="${f.srcset.map(x => pre + 'assets/media/' + esc(x)).join(', ')}" sizes="(max-width: 700px) 46vw, 220px"` : ''} alt="${esc(s.caption)}" width="${f.tw}" height="${Math.round(s.h * f.tw / s.w)}" loading="lazy" decoding="async"></a><figcaption>${esc(s.title)}${s.staged ? '<span class="staged">Staged scene</span>' : ''}</figcaption></figure>`; }).join('')}</div><p><a href="${pre}screenshots/index.html">All ${SHOTS.length} screenshots »</a></p></section>`;
  h += `<hr class="orn">`;
  if (secs['In Anniabreen']) h += `<section class="block"><h2>In Anniabreen</h2>${md.render(secs['In Anniabreen'], opts).html}</section><hr class="orn">`;
  h += `<section class="block" aria-labelledby="d-h"><h2 id="d-h">Royal Dispatches</h2>`;
  h += newsList.length ? newsList.slice(0, 3).map(n => `<article class="dispatch"><p class="date">${esc(n.date)}</p><h3><a href="${pre}${n.rel}">${esc(n.fm.title)}</a></h3>${filmThumb(n, pre)}<p>${esc(n.fm.standfirst || '')}</p></article>`).join('') + `<p><a href="${pre}news/index.html">All ${newsList.length} dispatches »</a></p>`
    : `<p class="quiet">The clerks have not yet sealed the first dispatch. Each will carry the date its change reached the game.</p>`;
  h += `</section><hr class="orn">`;
  if (secs['Four ways to live']) h += fourWays(secs['Four ways to live'], opts, pre) + `<hr class="orn">`;
  if (secs['The law in one picture']) h += lawPicture(secs['The law in one picture'], opts, pre);
  return h;
}
function tableRows(text) { const lines = text.split('\n').filter(l => /^\s*\|/.test(l)); return lines.slice(2).map(l => { let t = l.trim().replace(/^\|/, '').replace(/\|$/, ''); return t.split('|').map(c => c.trim()); }); }
function fourWays(text, opts, pre) {
  const rows = tableRows(stripAuthorNotes(text));
  const items = rows.map(([way, lines, link, status]) => {
    const lm = /^(.*?)\s*\(`([^`]+)`\)\s*$/.exec(link || '');
    const lk = lm ? opts.link(lm[2]) : null;
    const target = lk && lk.href ? `<a href="${pre}${esc(lk.href)}">${esc(lm[1])} »</a>` : `<span class="pending" title="This chapter is still being written">${esc(lm ? lm[1] : (link || '').replace(/`/g, ''))}</span>`;
    const bad = [...new Set([...((status || '').matchAll(/Playable|Online · verified|In testing|Coming soon/g))].map(m => m[0]))];
    return `<article class="way"><h3>${md.inline(way, opts)}</h3><p>${md.inline(lines, opts)}</p><p class="way-foot">${target} ${md.badges(bad.map(b => b).join(' ').replace(/(Playable|Online · verified|In testing|Coming soon)/g, '<strong>$1</strong>'))}</p></article>`;
  });
  return `<section class="block"><h2>Four ways to live</h2><div class="ways">${items.join('')}</div></section>`;
}
function lawPicture(text, opts, pre) {
  const rows = tableRows(stripAuthorNotes(text));
  const lk = /\[([^\]]+)\]\(([^)]+)\)/.exec(text);
  const l = lk ? opts.link(lk[2]) : null;
  return `<section class="block"><h2>The law in one picture</h2><div class="noto">${rows.map(([n, s]) => `<div class="noto-${n.toLowerCase()}"><p class="noto-name">${esc(n)}</p><p>${md.inline(s, opts)}</p></div>`).join('')}</div>` + (() => { const rest = stripAuthorNotes(text).split('\n').filter(l => !/^\s*\|/.test(l)).join('\n').trim(); return rest ? md.render(rest, opts).html : ''; })() + (l && l.href ? `<p><a href="${pre}${esc(l.href)}">The Law of Anniabreen »</a></p>` : '') + `</section>`;
}
function newsListHtml(pre) {
  return (newsList.length ? newsList.map(n => `<article class="dispatch"><p class="date">${esc(n.date)}</p><h3><a href="${pre}${n.rel}">${esc(n.fm.title)}</a></h3><p>${esc(n.fm.standfirst || '')}</p></article>`).join('') : `<p class="quiet">The clerks have not yet sealed the first dispatch.</p>`);
}
function newsIndexBody(pre) {
  return `<h1>Royal Dispatches</h1>` + newsListHtml(pre);
}

function stubBody(n, pre) {
  return `<h1>${esc(n.stub.title)}</h1><p class="standfirst">${esc(n.stub.blurb)}</p><p class="prep"><strong>This chapter is in preparation.</strong> The clerks of Abeerdoom are still writing it, and it will be bound into the book before the gates open.</p>` +
    `<p>In the meantime: <a href="${pre}law/index.html">The Law of Anniabreen</a>, <a href="${pre}faq.html">the FAQ</a> and <a href="${pre}wiki/index.html">the Wiki</a>.</p>`;
}
function notFoundBody(pre) {
  return `<h1>This road is not on any map</h1><figure class="chapter"><img src="${pre}assets/img/chapter-notfound.webp" alt="" width="720" height="540"></figure><p>The clerks have searched every ledger and found no page by that name. Choose a road from the contents, or start again from the <a href="${pre}index.html">gate</a>.</p>`;
}
// ---- the screenshot gallery (site/content/screenshots.json; every record is a capture of the real game) ---------------------
const CHAPTERS = { world: 'Towns', civilization: 'Towns', wilderness: 'The wilds', combat: 'Combat', law: 'Law and death', professions: 'Trades and homes', devices: 'Devices', figures: 'Characters', dungeons: 'Dungeons' };
function shotFiles(s) {
  if (!(s.sizes && s.sizes.length)) return { thumb: s.file, full: s.file, tw: s.w, srcset: '' };
  const base = s.file.replace(/-\d+\.webp$/, ''), sz = s.sizes.slice().sort((x, y) => x - y), small = sz.filter(x => x <= 800);
  return { thumb: `${base}-${sz[0]}.webp`, full: `${base}-${sz[sz.length - 1]}.webp`, tw: sz[0], srcset: small.map(x => `${base}-${x}.webp ${x}w`) };
}
function galleryHtml(pre) {
  const seen = new Set(), groups = new Map();
  for (const s of SHOTS) {
    if (seen.has(s.id)) { fail(`screenshots.json: duplicate id ${s.id}`); continue; } seen.add(s.id);
    const f = shotFiles(s);
    for (const x of new Set([f.thumb, f.full])) if (!fs.existsSync(path.join(ROOT, 'site', 'media', x))) fail(`screenshots.json: ${s.id}: missing file site/media/${x}`);
    const ch = CHAPTERS[s.chapter] || 'Other'; if (!groups.has(ch)) groups.set(ch, []); groups.get(ch).push(Object.assign({}, s, f));
  }
  const th = s => Math.round(s.h * s.tw / s.w);
  const note = s => [s.staged ? 'Staged scene' + (s.staging_note ? ': ' + s.staging_note.replace(/\.?$/, '.') : '.') : '', s.label || ''].filter(Boolean).join(' ');
  const filters = `<div class="gal-filter" role="group" aria-label="Show pictures of" hidden><button type="button" aria-pressed="true" data-f="">All (${seen.size})</button>${[...groups].map(([g, l]) => `<button type="button" aria-pressed="false" data-f="${esc(g)}">${esc(g)} (${l.length})</button>`).join('')}</div>`;
  return filters + [...groups].map(([g, list]) => `<section class="gal-group" data-g="${esc(g)}"><h2>${esc(g)}</h2><div class="gallery">` + list.map(s =>
    `<figure class="shot"><a href="${pre}assets/media/${esc(s.full)}" class="shot-link" data-caption="${esc(s.title + ' · ' + s.place + '. ' + s.caption + (note(s) ? ' ' + note(s) : ''))}"><img src="${pre}assets/media/${esc(s.thumb)}"${s.srcset.length > 1 ? ` srcset="${s.srcset.map(x => pre + 'assets/media/' + esc(x)).join(', ')}" sizes="(max-width: 700px) 92vw, 300px"` : ''} alt="${esc(s.caption)}" width="${s.tw}" height="${th(s)}" loading="lazy" decoding="async"></a>` +
    `<figcaption><strong>${esc(s.title)}</strong> · ${esc(s.place)}${note(s) ? `<span class="staged">${esc(note(s))}</span>` : ''}</figcaption></figure>`).join('') + `</div></section>`).join('');
}
function pageBody(page, pre) {
  const opts = { link: linker(page.rel), image: imgMap(page.rel) };
  const r = md.render(page.body, opts);
  let html = r.html;
  if (!/<h1[ >]/.test(html)) html = `<h1>${esc(page.fm.title)}</h1>` + html;
  const first = html.indexOf('</h1>') + 5;
  const since = page.news && BETA_URL && page.date < '2026-12-24' ? `<p class="since-beta"><strong>Since this was written the open beta has started.</strong> <a href="${esc(BETA_URL)}">Play now</a>, free in your browser.</p>` : '';
  const extra = (page.news ? `<p class="date">${esc(page.date)}</p>` : '') + since + badgeRow(page.fm) + (page.news ? '' : chapterFig(page.rel, pre)) + tocHtml(r.headings);
  html = html.slice(0, first) + extra + html.slice(first);
  return html + (page.fm.gallery ? galleryHtml(pre) : '') + checkedLine(page.fm);
}

// Home title and description: what the game is, in plain generic words (a browser sandbox MMORPG with full loot).
const HOME_TITLE = 'Anniabreen Online: play the free browser sandbox MMORPG now';
const HOME_DESC = 'Play now, free in your browser: the open beta of Anniabreen Online, an old-school sandbox MMORPG with full loot and open PvP. Phone or computer, 16+.';
// ---- render -------------------------------------------------------------------------------------------------------------
function plainText(h) { return h.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim(); }
function render(page) {
  const rel = page.rel, pre = prefixOf(rel);
  let main;
  if (page.home) main = homeBody(page, pre);
  else if (page.newsIndex) main = newsIndexBody(pre);
  else if (page.stub) main = stubBody(page.stub, pre);
  else if (page.notFound) main = notFoundBody(pre);
  else main = pageBody(page, pre) + (page.newsArchive ? `<h2>All dispatches</h2>` + newsListHtml(pre) : '');
  // Search-result text (SEO, 2026-12-18): written for people, generic wording only (no trademarks as keywords). A page without a
  // description of its own gets its first real paragraph, never the heading, badges and contents list run together.
  const firstPara = () => { const m = [...main.matchAll(/<p(?![^>]*class="(?:badges|date|checked|small|crumbs)")[^>]*>(.*?)<\/p>/gs)].map(x => plainText(x[1])).find(t => t.length >= 60); return m ? (m.length > 160 ? m.slice(0, 157).replace(/\s\S*$/, '') + '…' : m) : ''; };
  const desc = page.fm.description || page.fm.standfirst || (page.home ? HOME_DESC : firstPara() || 'Anniabreen Online, an old-school sandbox MMORPG for the browser.');
  const title = page.home ? HOME_TITLE : `${page.fm.title} · Anniabreen Online`;
  const ogShot = (() => { const m = /^shots\/(.+)$/.exec(page.fm.og_image || ''); return m && shot(m[1]); })();
  const og = SITE_URL + (ogShot ? 'assets/media/' + ogShot.file : 'assets/img/og-card.jpg');
  const ogDims = ogShot ? [ogShot.w, ogShot.h] : [1200, 630];
  const ogAlt = ogShot ? ogShot.caption : 'Anniabreen Online';
  const og_image_meta = `<meta property="og:image:width" content="${ogDims[0]}">\n<meta property="og:image:height" content="${ogDims[1]}">\n<meta property="og:image:alt" content="${esc(ogAlt)}">\n`;
  const canonical = SITE_URL + rel.replace(/index\.html$/, '');
  const ORG = { '@type': 'Organization', '@id': SITE_URL + '#org', name: 'Anniabreen Online', url: SITE_URL, logo: { '@type': 'ImageObject', url: SITE_URL + 'assets/img/logo-mark-180.png', width: 180, height: 180 } };
  const crumbLd = (() => {
    if (page.home || page.notFound || page.stub) return [];
    const items = [['Home', SITE_URL]];
    const n = NAV.find(x => x.href !== 'index.html' && rel.startsWith(x.href.split('/')[0] + '/') && x.href.includes('/'));
    if (n && n.href !== rel) items.push([n.label, SITE_URL + n.href.replace(/index\.html$/, '')]);
    items.push([page.fm.title, canonical]);
    return [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }];
  })();
  const ld = page.home ? [
    Object.assign({ '@context': 'https://schema.org' }, ORG),
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE_URL + '#website', name: 'Anniabreen Online', alternateName: 'Anniabreen', url: SITE_URL, inLanguage: 'en', publisher: { '@id': SITE_URL + '#org' } },
    { '@context': 'https://schema.org', '@type': 'VideoGame', name: 'Anniabreen Online', alternateName: 'Anniabreen', genre: ['MMORPG', 'Sandbox', 'Role-playing'], gamePlatform: 'Web browser', playMode: 'MultiPlayer', applicationCategory: 'Game', inLanguage: 'en', description: desc, url: SITE_URL, image: SITE_URL + 'assets/img/og-card.jpg', screenshot: ['abeerdoom-exchange-bridge', 'royal-docks', 'craft-smithing'].map(shot).filter(Boolean).map(s => SITE_URL + 'assets/media/' + s.file), publisher: { '@id': SITE_URL + '#org' } },
  ] : page.news ? crumbLd.concat([{ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: page.fm.title, datePublished: page.date, description: desc, url: canonical, image: og, author: { '@type': 'Organization', name: 'Anniabreen Online' }, publisher: { '@type': 'Organization', name: 'Anniabreen Online', logo: { '@type': 'ImageObject', url: SITE_URL + 'assets/img/logo-mark-180.png' } } }]) : crumbLd;
  const jsonld = ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>\n`).join('');
  const vars = { prefix: pre, version: VERSION, message: esc(SEAL), topplay: topPlay(), analytics_note: ANALYTICS.footNote(SITE_CFG) };
  // one Discord invite on the home page, the masthead's (owner, 2026-12-27: not one every few centimetres)
  const rail = fill(page.home ? RAIL.replace(/<section class="panel discord">[\s\S]*?<\/section>\s*/, '') : RAIL, Object.assign({}, vars, { play: playButton(pre), featured: featuredHtml(pre), dispatches: dispatchesRail(pre) }));
  const stubOrDead = page.stub || page.notFound || page.newsIndex && !newsList.length;
  return fill(LAYOUT, {
    prefix: pre, title: esc(title), description: esc(desc), canonical, og_type: page.news ? 'article' : 'website', og_image_meta, og_title: esc(page.home ? 'Anniabreen Online: play now, free in your browser' : page.fm.title),
    og_image: og, robots: stubOrDead ? '<meta name="robots" content="noindex">\n' : '<meta name="robots" content="index,follow,max-image-preview:large">\n', og_alt: esc(ogAlt), jsonld, head_extra: ANALYTICS.headExtra(SITE_CFG), bodyclass: page.home ? 'home' : 'inner',
    strip: stripHtml(pre), topplay: topPlay(), masthead: masthead(rel, pre, page), nav: navHtml(rel, pre),
    main: `<div class="page">${crumbs(rel, page.fm.title, pre)}${main}</div>`, rail, footer: fill(FOOT, vars),
  });
}

// ---- write --------------------------------------------------------------------------------------------------------------
fs.rmSync(OUT, { recursive: true, force: true });
const rendered = new Map();
for (const page of pages.values()) rendered.set(page.rel, render(page));
for (const [rel, html] of rendered) { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); }
for (const d of ['css', 'js', 'fonts', 'img']) copyTree(path.join(S, d), path.join(OUT, 'assets', d));
copyTree(path.join(ROOT, 'site', 'media'), path.join(OUT, 'assets', 'media'));
const sitemap = [...pages.values()].filter(p => !p.stub && !p.notFound && !p.newsIndex).map(p => `<url><loc>${SITE_URL}${p.rel.replace(/index\.html$/, '')}</loc>${p.news && /^\d{4}-\d\d-\d\d$/.test(p.date) ? `<lastmod>${p.date}</lastmod>` : ''}</url>`).join('\n');
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`);

// ---- checks: every local reference in every page exists ------------------------------------------------------------------
for (const [rel, html] of rendered) {
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+?)(?:#[^"]*)?"/g)) {
    const u = m[1]; if (/^(https?|mailto)/.test(u) || u === '') continue;
    const f = path.normalize(path.join(OUT, path.dirname(rel), u.endsWith('/') ? u + 'index.html' : u));
    if (!f.startsWith(OUT) || f.startsWith(path.join(OUT, 'wiki') + path.sep) || f.startsWith(path.join(OUT, 'play') + path.sep)) continue;   // wiki/ and play/ are built after the site (tools/wiki, pages.yml)
    if (!fs.existsSync(f)) fail(`${rel}: missing local file ${u}`);
  }
}
if (pending.size) { (STRICT ? errors : warnings).push(`${pending.size} link(s) to pages not written yet (shown as plain text):\n   ` + [...pending].sort().join('\n   ')); }
for (const w of warnings) console.log('note: ' + w);
if (errors.length) { for (const e of errors) console.error('ERROR: ' + e); process.exit(1); }
console.log(`site: ${rendered.size} pages, gate ${release.gate}, build ${VERSION} -> ${OUT}`);
