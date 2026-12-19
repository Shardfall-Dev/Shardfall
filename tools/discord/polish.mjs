#!/usr/bin/env node
/* The look of the official Discord server, from tools/discord/polish.json (marketing/DISCORD.md A10, A11). Run after setup.mjs:
   DISCORD_SETUP_TOKEN=<bot token> node tools/discord/polish.mjs --guild <server id> [--apply]
   It labels categories and channels with emblems and sets their topics, keeps the channels listed under "closed" hidden from
   @everyone (staff still see them), sets the welcome screen, and replaces the bot's own posts in #welcome, #rules and #faq with
   embeds that have a header picture, then pins them. It deletes only messages the bot itself wrote, never anyone else's.
   Without --apply it prints what it would do. Needs Node 18+. */
import fs from 'node:fs';
import path from 'node:path';
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const APPLY = !!arg('apply', false), GUILD = arg('guild', process.env.DISCORD_GUILD_ID || ''), TOKEN = process.env.DISCORD_SETUP_TOKEN || '';
const ROOT = new URL('../../', import.meta.url).pathname;
const CFG = JSON.parse(fs.readFileSync(arg('config', new URL('./polish.json', import.meta.url)), 'utf8'));
const SITE = (process.env.SITE_URL || 'https://anniabreen.com/').replace(/\/?$/, '/');
if (APPLY && (!TOKEN || !/^\d{15,22}$/.test(String(GUILD)))) { console.error('need DISCORD_SETUP_TOKEN and --guild <numeric server id> to apply'); process.exit(2); }
const log = (...x) => console.log(APPLY ? '' : '[dry run]', ...x);
const VIEW = 1n << 10n;
const plain = n => String(n).replace(/^.*│/, '').replace(/^[^\p{L}\p{N}]+/u, '');

async function api(method, p, body, files) {
  if (!APPLY) return null;
  for (let tries = 0; tries < 6; tries++) {
    const headers = { Authorization: 'Bot ' + TOKEN, 'User-Agent': 'DiscordBot (https://github.com/Shardfall-Dev/Shardfall, 1.0)', 'X-Audit-Log-Reason': 'Anniabreen Online server polish' };
    let payload;
    if (files && files.length) {   // a message with attachments: multipart, the JSON in payload_json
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
const soft = async (what, fn) => { try { return await fn(); } catch (e) { console.warn('WARN', what + ':', e.message); return null; } };

(async () => {
  const chans = APPLY ? await api('GET', `/guilds/${GUILD}/channels`) : [];
  const roles = APPLY ? await api('GET', `/guilds/${GUILD}/roles`) : [];
  const find = n => chans.find(c => plain(c.name) === n);
  const idOf = n => (find(n) || {}).id || `chan:${n}`;

  // ---- emblems and topics ----
  for (const [name, label] of Object.entries(CFG.categories)) {
    const c = chans.find(x => x.type === 4 && plain(x.name) === name);
    if (APPLY && !c) { console.warn('WARN no category', name); continue; }
    if (c && c.name === label) continue;
    log(`category ${name} → ${label}`); if (c) await soft('rename ' + name, () => api('PATCH', `/channels/${c.id}`, { name: label }));
  }
  for (const [name, o] of Object.entries(CFG.channels)) {
    const c = find(name); if (APPLY && !c) { console.warn('WARN no channel', name); continue; }
    const body = {}; if (o.label && (!c || c.name !== o.label)) body.name = o.label;
    if (o.topic && (!c || c.topic !== o.topic) && (!c || c.type !== 2)) body.topic = o.topic;
    if (!Object.keys(body).length) continue;
    log(`#${name}:`, Object.keys(body).join(' and ')); if (c) await soft('#' + name, () => api('PATCH', `/channels/${c.id}`, body));
  }

  // ---- Discord's own starter channels (#ogólny / #general, voice Ogólny / General, their categories) go; every channel sits in its category ----
  const PLAN = JSON.parse(fs.readFileSync(new URL('./server.json', import.meta.url), 'utf8'));
  const ours = new Map(); for (const cat of PLAN.categories) for (const ch of cat.channels) ours.set(ch.name, cat.name);
  const cats = chans.filter(c => c.type === 4);
  const catOf = c => cats.find(x => x.id === c.parent_id);
  const STARTER = CFG.cleanup || {};
  if (APPLY) console.log('channel map:', chans.filter(c => c.type !== 4).map(c => `${(catOf(c) || { name: '-' }).name}/${c.name}(${c.type})`).join(', '));
  const guild = APPLY ? await api('GET', `/guilds/${GUILD}`) : {};
  const pinned = new Set([guild.system_channel_id, guild.rules_channel_id, guild.public_updates_channel_id, guild.safety_alerts_channel_id].filter(Boolean));
  for (const c of chans.filter(c => c.type !== 4)) {
    const starter = (STARTER.channels || []).includes(c.name) && !(catOf(c) && ours.get(plain(c.name)) && plain(catOf(c).name) === ours.get(plain(c.name)));
    if (!starter) continue;
    if (pinned.has(c.id)) { console.warn('WARN', c.name, 'is a server system channel, not deleted'); continue; }
    if (c.type === 0) {
      const msgs = await soft('read #' + c.name, () => api('GET', `/channels/${c.id}/messages?limit=50`)) || [];
      const people = msgs.filter(m => !m.author.bot && m.type === 0 && m.author.id !== guild.owner_id);
      if (msgs.length) console.log(`#${c.name} holds ${msgs.length} message(s):`, msgs.map(m => `${m.author.username}${m.author.id === guild.owner_id ? ' (owner)' : ''} ${m.timestamp.slice(0, 16)}`).join(', '));
      if (people.length) { console.warn('WARN', `#${c.name} has ${people.length} message(s) from people, not deleted`); continue; }
    }
    log(`delete Discord's starter channel ${c.name}`); await soft('delete ' + c.name, () => api('DELETE', `/channels/${c.id}`));
    chans.splice(chans.indexOf(c), 1);
  }
  for (const k of cats.filter(k => (STARTER.categories || []).includes(k.name))) {
    if (chans.some(c => c.parent_id === k.id)) { console.warn('WARN category', k.name, 'still has channels, kept'); continue; }
    log(`delete empty starter category ${k.name}`); await soft('delete ' + k.name, () => api('DELETE', `/channels/${k.id}`));
  }
  for (const c of chans.filter(c => c.type !== 4)) {
    const want = ours.get(plain(c.name)); if (!want) continue;
    const k = cats.find(x => plain(x.name) === want); if (!k || c.parent_id === k.id) continue;
    log(`move #${plain(c.name)} into ${want}`); await soft('move ' + c.name, () => api('PATCH', `/channels/${c.id}`, { parent_id: k.id, lock_permissions: true }));
  }

  // ---- closed until the server has people: @everyone loses View Channel, staff keep it ----
  const staff = (CFG.closed.staff || []).map(n => (roles.find(r => r.name === n) || {}).id).filter(Boolean);
  for (const name of CFG.closed.channels) {
    const c = find(name); if (APPLY && !c) { console.warn('WARN no channel', name); continue; }
    log(`close #${name} (staff still see it)`); if (!c) continue;
    const ow = id => (c.permission_overwrites || []).find(o => o.id === id) || { allow: '0', deny: '0' };
    const e = ow(GUILD); await soft('close #' + name, () => api('PUT', `/channels/${c.id}/permissions/${GUILD}`, { type: 0, allow: String(BigInt(e.allow) & ~VIEW), deny: String(BigInt(e.deny) | VIEW) }));
    for (const rid of staff) { const o = ow(rid); await soft('staff view #' + name, () => api('PUT', `/channels/${c.id}/permissions/${rid}`, { type: 0, allow: String(BigInt(o.allow) | VIEW), deny: String(BigInt(o.deny) & ~VIEW) })); }
  }

  // ---- welcome screen (shown where onboarding is off; kept in step with it) ----
  const ws = CFG.welcome_screen;
  log('welcome screen:', ws.channels.map(x => '#' + x.channel).join(', '));
  await soft('welcome screen', () => api('PATCH', `/guilds/${GUILD}/welcome-screen`, { enabled: true, description: ws.description,
    welcome_channels: ws.channels.map(x => ({ channel_id: idOf(x.channel), description: x.description, emoji_name: x.emoji })) }));

  // ---- the pinned embeds ----
  const invites = APPLY ? (await soft('read invites', () => api('GET', `/guilds/${GUILD}/invites`))) || [] : [];
  const perm = invites.find(i => !i.max_age && !i.max_uses && !i.temporary);
  const fill = s => String(s).replace(/\{#([\w-]+)\}/g, (_, n) => APPLY ? `<#${idOf(n)}>` : '#' + n)
    .replace(/\{invite\}/g, perm ? `https://discord.gg/${perm.code}` : 'https://anniabreen.com/').replace(/\{site\}/g, SITE);
  const deep = v => typeof v === 'string' ? fill(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v;
  const color = parseInt(CFG.color.replace('#', ''), 16);
  const me = APPLY ? await api('GET', '/users/@me') : { id: 'BOT' };
  for (const [name, posts] of Object.entries(CFG.posts)) {
    const c = find(name); if (APPLY && !c) { console.warn('WARN no channel', name); continue; }
    const old = APPLY ? ((await soft('read #' + name, () => api('GET', `/channels/${c.id}/messages?limit=50`))) || []).filter(m => m.author && m.author.id === me.id) : [];
    log(`#${name}: replace ${APPLY ? old.length : 'the bot\'s'} old post(s) with ${posts.length} embed post(s), pinned`);
    for (const m of old) await soft('delete old post', () => api('DELETE', `/channels/${c.id}/messages/${m.id}`));
    for (const p of posts) {
      const embeds = deep(p.embeds).map(e => Object.assign({ color }, e));
      const files = p.image ? [{ path: path.join(ROOT, p.image), name: path.basename(p.image), type: 'image/jpeg' }] : [];
      if (!APPLY) { const n = JSON.stringify(embeds).length; if (n > 6000) console.warn('WARN embed text over 6000 characters in #' + name); continue; }
      const made = await soft('post #' + name, () => api('POST', `/channels/${c.id}/messages`, { embeds, allowed_mentions: { parse: [] } }, files));
      if (made) await soft('pin', () => api('PUT', `/channels/${c.id}/pins/${made.id}`));
    }
  }
  console.log(APPLY ? 'polish done.' : 'dry run finished.');
})().catch(e => { console.error(e.message); process.exit(1); });
