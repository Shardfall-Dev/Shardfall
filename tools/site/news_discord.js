#!/usr/bin/env node
// Posts each given dispatch (site/content/news/*.md) to Discord as one embed: title, summary, link.
// Used by .github/workflows/news-discord.yml and by tools/discord/setup.mjs (which backfills #dev-log). No dependencies.
// Where it posts: the webhook URL in $WEBHOOK, or else, with the server's bot token in $DISCORD_BOT_TOKEN and the server id in
// $DISCORD_GUILD_ID, the "Royal Dispatches" webhook of #dev-log (made on first use). A webhook URL is a password: never printed.
// With DRY_RUN=1 it prints the messages instead of sending them.
const fs = require('fs'), path = require('path');
const md = require('./markdown');
const site = () => (process.env.SITE_URL || 'https://anniabreen.com/').replace(/\/?$/, '/');

function message(f) {
  const { fm } = md.parseFrontMatter(fs.readFileSync(f, 'utf8'));
  const url = site() + 'news/' + path.basename(f, '.md') + '.html';
  return { username: 'Royal Dispatches', allowed_mentions: { parse: [] },
    embeds: [{ title: String(fm.title || 'A new dispatch').slice(0, 256), url, description: String(fm.standfirst || '').slice(0, 2000),
      footer: { text: (fm.voice || 'Clerk of the Royal Dispatches') + ' · ' + (fm.date || path.basename(f).slice(0, 10)) }, color: 0xc9a24a }] };
}

async function bot(token, method, p, body) {
  const r = await fetch('https://discord.com/api/v10' + p, { method, headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json',
    'User-Agent': 'DiscordBot (https://github.com/Shardfall-Dev/Shardfall, 1.0)' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${p.replace(/\/webhooks\/\d+\/[\w-]+/, '/webhooks/…')} → ${r.status}`);
  return r.status === 204 ? null : r.json();
}

// the webhook URL of `name` in the channel called `channel` (made if missing), found with the bot token
async function webhookFor(token, guild, channel = 'dev-log', name = 'Royal Dispatches') {
  const ch = (await bot(token, 'GET', `/guilds/${guild}/channels`)).find(c => c.name === channel || String(c.name).replace(/^.*│/, '').replace(/^[^\p{L}\p{N}]+/u, '') === channel);
  if (!ch) throw new Error('no #' + channel + ' channel');
  const hooks = await bot(token, 'GET', `/channels/${ch.id}/webhooks`);
  const h = hooks.find(w => w.name === name && w.token) || await bot(token, 'POST', `/channels/${ch.id}/webhooks`, { name });
  return `https://discord.com/api/webhooks/${h.id}/${h.token}`;
}

async function post(hook, files, dry) {
  let failed = 0;
  for (const f of files) {
    const msg = message(f);
    if (dry) { console.log(JSON.stringify(msg)); continue; }
    for (let tries = 0; tries < 5; tries++) {
      const r = await fetch(hook + '?wait=true', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise(s => setTimeout(s, Math.ceil((j.retry_after || 1) * 1000) + 200)); continue; }
      console.log(path.basename(f), r.status); if (!r.ok) failed++; break;
    }
    await new Promise(s => setTimeout(s, 1200));   // webhooks allow about 5 posts in 2 s
  }
  return failed;
}

module.exports = { message, webhookFor, post };

if (require.main === module) (async () => {
  const dry = !!process.env.DRY_RUN;
  let hook = process.env.WEBHOOK || '';
  if (!hook && !dry && process.env.DISCORD_BOT_TOKEN && process.env.DISCORD_GUILD_ID) hook = await webhookFor(process.env.DISCORD_BOT_TOKEN, process.env.DISCORD_GUILD_ID);
  if (!hook && !dry) { console.log('no webhook and no bot token: nothing to announce'); return; }
  process.exit(await post(hook, process.argv.slice(2), dry) ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
