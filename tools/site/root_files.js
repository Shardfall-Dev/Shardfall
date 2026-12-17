#!/usr/bin/env node
// Writes robots.txt, sitemap.xml (a sitemap index of /launch/ and /wiki/) and 404.html at the root of the Pages output.
// Run after build_site.js and build_wiki.js.
//   node tools/site/root_files.js <siteRoot> [--origin=https://preview.test/]
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, '_site'));
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site', 'content', 'site.json'), 'utf8'));
const origin = ((process.argv.find(a => a.startsWith('--origin=')) || '').slice(9) || cfg.origin).replace(/\/?$/, '/');
const maps = [cfg.launch, cfg.wiki].map(p => origin + p + 'sitemap.xml');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nDisallow: /admin/\n${maps.map(m => 'Sitemap: ' + m).join('\n')}\n`);
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.map(m => `<sitemap><loc>${m}</loc></sitemap>`).join('\n')}\n</sitemapindex>\n`);
// The site's own "not on any map" page for any missing address on the domain (GitHub Pages serves /404.html), its links and
// pictures resolved from /launch/ by a <base> element.
const nf = path.join(OUT, cfg.launch, '404.html');
if (fs.existsSync(nf)) fs.writeFileSync(path.join(OUT, '404.html'), fs.readFileSync(nf, 'utf8').replace('<head>', `<head>\n<base href="/${cfg.launch}">`));
console.log('root files: robots.txt, sitemap.xml' + (fs.existsSync(nf) ? ', 404.html' : '') + ' ->', OUT);
