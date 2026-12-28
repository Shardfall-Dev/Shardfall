// Posts one prepared announcement (tools/discord/announcements/<name>.json) into its channel as a gold embed under a painted
// header, once: a bot post with the same embed title already in the channel means it was posted, and nothing happens.
// In an announcement channel the post is also published to servers that follow it.
//   node tools/discord/announce.mjs --guild ID --file tools/discord/announcements/2026-12-19-a-week-at-the-forge.json [--apply]
// Token: DISCORD_SETUP_TOKEN (GitHub secret, run by the "Discord server setup" workflow's "announce" input). Never print it.
// File: { "channel": "announcements", "image": "marketing/discord/header-….jpg", "embeds": [ … ] }; text may use {#channel},
// {site}, {invite} and {date}. The owner approves each announcement before it is run with --apply.
// "content" is the line above the embed, and the only place a mention pings: {@Name} there is looked up among the server's members
// (display name, nickname or username, exactly one match) and only that member may be pinged. With a token the lookup also runs in a
// dry run, so it can be checked before anything is posted.
// Dates (owner, 2026-12-23): an announcement says the day it goes live. Write {date} in the text (filled with the day it is posted,
// Warsaw time; with --edit, the day the post first went out); a written-out date in the text or a date in the header's file name is
// refused, and header art carries no date (tools/discord/header.py refuses one).
//   --edit   changes the post already in the channel (same embed title) in place, header included: nobody is pinged again.
import fs from 'node:fs';
import path from 'node:path';

const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const APPLY = !!arg('apply', false), EDIT = !!arg('edit', false), GUILD = arg('guild', process.env.DISCORD_GUILD_ID || ''), TOKEN = process.env.DISCORD_SETUP_TOKEN || '';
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
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const warsaw = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const longDate = d => { const [y, m, dd] = warsaw(d).split('-').map(Number); return `${dd} ${MONTHS[m - 1]} ${y}`; };
  const written = JSON.stringify(POST.embeds).match(new RegExp(`\\b\\d{1,2} (?:${MONTHS.join('|')}) \\d{4}\\b`));
  if (written) throw new Error(`the text names a date ("${written[0]}"): write {date}, which is filled with the day the post goes live`);
  if (POST.image && /\d{4}-\d\d-\d\d/.test(path.basename(POST.image))) throw new Error('the header file name carries a date: header art has no date (the text says {date})');
  const ch0 = chans.find(c => plain(c.name) === POST.channel), me = APPLY ? await api('GET', '/users/@me') : null;
  const recent = APPLY && ch0 ? await api('GET', `/channels/${ch0.id}/messages?limit=50`) : [];
  const mine = t => recent.find(m => m.author.id === me.id && (m.embeds || []).some(e => e.title === t));
  let liveDay = new Date();
  const fill = s => String(s).replace(/\{date\}/g, () => longDate(liveDay)).replace(/\{#([\w-]+)\}/g, (_, n) => APPLY && idOf(n) ? `<#${idOf(n)}>` : '#' + n)
    .replace(/\{invite\}/g, perm ? `https://discord.gg/${perm.code}` : SITE).replace(/\{site\}/g, SITE);
  const deep = v => typeof v === 'string' ? fill(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v;
  const users = [], names = [...new Set([...String(POST.content || '').matchAll(/\{@([^}]+)\}/g)].map(m => m[1]))], ids = {};
  for (const name of names) {
    if (!TOKEN || !GUILD) { if (APPLY) throw new Error('a mention needs the token and the server id'); continue; }
    const want = name.toLowerCase();
    const found = await api('GET', `/guilds/${GUILD}/members/search?limit=100&query=${encodeURIComponent(name.split(/[\s.]/)[0])}`);
    const hit = found.filter(m => [m.nick, m.user.global_name, m.user.username].some(x => String(x || '').toLowerCase() === want));
    if (hit.length !== 1) throw new Error(`mention "${name}": ${hit.length} members match (${found.length} found by the search)`);
    ids[name] = hit[0].user.id; users.push(hit[0].user.id);
    console.log(`mention "${name}": one member found`);
  }
  const content = POST.content ? fill(String(POST.content).replace(/\{@([^}]+)\}/g, (_, n) => ids[n] ? `<@${ids[n]}>` : '@' + n)) : undefined;
  const embeds = deep(POST.embeds).map(e => Object.assign({ color }, e));
  const size = JSON.stringify(embeds).length;
  for (const e of embeds) {
    if ((e.fields || []).length > 25) throw new Error('more than 25 fields in one embed');
    for (const f of e.fields || []) if (f.value.length > 1024 || f.name.length > 256) throw new Error('field too long: ' + f.name);
    if ((e.description || '').length > 4096) throw new Error('description over 4096 characters');
  }
  if (size > 6000) throw new Error(`embed text ${size} characters, over 6000`);
  const title = deep(POST.embeds[0].title), old = APPLY ? mine(title) : null;
  if (EDIT && old) { liveDay = new Date(old.timestamp); embeds.splice(0, embeds.length, ...deep(POST.embeds).map(e => Object.assign({ color }, e))); }
  console.log(`${APPLY ? '' : '[dry run] '}#${POST.channel}: "${title}" (${embeds.length} embed(s), ${size} characters${POST.image ? ', header ' + path.basename(POST.image) : ''})`);
  console.log('  ' + String(embeds[0].description || '').split('\n')[0]);
  if (!APPLY) return console.log('dry run finished.');
  const ch = ch0; if (!ch) throw new Error('no channel #' + POST.channel);
  const files = [...(POST.image ? [POST.image] : []), ...(POST.images || [])].map(f => ({ path: path.join(ROOT, f), name: path.basename(f), type: 'image/jpeg' }));
  if (files.length > 10) throw new Error('Discord takes at most 10 pictures on one post');
  if (EDIT) {
    if (!old) throw new Error('--edit: no post titled "' + title + '" in #' + POST.channel);
    await api('PATCH', `/channels/${ch.id}/messages/${old.id}`, { content, embeds, attachments: files.map((f, i) => ({ id: i, filename: f.name })), allowed_mentions: { parse: [] } }, files);
    return console.log(`edited the post of ${longDate(liveDay)} in place (followers' copies follow; nobody is pinged).`);
  }
  if (old) return console.log('already posted, nothing to do.');
  const made = await api('POST', `/channels/${ch.id}/messages`, { content, embeds, allowed_mentions: { parse: [], users } }, files);
  console.log('posted.');
  if (ch.type === 5) await api('POST', `/channels/${ch.id}/messages/${made.id}/crosspost`).then(() => console.log('published to following servers.'), e => console.warn('WARN publish:', e.message));
})().catch(e => { console.error(e.message); process.exit(1); });
