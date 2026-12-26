/* The Discord ping when somebody starts playing (server/src/ops/player-alerts.ts): a real server with a stand-in webhook on
   this computer, and the deploy's channel script against a stand-in Discord. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http = require('node:http');
import path = require('node:path');
import { pathToFileURL } from 'node:url';
import { startServer, signUp, creation, WsClient, sleep, type TestServer } from './helpers';
import { findRepoRoot } from '../../server/src/config';

let srv: TestServer, hook: http.Server, status = 204;
const posts: any[] = [];
before(async () => {
  hook = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d).on('end', () => { const m = JSON.parse(b); if (!m.content.includes('Who is playing, live')) posts.push(m);   /* the live page's address: tests/server/live-page.test.ts */ res.statusCode = status; res.end(); }); });
  await new Promise<void>(r => hook.listen(0, '127.0.0.1', r));
  srv = await startServer({ PLAYER_ALERT_WEBHOOK: `http://127.0.0.1:${(hook.address() as any).port}/x`, PLAYER_ALERT_MENTION: '123456789012345678',
    PLAYER_ALERT_SKIP: 'Ownerson', LOGOUT_LINGER_SECONDS: '0' });
});
after(async () => { await srv?.close(); hook?.close(); });

/* join with a character, then leave the world again */
async function visit(p: Awaited<ReturnType<typeof player>>) {
  const ws = (await WsClient.open(srv, p.client)).w!; ws.send('hello', { characterId: p.id }); await ws.wait(m => m.type === 'welcome');
  await sleep(400); ws.close();
  for (let i = 0; srv.app.world.actors.has(p.id) && i < 600; i++) await sleep(100);   // the reconnect grace
  await sleep(400);
}
async function player(name: string) {
  const client = (await signUp(srv)).c;
  const r = await client.post('/api/realms/anniabreen/characters', creation(name));
  return { client, id: r.json.character.id as string, name };
}
const backdate = (id: string) => srv.app.db.query(`update game.characters set updated_at = now() - interval '2 hours', last_played_at = now() - interval '2 hours' where id = $1`, [id]);

test('a new player pings once, a quick return does not, a later one says they are playing', async () => {
  const p = await player('Newcomer');
  await visit(p);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].content, '<@123456789012345678> New player: **Newcomer** just entered the world. Came directly, or by a link that does not say. On a computer.');
  assert.deepEqual(posts[0].allowed_mentions, { parse: [], users: ['123456789012345678'] });
  await visit(p);
  assert.equal(posts.length, 1, 'a quick return is the same visit');
  /* hours later, after a restart (nothing remembered in the process) */
  (srv.app.gateway.alerts as any).last.clear(); await backdate(p.id);
  await visit(p);
  assert.equal(posts.length, 2);
  assert.equal(posts[1].content, '<@123456789012345678> **Newcomer** is playing.');
});

test('the owner is left out, and a refusing Discord changes nothing for the player', async () => {
  const n = posts.length;
  await visit(await player('Ownerson'));
  assert.equal(posts.length, n);
  status = 500;
  const p = await player('Unlucky');
  await visit(p);   // the welcome arrives all the same
  assert.equal(posts.length, n + 1);
  const r = await srv.app.db.query('select last_played_at from game.characters where id = $1', [p.id]);
  assert.ok(r.rows[0].last_played_at, 'still marked as played');
});

test('the deploy makes a private channel and one webhook, and reuses them', async () => {
  const { ensure } = await import(pathToFileURL(path.join(findRepoRoot(), 'tools/discord/alerts.mjs')).href);
  const channels: any[] = [{ id: 'c0', type: 4, name: 'STAFF' }], hooks: any[] = [], made: string[] = [];
  const fake = async (url: string, o: any) => {
    const p = url.replace('https://discord.com/api/v10', ''), body = o.body ? JSON.parse(o.body) : null; let out: any;
    if (p === '/guilds/g') out = { owner_id: 'boss' };
    else if (p === '/users/@me') out = { id: 'bot' };
    else if (p === '/guilds/g/channels') { if (body) { made.push('channel'); channels.push(out = { id: 'c1', ...body }); } else out = channels; }
    else { if (body) { made.push('hook'); hooks.push(out = { id: '7', token: 'tok', name: body.name }); } else out = hooks; }
    return { ok: true, json: async () => out };
  };
  const a = await ensure('t', 'g', fake), b = await ensure('t', 'g', fake);
  assert.deepEqual(a, b); assert.equal(a.owner, 'boss'); assert.equal(a.webhook, 'https://discord.com/api/webhooks/7/tok');
  assert.deepEqual(made, ['channel', 'hook']);
  assert.equal(channels[1].parent_id, 'c0');
  channels[1].permission_overwrites = [];
  await assert.rejects(ensure('t', 'g', fake), /not private/);
});
