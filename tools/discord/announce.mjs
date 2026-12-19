// Posts one prepared announcement (tools/discord/announcements/<name>.json) into its channel as a gold embed under a painted
// header, once: a bot post with the same embed title already in the channel means it was posted, and nothing happens.
// In an announcement channel the post is also published to servers that follow it.
//   node tools/discord/announce.mjs --guild ID --file tools/discord/announcements/2026-12-19-a-week-at-the-forge.json [--apply]
// Token: DISCORD_SETUP_TOKEN (GitHub secret, run by the "Discord server setup" workflow's "announce" input). Never print it.
// File: { "channel": "announcements", "image": "marketing/discord/header-….jpg", "embeds": [ … ] }; text may use {#channel},
// {site} and {invite}. The owner approves each announcement before it is run with --apply.
import fs from 'node:fs';
import path from 'node:path';

const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const APPLY = !!arg('apply', false), GUILD = arg('guild', process.env.DISCORD_GUILD_ID || ''), TOKEN = process.env.DISCORD_SETUP_TOKEN || '';
const ROOT = new URL('../../', import.meta.url).pathname;
const FILE = arg('file', ''); if (!FILE) { console.error('--file is needed'); process.exit(2); }
const POST = JSON.parse(fs.readFileSync(path.resolve(ROOT, FILE), 'utf8'));
const CFG = JSON.parse(fs.readFileSync(new URL('./polish.json', import.meta.url), 'utf8'));
const SITE = (process.env.SITE_URL || 'https://anniabreen.com/').replace(/\/?$/, '/');
const plain = n => String(n).replace(/^.*│/, '').replace(/^[^\p{L}\p{N}]+/u, '');
if (APPLY && (!GUILD || !TOKEN)) { console.error('needs --guild and DISCORD_SETUP_TOKEN'); process.exit(2); }

async function api(method, p, body, files) {
  for (let tries = 0; tries < 6; tries++) {
    const headers = { Authorization: 'Bot ' + TOKEN, 'User-Agent': 'DiscordBot (https://github.com/Shardfall-Dev/Shardfall, 1.0)' };
    let payload;
    if (files && files.length) {
      payload = new FormData(); payload.append('payload_json', JSON.stringify(body));
      files.forEach((f, i) => payload.append(`files[${i}]`, new Blob([fs.readFileSync(f.path)], { type: f.type }), f.name));
    } else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch('https://discord.com/api/v10' + p, { method, headers, body: payload });
    if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise(s => setTimeout(s, Math.ceil((j.retry_after || 1) * 1000) + 150)); continue; }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { j = text; }
    if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${typeof j === 'string' ? j : JSON.stringify(j)}`);
    return j;
  }
  throw new Error(`${method} ${p}: rate limited too long`);
}

(async () => {
  const color = parseInt((POST.color || CFG.color).replace('#', ''), 16);
  const chans = APPLY ? await api('GET', `/guilds/${GUILD}/channels`) : [];
  const idOf = n => (chans.find(c => plain(c.name) === n) || {}).id;
  const invites = APPLY ? await api('GET', `/guilds/${GUILD}/invites`).catch(() => []) : [];
  const perm = invites.find(i => !i.max_age && !i.max_uses && !i.temporary);
  const fill = s => String(s).replace(/\{#([\w-]+)\}/g, (_, n) => APPLY && idOf(n) ? `<#${idOf(n)}>` : '#' + n)
    .replace(/\{invite\}/g, perm ? `https://discord.gg/${perm.code}` : SITE).replace(/\{site\}/g, SITE);
  const deep = v => typeof v === 'string' ? fill(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v;
  const embeds = deep(POST.embeds).map(e => Object.assign({ color }, e));
  const size = JSON.stringify(embeds).length;
  for (const e of embeds) {
    if ((e.fields || []).length > 25) throw new Error('more than 25 fields in one embed');
    for (const f of e.fields || []) if (f.value.length > 1024 || f.name.length > 256) throw new Error('field too long: ' + f.name);
    if ((e.description || '').length > 4096) throw new Error('description over 4096 characters');
  }
  if (size > 6000) throw new Error(`embed text ${size} characters, over 6000`);
  const title = embeds[0].title;
  console.log(`${APPLY ? '' : '[dry run] '}#${POST.channel}: "${title}" (${embeds.length} embed(s), ${size} characters${POST.image ? ', header ' + path.basename(POST.image) : ''})`);
  if (!APPLY) return console.log('dry run finished.');
  const ch = chans.find(c => plain(c.name) === POST.channel); if (!ch) throw new Error('no channel #' + POST.channel);
  const me = await api('GET', '/users/@me');
  const recent = await api('GET', `/channels/${ch.id}/messages?limit=50`);
  if (recent.some(m => m.author.id === me.id && (m.embeds || []).some(e => e.title === title))) return console.log('already posted, nothing to do.');
  const files = POST.image ? [{ path: path.join(ROOT, POST.image), name: path.basename(POST.image), type: 'image/jpeg' }] : [];
  const made = await api('POST', `/channels/${ch.id}/messages`, { embeds, allowed_mentions: { parse: [] } }, files);
  console.log('posted.');
  if (ch.type === 5) await api('POST', `/channels/${ch.id}/messages/${made.id}/crosspost`).then(() => console.log('published to following servers.'), e => console.warn('WARN publish:', e.message));
})().catch(e => { console.error(e.message); process.exit(1); });
