#!/usr/bin/env node
// Wiki coverage check (S5-3): every row of docs/website/FEATURE_STATUS.md must have a wiki entry (tools/wiki/coverage.json), and
// the phrase named for the row must appear on that wiki page. Also checks every internal link and #anchor of the built wiki.
//   node tools/wiki/coverage.js <builtWikiDir> [--write]     --write regenerates docs/website/WIKI_COVERAGE.md
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const dir = path.resolve(process.argv[2] || path.join(ROOT, '_site', 'wiki'));
const reg = fs.readFileSync(path.join(ROOT, 'docs', 'website', 'FEATURE_STATUS.md'), 'utf8');
const rows = [...reg.matchAll(/^\|\s*([A-Z]\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/gm)].map(m => ({ id: m[1], feature: m[2].replace(/\s+/g, ' '), off: m[3], on: m[4] }));
const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'coverage.json'), 'utf8'));
const html = {}; for (const f of fs.readdirSync(dir)) if (f.endsWith('.html')) html[f.slice(0, -5)] = fs.readFileSync(path.join(dir, f), 'utf8');
const text = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').toLowerCase();
const errs = [], lines = [];
for (const r of rows) {
  const m = map[r.id];
  if (!m) { errs.push(`${r.id}: no wiki entry in tools/wiki/coverage.json (${r.feature})`); continue; }
  const [page, phrase] = m;
  if (page === 'internal') { lines.push(`| ${r.id} | ${r.feature} | not public | ${phrase} |`); continue; }
  if (!html[page]) { errs.push(`${r.id}: wiki page "${page}" does not exist`); continue; }
  const ok = text(html[page]).includes(phrase.toLowerCase());
  if (!ok) errs.push(`${r.id}: "${phrase}" not found on ${page}.html`);
  lines.push(`| ${r.id} | ${r.feature} | [${page}](../../site/content/wiki/) | ${ok ? 'yes' : '**missing**'} |`.replace('](../../site/content/wiki/)', `](#)`).replace(/\[([^\]]+)\]\(#\)/, '`$1.html`'));
}
for (const id of Object.keys(map)) if (id !== '_doc' && !rows.some(r => r.id === id)) errs.push(`${id}: in coverage.json but not in FEATURE_STATUS.md`);
// links and anchors
const ids = {}; for (const [p, h] of Object.entries(html)) ids[p] = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
let nlinks = 0;
for (const [p, h] of Object.entries(html)) for (const m of h.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
  const u = m[1]; if (/^(https?:|mailto:|\.\.\/)/.test(u)) continue; nlinks++;
  let [f, a] = u.split('#'); f = f === '' ? p : f === './' ? 'index' : f.replace(/\.html$/, '');
  if (!html[f]) { errs.push(`${p}.html: link to missing page ${u}`); continue; }
  if (a && !ids[f].has(a)) errs.push(`${p}.html: link ${u} has no such anchor`);
}
if (process.argv.includes('--write')) {
  const out = `# Wiki coverage report

Every row of [FEATURE_STATUS.md](FEATURE_STATUS.md) must have an entry in the player wiki (website task S5-3). This report is
generated: \`node tools/wiki/build_wiki.js _site/wiki && node tools/wiki/coverage.js _site/wiki --write\`. The mapping is
\`tools/wiki/coverage.json\` (row, wiki page, a phrase that must appear on it). \`tests/check-site.py\` fails when a row has no
entry, when a named phrase is missing from its page, or when an internal wiki link or anchor is broken.

**${rows.length} rows, ${lines.filter(l => !/not public/.test(l)).length} covered by a wiki page, ${lines.filter(l => /not public/.test(l)).length} deliberately not public.** ${Object.keys(html).length} wiki pages, ${nlinks} internal links checked.

| Row | Feature | Wiki page | Phrase found |
| --- | --- | --- | --- |
${lines.join('\n')}

Rows marked "not public" are operations or staff tools that the owner's rules keep out of public copy.
The wiki is regenerated from the game's own tables, so its numbers cannot drift; prose pages live in
\`site/content/wiki/*.md\` and the older ones in \`tools/wiki/build_wiki.js\`.
`;
  fs.writeFileSync(path.join(ROOT, 'docs', 'website', 'WIKI_COVERAGE.md'), out);
}
if (errs.length) { for (const e of errs) console.error('COVERAGE: ' + e); process.exit(1); }
console.log(`wiki coverage: ${rows.length} rows, ${Object.keys(html).length} pages, ${nlinks} internal links ok`);
