#!/usr/bin/env node
// Posts each given dispatch (site/content/news/*.md) to the Discord webhook in $WEBHOOK as one embed: title, summary, link.
// Used by .github/workflows/news-discord.yml. No dependencies. With DRY_RUN=1 it prints the messages instead of sending them.
const fs = require('fs'), path = require('path');
const md = require('./markdown');
const site = (process.env.SITE_URL || 'https://anniabreen.com/launch/').replace(/\/?$/, '/');
(async () => {
  let failed = 0;
  for (const f of process.argv.slice(2)) {
    const { fm } = md.parseFrontMatter(fs.readFileSync(f, 'utf8'));
    const url = site + 'news/' + path.basename(f, '.md') + '.html';
    const msg = { username: 'Royal Dispatches', allowed_mentions: { parse: [] },
      embeds: [{ title: String(fm.title || 'A new dispatch').slice(0, 256), url, description: String(fm.standfirst || '').slice(0, 2000),
        footer: { text: (fm.voice || 'Clerk of the Royal Dispatches') + ' · ' + (fm.date || path.basename(f).slice(0, 10)) }, color: 0xc9a24a }] };
    if (process.env.DRY_RUN) { console.log(JSON.stringify(msg)); continue; }
    const r = await fetch(process.env.WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) });
    console.log(path.basename(f), r.status); if (!r.ok) failed++;
  }
  process.exit(failed ? 1 : 0);
})();
