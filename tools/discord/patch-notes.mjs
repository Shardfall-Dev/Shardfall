#!/usr/bin/env node
/* Patch notes for #dev-log: lists the README sections of one released version as a short post and sends it to a Discord webhook.
   node tools/discord/patch-notes.mjs v0.312            prints the post (what the owner reviews)
   DISCORD_DEVLOG_WEBHOOK=<url> node tools/discord/patch-notes.mjs v0.312 --post     sends it
   Only the section titles go out (they are written for players); the full notes stay in the README / wiki. Run by hand, never on a schedule:
   each post is the owner's approval of that post (marketing/DISCORD.md A9). Mentions are switched off. */
import fs from 'node:fs';
const a = process.argv.slice(2), ver = a.find(x => /^v\d+\.\d+(\.\d+)?$/.test(x)), post = a.includes('--post');
if (!ver) { console.error('usage: patch-notes.mjs vX.Y [--post]'); process.exit(2); }
const readme = fs.readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const titles = [...readme.matchAll(/^## (v\d+\.\d+(?:\.\d+)?) — (.+)$/gm)].filter(m => m[1] === ver).map(m => m[2].trim());
if (!titles.length) { console.error(`no README sections headed "## ${ver} — …"`); process.exit(1); }
const link = process.env.NOTES_URL || 'https://github.com/Shardfall-Dev/Shardfall/blob/main/README.md';
let text = `**Anniabreen Online ${ver}** — what changed:\n` + titles.map(t => '• ' + t).join('\n') + `\n\nFull notes: <${link}>`;
if (text.length > 1990) text = text.slice(0, 1900).replace(/\n[^\n]*$/, '') + `\n… and more. Full notes: <${link}>`;
console.log(text);
if (post) {
  const url = process.env.DISCORD_DEVLOG_WEBHOOK; if (!url) { console.error('DISCORD_DEVLOG_WEBHOOK is not set'); process.exit(2); }
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }) });
  if (!r.ok) { console.error('webhook answered', r.status, await r.text()); process.exit(1); }
  console.log('posted.');
}
