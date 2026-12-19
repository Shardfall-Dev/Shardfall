#!/usr/bin/env node
/* Builds the official Discord server from tools/discord/server.json through a bot (owner's guide: marketing/DISCORD.md Part B).
   DISCORD_SETUP_TOKEN=<bot token> node tools/discord/setup.mjs --guild <server id> [--apply] [--config tools/discord/server.json]
   Without --apply it only prints the plan (a dry run; no token needed). With --apply it creates what is missing, matched by name:
   roles, the @everyone limits, categories and channels with their permissions, Community (verification, filters, rules and updates
   channels), announcement / forum / stage channels, onboarding, AutoMod rules, and the first posts in #rules, #welcome and #faq.
   It never deletes, renames or edits anything that already exists, and it never posts twice in a channel that has messages.
   Needs Node 18+ (global fetch). The setup bot needs Administrator while it runs; remove the bot from the server afterwards. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const APPLY = !!arg('apply', false), GUILD = arg('guild', process.env.DISCORD_GUILD_ID || ''), TOKEN = process.env.DISCORD_SETUP_TOKEN || '';
const CFG = JSON.parse(fs.readFileSync(arg('config', new URL('./server.json', import.meta.url)), 'utf8'));
if (APPLY && (!TOKEN || !/^\d{15,22}$/.test(String(GUILD)))) { console.error('need DISCORD_SETUP_TOKEN and --guild <numeric server id> to apply'); process.exit(2); }

const P = { CREATE_INSTANT_INVITE: 0, KICK_MEMBERS: 1, BAN_MEMBERS: 2, MANAGE_CHANNELS: 4, MANAGE_GUILD: 5, ADD_REACTIONS: 6, VIEW_AUDIT_LOG: 7,
  VIEW_CHANNEL: 10, SEND_MESSAGES: 11, MANAGE_MESSAGES: 13, EMBED_LINKS: 14, ATTACH_FILES: 15, READ_MESSAGE_HISTORY: 16, MENTION_EVERYONE: 17,
  CONNECT: 20, SPEAK: 21, MUTE_MEMBERS: 22, MOVE_MEMBERS: 24, MANAGE_NICKNAMES: 27, MANAGE_ROLES: 28, MANAGE_EVENTS: 33, MANAGE_THREADS: 34,
  CREATE_PUBLIC_THREADS: 35, SEND_MESSAGES_IN_THREADS: 38, MODERATE_MEMBERS: 40 };
const bits = names => names.reduce((s, n) => { if (!(n in P)) throw new Error('unknown permission ' + n); return s | (1n << BigInt(P[n])); }, 0n);
const TYPE = { text: 0, voice: 2, category: 4, announcement: 5, stage: 13, forum: 15 };
const COMMUNITY_ONLY = new Set(['announcement', 'stage', 'forum']);
const hex = h => parseInt(String(h || '#000000').replace('#', ''), 16);
let SNOW = 0n; const snow = () => String(((BigInt(Date.now()) - 1420070400000n) << 22n) + (SNOW++));
const log = (...x) => console.log(APPLY ? '' : '[dry run]', ...x);

async function api(method, path, body) {
  if (!APPLY) return null;
  for (let tries = 0; tries < 6; tries++) {
    const r = await fetch('https://discord.com/api/v10' + path, { method, headers: { Authorization: 'Bot ' + TOKEN, 'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://github.com/Shardfall-Dev/Shardfall, 1.0)', 'X-Audit-Log-Reason': 'Anniabreen Online server setup' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise(s => setTimeout(s, Math.ceil((j.retry_after || 1) * 1000) + 100)); continue; }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { j = text; }
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${typeof j === 'string' ? j : JSON.stringify(j)}`);
    return j;
  }
  throw new Error(`${method} ${path}: rate limited too long`);
}
const soft = async (what, fn) => { try { return await fn(); } catch (e) { console.warn('WARN', what + ':', e.message, '(continuing; do this step by hand, see marketing/DISCORD.md Part B)'); return null; } };

(async () => {
  const guild = APPLY ? await api('GET', `/guilds/${GUILD}`) : { id: 'GUILD', features: [], roles: [] };
  console.log(APPLY ? `server: ${guild.name} (${guild.id})` : 'dry run: nothing is sent to Discord');
  // ---- roles, in config order: Discord adds each new role at the bottom, so the first one created (Developer) ends up highest ----
  const roles = APPLY ? await api('GET', `/guilds/${GUILD}/roles`) : [];
  const roleId = n => (roles.find(r => r.name === n) || {}).id || `role:${n}`;
  for (const r of CFG.roles) {
    if (roles.find(x => x.name === r.name)) { log('role exists:', r.name); continue; }
    log('create role', r.name);
    const made = await api('POST', `/guilds/${GUILD}/roles`, { name: r.name, color: hex(r.color), hoist: !!r.hoist, mentionable: false, permissions: String(bits(r.permissions || [])) });
    if (made) roles.push(made);
  }
  // @everyone may not mention everyone or create invites (anti-raid; staff make the one permanent invite)
  const every = roles.find(r => r.id === GUILD);
  if (every) { const p = BigInt(every.permissions) & ~bits(CFG.server.everyone_deny); if (p !== BigInt(every.permissions)) { log('limit @everyone'); await api('PATCH', `/guilds/${GUILD}/roles/${GUILD}`, { permissions: String(p) }); } }
  else log('limit @everyone:', CFG.server.everyone_deny.join(', '));

  // ---- channels: categories, then plain channels; Community-only types after Community is on ----
  const chans = APPLY ? await api('GET', `/guilds/${GUILD}/channels`) : [];
  // channels and categories are matched by their plain name: polish.mjs may give them an emblem label ("📜│rules", "🍺 Tavern")
  const plain = n => String(n).replace(/^.*│/, '').replace(/^[^\p{L}\p{N}]+/u, '');
  const chanId = n => (chans.find(c => plain(c.name) === n) || {}).id || `chan:${n}`;
  const ro = CFG.readonly, view = 1n << BigInt(P.VIEW_CHANNEL);
  const overwrites = (cat, ch) => {
    const o = [];
    if (cat.private) { o.push({ id: GUILD, type: 0, allow: '0', deny: String(view) }); for (const n of cat.private) o.push({ id: roleId(n), type: 0, allow: String(view), deny: '0' }); }
    if (ch.readonly) { o.push({ id: GUILD, type: 0, allow: '0', deny: String(bits(ro.deny_everyone)) }); for (const n of ro.allow_roles) o.push({ id: roleId(n), type: 0, allow: String(bits(['SEND_MESSAGES', 'CREATE_PUBLIC_THREADS', 'SEND_MESSAGES_IN_THREADS', 'MENTION_EVERYONE'])), deny: '0' }); }
    if (ch.role_only) { o.push({ id: GUILD, type: 0, allow: '0', deny: String(view) }); for (const n of [ch.role_only, 'Developer', 'Moderator']) o.push({ id: roleId(n), type: 0, allow: String(view), deny: '0' }); }
    return o;
  };
  async function makeChannel(cat, ch, parent) {
    if (chans.find(c => plain(c.name) === ch.name.toLowerCase().replace(/ /g, '-') || plain(c.name) === ch.name)) { log('channel exists:', ch.name); return; }
    log(`create ${ch.type} #${ch.name} in ${cat.name}`);
    const body = { name: ch.name, type: TYPE[ch.type], parent_id: parent, position: cat.channels.indexOf(ch), permission_overwrites: overwrites(cat, ch) };
    if (ch.topic && ch.type !== 'voice') body.topic = ch.topic;
    if (ch.type === 'forum' && ch.tags) body.available_tags = ch.tags.map(name => ({ name }));
    const made = await soft('create #' + ch.name, () => api('POST', `/guilds/${GUILD}/channels`, body)); if (made) chans.push(made);
  }
  for (const cat of CFG.categories) {
    let c = chans.find(x => x.type === 4 && plain(x.name) === cat.name);
    if (!c) { log('create category', cat.name); c = await api('POST', `/guilds/${GUILD}/channels`, { name: cat.name, type: 4, permission_overwrites: cat.private ? overwrites(cat, {}) : [] }); if (c) chans.push(c); }
    for (const ch of cat.channels) if (!COMMUNITY_ONLY.has(ch.type)) await makeChannel(cat, ch, c && c.id);
  }
  // ---- Community: verification Medium, media filter for everyone, @mentions-only notifications, rules + updates channels ----
  const s = CFG.server;
  if (!guild.features.includes('COMMUNITY')) {
    log(`enable Community (rules #${s.rules_channel}, updates #${s.updates_channel}, verification ${s.verification_level}, filter ${s.explicit_content_filter})`);
    await soft('enable Community', () => api('PATCH', `/guilds/${GUILD}`, { features: [...guild.features, 'COMMUNITY'], verification_level: s.verification_level,
      explicit_content_filter: s.explicit_content_filter, default_message_notifications: s.default_message_notifications,
      rules_channel_id: chanId(s.rules_channel), public_updates_channel_id: chanId(s.updates_channel) }));
  } else log('Community already on');
  for (const cat of CFG.categories) { const c = chans.find(x => x.type === 4 && plain(x.name) === cat.name); for (const ch of cat.channels) if (COMMUNITY_ONLY.has(ch.type)) await makeChannel(cat, ch, c && c.id); }

  // ---- onboarding ----
  const ob = CFG.onboarding;
  log('onboarding: default channels', ob.default_channels.join(', '), '·', ob.prompts.length, 'questions');
  await soft('onboarding', () => api('PUT', `/guilds/${GUILD}/onboarding`, { enabled: true, mode: 0, default_channel_ids: ob.default_channels.map(chanId),
    // Discord wants an id on every new prompt and option: any unused snowflake-shaped number (made from the clock, as its own client does)
    prompts: ob.prompts.map(q => ({ id: snow(), type: 0, title: q.title, single_select: !!q.single, required: false, in_onboarding: true,
      options: q.options.map(o => ({ id: snow(), title: o.title, ...(o.emoji ? { emoji_name: o.emoji } : {}), role_ids: (o.roles || []).map(roleId), channel_ids: (o.channels || []).map(chanId) })) })) }));

  // ---- AutoMod ----
  const am = CFG.automod, alert = { type: 2, metadata: { channel_id: chanId(am.alert_channel) } }, exempt = am.exempt_roles.map(roleId);
  const existing = APPLY ? (await soft('read AutoMod', () => api('GET', `/guilds/${GUILD}/auto-moderation/rules`)) || []) : [];
  const rule = async (name, body) => { if (existing.find(r => r.name === name)) { log('AutoMod rule exists:', name); return; } log('AutoMod rule', name);
    await soft('AutoMod ' + name, () => api('POST', `/guilds/${GUILD}/auto-moderation/rules`, Object.assign({ name, enabled: true, exempt_roles: exempt }, body))); };
  await rule('Mention spam', { event_type: 1, trigger_type: 5, trigger_metadata: { mention_total_limit: am.mention_limit, mention_raid_protection_enabled: true }, actions: [{ type: 1 }, alert, { type: 3, metadata: { duration_seconds: 600 } }] });
  await rule('Spam', { event_type: 1, trigger_type: 3, actions: [{ type: 1 }, alert] });
  await rule('Slurs and sexual content', { event_type: 1, trigger_type: 4, trigger_metadata: { presets: [2, 3] }, actions: [{ type: 1 }, alert] });
  await rule('Scams', { event_type: 1, trigger_type: 1, trigger_metadata: { keyword_filter: am.scam_keywords }, actions: [{ type: 1 }, alert, { type: 3, metadata: { duration_seconds: 3600 } }] });
  await rule('Invites', { event_type: 1, trigger_type: 1, trigger_metadata: { keyword_filter: am.invite_keywords }, actions: [{ type: 1 }, alert] });
  await rule('Scam names', { event_type: 2, trigger_type: 6, trigger_metadata: { keyword_filter: am.scam_keywords }, actions: [{ type: 4 }] });

  // ---- first posts (only into empty channels) ----
  for (const [ch, text] of Object.entries(CFG.posts)) {
    const id = chanId(ch);
    if (APPLY) { const msgs = await soft('read #' + ch, () => api('GET', `/channels/${id}/messages?limit=5`)); if (!msgs || msgs.length) { log(`#${ch} already has messages, not posting`); continue; } }
    log(`post in #${ch} (${text.length} characters)`);
    for (let i = 0; i < text.length; i += 1900) await soft('post #' + ch, () => api('POST', `/channels/${id}/messages`, { content: text.slice(i, i + 1900), allowed_mentions: { parse: [] } }));
  }
  // ---- server profile and the one permanent invite (marketing/DISCORD.md A2) ----
  const sv = CFG.server;
  if (sv.description || sv.system_channel) {
    log('server profile: description' + (sv.system_channel ? ', join messages in #' + sv.system_channel : ''));
    await soft('server profile', () => api('PATCH', `/guilds/${GUILD}`, Object.assign({}, sv.description ? { description: sv.description } : {},
      sv.system_channel ? { system_channel_id: chanId(sv.system_channel), system_channel_flags: 0b0110 } : {})));   // join messages on; boost notices and setup tips off
  }
  // ---- the gate against spam (owner, 2026-12-19: "need to do some gate for anti spamming") ----
  if (sv.safety_alerts_channel) { log('raid and DM-spam alerts to #' + sv.safety_alerts_channel);
    await soft('safety alerts channel', () => api('PATCH', `/guilds/${GUILD}`, { safety_alerts_channel_id: chanId(sv.safety_alerts_channel) })); }
  for (const [ch, sec] of Object.entries(sv.slowmode || {})) { log(`slow mode ${sec} s in #${ch}`);
    await soft('slow mode #' + ch, () => api('PATCH', `/channels/${chanId(ch)}`, { rate_limit_per_user: sec })); }
  if (sv.screening) { log(`rules screening: newcomers accept ${sv.screening.rules.length} rules before they can talk`);
    await soft('rules screening', () => api('PATCH', `/guilds/${GUILD}/member-verification`, { enabled: true, description: sv.screening.description,
      form_fields: [{ field_type: 'TERMS', label: 'Read and agree to the server rules', values: sv.screening.rules, required: true }] })); }
  if (sv.invite_channel) {
    const id = chanId(sv.invite_channel);
    const have = APPLY ? ((await soft('read invites', () => api('GET', `/channels/${id}/invites`))) || []).find(i => !i.max_age && !i.max_uses && !i.temporary) : null;
    const inv = have || (APPLY ? await soft('permanent invite', () => api('POST', `/channels/${id}/invites`, { max_age: 0, max_uses: 0, temporary: false, unique: false })) : null);
    log(inv ? `permanent invite: https://discord.gg/${inv.code}` : `create a permanent invite to #${sv.invite_channel} (never expires, no use limit)`);
  }
  // ---- #dev-log carries the website's dispatches (owner, 2026-12-19), oldest first, through the "Royal Dispatches" webhook; only into an empty channel ----
  if (sv.devlog && sv.devlog.backfill) {
    const news = require('../site/news_discord.js'), dir = new URL('../../site/content/news/', import.meta.url).pathname;
    const files = fs.readdirSync(dir).filter(n => /^\d{4}-\d\d-\d\d-.+\.md$/.test(n)).sort().map(n => path.join(dir, n));
    const msgs = APPLY ? await soft('read #' + sv.devlog.channel, () => api('GET', `/channels/${chanId(sv.devlog.channel)}/messages?limit=5`)) : [];
    if (msgs && msgs.length) log(`#${sv.devlog.channel} already has messages, not backfilling`);
    else { log(`post ${files.length} dispatches into #${sv.devlog.channel}, oldest first`);
      if (APPLY) await soft('dispatches to #' + sv.devlog.channel, async () => { const hook = await news.webhookFor(TOKEN, GUILD, sv.devlog.channel, sv.devlog.webhook_name);
        if (await news.post(hook, files)) throw new Error('some dispatches were not posted'); }); }
  }
  console.log(APPLY ? 'done. Now do the manual steps in marketing/DISCORD.md Part B (rules screening, invite link, bots), then remove the setup bot.' : 'dry run finished.');
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
