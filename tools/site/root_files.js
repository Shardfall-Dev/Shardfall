#!/usr/bin/env node
// Root files of the Pages output, written after build_site.js (the website at the domain root, owner 2026-12-17) and
// build_wiki.js (wiki/), and after pages.yml has put the offline test build in play/:
//   robots.txt                  both sitemaps; admin/ and play/ are not for search engines
//   launch/<page>.html          one redirect per website page, from where the site lived until 2026-12-17 (old links keep working)
//   Shardfall_v<current>.html   a redirect to play/ (the old root game link)
//   google<id>.html             Search Console file verification, named in site.json verification.googleFile (keep it: removing it drops ownership)
//   compose/index.html          opens a mail app already filled in from the address's #part (to, s, b); holds no addresses or texts
//   404.html                    the site's own 404 page, which also sends any other old /launch/… or /Shardfall_v….html address on
//   node tools/site/root_files.js <siteRoot> [--origin=https://preview.test/]
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, '_site'));
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'content', 'site.json'), 'utf8'));
const origin = ((process.argv.find(a => a.startsWith('--origin=')) || '').slice(9) || cfg.origin).replace(/\/?$/, '/');
const SITE = origin + cfg.launch, PLAY = cfg.play || 'play/', OLD = cfg.old_site || 'launch/';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)).map(x => e.name + '/' + x) : [e.name]) : [];
fs.mkdirSync(OUT, { recursive: true });

const gf = (cfg.verification || {}).googleFile || '';
if (gf) { if (!/^google[0-9a-f]{16}\.html$/.test(gf)) throw new Error('site.json: verification.googleFile must look like google0123456789abcdef.html'); fs.writeFileSync(path.join(OUT, gf), `google-site-verification: ${gf}\n`); }
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nDisallow: /admin/\nDisallow: /${PLAY}\nSitemap: ${SITE}sitemap.xml\nSitemap: ${origin}${cfg.wiki}sitemap.xml\n`);

const redirect = (to, title) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>\n<meta name="robots" content="noindex">\n<link rel="canonical" href="${esc(to)}">\n<meta http-equiv="refresh" content="0; url=${esc(to)}">\n<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>\n</head><body><p>This page has moved: <a href="${esc(to)}">${esc(to)}</a>.</p></body></html>\n`;
const skip = new RegExp(`^(${[cfg.wiki, PLAY, 'admin/', OLD].map(x => x.replace(/\/$/, '')).join('|')})/`);
const sitePages = walk(OUT).filter(f => f.endsWith('.html') && !skip.test(f) && !/^Shardfall_v/.test(f));
for (const rel of sitePages) {
  if (rel === '404.html') continue;
  const f = path.join(OUT, OLD, rel); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, redirect(SITE + rel.replace(/(^|\/)index\.html$/, '$1'), 'Moved · Anniabreen Online'));
}
const games = fs.readdirSync(ROOT).filter(f => /^Shardfall_v[\d.]+\.html$/.test(f));
for (const g of games) fs.writeFileSync(path.join(OUT, g), redirect(origin + PLAY, 'Anniabreen Online, single-player test build'));

// /compose/#to=…&s=…&b=…: a phone page that hands a prepared mail to the Gmail or Mail app. The mail travels after the #, which is never
// sent to the server, and nothing is opened or sent until the person presses a button and then the app's own Send.
fs.mkdirSync(path.join(OUT, 'compose'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'compose', 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><title>Open a mail · Anniabreen Online</title>
<style>:root{color-scheme:light dark}body{font:17px/1.45 system-ui,sans-serif;max-width:32em;margin:0 auto;padding:20px;overflow-wrap:anywhere}
a{display:block;text-align:center;padding:16px;margin:12px 0;border-radius:12px;background:#1d5fd1;color:#fff;text-decoration:none;font-weight:600}[hidden]{display:none}</style></head>
<body><h1>Open this mail</h1><p id="none">There is no mail in this link.</p>
<div id="mail" hidden><p>To: <span id="to"></span><br>Subject: <span id="subject"></span></p><a id="gmail">Open in Gmail</a><a id="mailto">Open in Mail</a></div>
<script>(function(){function show(){var p=new URLSearchParams(location.hash.slice(1)),to=p.get('to')||'',s=p.get('s')||'',b=p.get('b')||'';
var ok=/^[^\\s@,;?&#]+@[^\\s@,;?&#]+$/.test(to),$=function(i){return document.getElementById(i)};$('mail').hidden=!ok;$('none').hidden=ok;if(!ok)return;
$('to').textContent=to;$('subject').textContent=s;var q='subject='+encodeURIComponent(s)+'&body='+encodeURIComponent(b.replace(/\\r?\\n/g,'\\r\\n'));
$('gmail').href='googlegmail:///co?to='+encodeURIComponent(to)+'&'+q;$('mailto').href='mailto:'+to+'?'+q;}
addEventListener('hashchange',show);show();})()</script></body></html>
`);

// 404: the site's page (built at the root), plus a small script for old addresses no stub covers.
const nf = path.join(OUT, '404.html');
if (fs.existsSync(nf)) {
  const js = `<script>(function(){var p=location.pathname,q=location.search+location.hash;` +
    `if(/^\\/${OLD.replace(/\/$/, '')}(\\/|$)/.test(p))location.replace(p.replace(/^\\/${OLD.replace(/\/$/, '')}/,'')||'/');` +
    `else if(/^\\/Shardfall_v[\\d.]+(_offline)?\\.html$/.test(p))location.replace('/${PLAY}'+q);})()</script>`;
  const h = fs.readFileSync(nf, 'utf8'); if (!h.includes('Shardfall_v[')) fs.writeFileSync(nf, h.replace('<head>', '<head>\n<base href="/">').replace('</head>', js + '\n</head>'));
}
console.log(`root files: robots.txt, ${sitePages.length - 1} redirects in /${OLD}, ${games.length} game redirect(s), 404 forwarding -> ${OUT}`);
