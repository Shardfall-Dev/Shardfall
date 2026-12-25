#!/usr/bin/env node
/* Finds or makes the private channel #player-alerts and its webhook, for the game server's "somebody is playing" pings
   (docs/server/PLAYER_ALERTS.md). Run by the "Deploy server" workflow with DISCORD_BOT_TOKEN and DISCORD_GUILD_ID; it hands
   PLAYER_ALERT_WEBHOOK and PLAYER_ALERT_MENTION (the server's owner) to the later steps through $GITHUB_ENV.
   The repository and its logs are public: the webhook address is a password, masked and never printed. No dependencies. */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const CHANNEL = 'player-alerts', HOOK = 'Town Crier', VIEW = String(1n << 10n);

export async function ensure(token, guild, fetcher = fetch) {
  async function bot(method, p, body) {
    const r = await fetcher('https://discord.com/api/v10' + p, { method, headers: { Authorization: 'Bot ' + token, 'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://github.com/Shardfall-Dev/Shardfall, 1.0)' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status}`);
    return r.json();
  }
  const plain = n => String(n).replace(/^.*│/, '').replace(/^[^\p{L}\p{N}]+/u, '');   // polish.mjs may give channels an emblem
  const g = await bot('GET', `/guilds/${guild}`);
  const channels = await bot('GET', `/guilds/${guild}/channels`);
  let ch = channels.find(c => c.type === 0 && plain(c.name) === CHANNEL);
  if (!ch) {
    const me = await bot('GET', '/users/@me');
    const staff = channels.find(c => c.type === 4 && plain(c.name) === 'STAFF');
    ch = await bot('POST', `/guilds/${guild}/channels`, { name: CHANNEL, type: 0, parent_id: staff ? staff.id : null,
      topic: 'A ping when somebody starts playing on the test server.',
      permission_overwrites: [{ id: guild, type: 0, allow: '0', deny: VIEW }, { id: me.id, type: 1, allow: VIEW, deny: '0' }] });
  }
  /* never send pings into a channel everybody can read */
  if (!(ch.permission_overwrites || []).some(o => o.id === guild && (BigInt(o.deny) & BigInt(VIEW)))) throw new Error(`#${CHANNEL} is not private: close it to @everyone first`);
  const hooks = await bot('GET', `/channels/${ch.id}/webhooks`);
  const h = hooks.find(w => w.name === HOOK && w.token) || await bot('POST', `/channels/${ch.id}/webhooks`, { name: HOOK });
  return { webhook: `https://discord.com/api/webhooks/${h.id}/${h.token}`, token: h.token, owner: g.owner_id };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const token = process.env.DISCORD_BOT_TOKEN, guild = process.env.DISCORD_GUILD_ID, out = process.env.GITHUB_ENV;
  if (!token || !guild || !out) console.log('no bot token or server id: player pings are left as they are');
  else try {
    const r = await ensure(token, guild);
    console.log(`::add-mask::${r.token}`); console.log(`::add-mask::${r.webhook}`);
    fs.appendFileSync(out, `PLAYER_ALERT_WEBHOOK=${r.webhook}\nPLAYER_ALERT_MENTION=${r.owner}\n`);
    console.log(`#${CHANNEL} is ready`);
  } catch (e) { console.log('::warning::Player pings were not set up: ' + e.message); process.exitCode = 1; }
}
