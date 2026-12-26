#!/usr/bin/env node
// Posts each given dispatch (site/content/news/*.md) to Discord as one embed: title, summary, link.
// Used by .github/workflows/news-discord.yml and by tools/discord/setup.mjs (which backfills #dev-log). No dependencies.
// Where it posts: the webhook URL in $WEBHOOK, or else, with the server's bot token in $DISCORD_BOT_TOKEN and the server id in
// $DISCORD_GUILD_ID, the "Royal Dispatches" webhook of #dev-log (made on first use). A webhook URL is a password: never printed.
// With DRY_RUN=1 it prints the messages instead of sending them. With --edit it changes the earlier posts in place (no new ping).
// The footer date is the day the dispatch went live (tools/site/news_date.js), not the day it was drafted.
const fs = require('fs'), path = require('path');
const md = require('./markdown');
const { liveDate } = require('./news_date');
const site = () => (process.env.SITE_URL || 'https://anniabreen.com/').replace(/\/?$/, '/');

function message(f) {
  const { fm } = md.parseFrontMatter(fs.readFileSync(f, 'utf8'));
  const url = site() + 'news/' + path.basename(f, '.md') + '.html';
  return { username: 'Royal Dispatches', allowed_mentions: { parse: [] },
    embeds: [{ title: String(fm.title || 'A new dispatch').slice(0, 256), url, description: String(fm.standfirst || '').slice(0, 2000),
      footer: { text: (fm.voice || 'Clerk of the Royal Dispatches') + ' · ' + liveDate(f, fm) }, color: 0xc9a24a }] };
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

// changes the dispatch posts already in the webhook's channel (found by their link) in place: nobody is pinged again
async function edit(token, guild, hook, files) {
  const [, id] = hook.match(/webhooks\/(\d+)\//);
  const w = await bot(token, 'GET', `/webhooks/${id}`);
  const recent = (await bot(token, 'GET', `/channels/${w.channel_id}/messages?limit=100`)).filter(m => m.webhook_id);
  // without the message-content intent the bot reads other senders' posts without their embeds: read each through its webhook
  const tokens = { [id]: hook.match(/webhooks\/\d+\/([\w-]+)/)[1] };
  const full = async m => {
    if (!(m.webhook_id in tokens)) tokens[m.webhook_id] = (await bot(token, 'GET', `/webhooks/${m.webhook_id}`).catch(() => ({}))).token || '';
    if ((m.embeds || []).length || !tokens[m.webhook_id]) return m;
    return bot(token, 'GET', `/webhooks/${m.webhook_id}/${tokens[m.webhook_id]}/messages/${m.id}`).catch(() => m);
  };
  let failed = 0;
  for (const f of files) {
    const msg = message(f), url = msg.embeds[0].url, title = msg.embeds[0].title;
    let old = null;
    for (const m of recent) { const x = await full(m); if ((x.embeds || []).some(e => e.url === url || e.title === title)) { old = x; break; } }
    if (!old) { console.log(path.basename(f), `no earlier post to edit (${recent.length} webhook posts read)`); failed++; continue; }
    if (!tokens[old.webhook_id]) { console.log(path.basename(f), 'posted by a webhook the bot cannot edit through'); failed++; continue; }
    await bot(token, 'PATCH', `/webhooks/${old.webhook_id}/${tokens[old.webhook_id]}/messages/${old.id}`, { embeds: msg.embeds, allowed_mentions: { parse: [] } });
    console.log(path.basename(f), 'edited in place:', msg.embeds[0].footer.text);
  }
  return failed;
}

module.exports = { message, webhookFor, post, edit };

if (require.main === module) (async () => {
  const dry = !!process.env.DRY_RUN;
  let hook = process.env.WEBHOOK || '';
  if (!hook && !dry && process.env.DISCORD_BOT_TOKEN && process.env.DISCORD_GUILD_ID) hook = await webhookFor(process.env.DISCORD_BOT_TOKEN, process.env.DISCORD_GUILD_ID);
  if (!hook && !dry) { console.log('no webhook and no bot token: nothing to announce'); return; }
  // `discord: announced` in the front matter: the same news already has its own post in #announcements, so it is not posted twice.
  const args = process.argv.slice(2), files = args.filter(a => a !== '--edit' && (args.includes('--edit') || md.parseFrontMatter(fs.readFileSync(a, 'utf8')).fm.discord !== 'announced'));
  if (!files.length) { console.log('nothing to post: already announced by hand'); return; }
  if (args.includes('--edit')) {
    if (dry || !process.env.DISCORD_BOT_TOKEN) { console.log('--edit needs the bot token and no DRY_RUN'); process.exit(dry ? 0 : 1); }
    process.exit(await edit(process.env.DISCORD_BOT_TOKEN, process.env.DISCORD_GUILD_ID, hook, files) ? 1 : 0);
  }
  process.exit(await post(hook, files, dry) ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
