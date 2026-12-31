/* Where newcomers stop (server/src/ops/steps.ts): a real server, a real sign-up, a stand-in for the Discord channel. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import http = require('node:http');
import { startServer, Client, signUp, waitForEmail, PASSWORD, uniqueEmail, creation, WsClient, sleep, type TestServer } from './helpers';
import { Steps, dayHour, dayBefore } from '../../server/src/ops/steps';

let srv: TestServer, hook: http.Server, status = 204;
const posts: any[] = [];
before(async () => {
  hook = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d).on('end', () => { posts.push(JSON.parse(b)); res.statusCode = status; res.end(); }); });
  await new Promise<void>(r => hook.listen(0, '127.0.0.1', r));
  srv = await startServer({ PLAYER_ALERT_WEBHOOK: `http://127.0.0.1:${(hook.address() as any).port}/x`, PLAYER_ALERT_MENTION: '123456789012345678', PLAYER_ALERT_SKIP: 'Ownerson', LOGOUT_LINGER_SECONDS: '0', GUEST_PLAY: 'true' });
});
after(async () => { await srv?.close(); hook?.close(); });

const steps = (): Steps => srv.app.gateway.steps!;
const CHROME = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const send = (path: string, body: object, h: Record<string, string> = {}) => fetch(srv.base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-shardfall': '1', origin: srv.origin, 'user-agent': CHROME, ...h }, body: JSON.stringify(body) });
const today = async () => (await steps().report(1)).days[0].steps;

test('a visitor counts once a day for each step; robots, strangers\' pages and made-up steps do not', async () => {
  assert.equal((await send('/api/steps', { step: 'open' })).status, 204);
  await send('/api/steps', { step: 'open' }); await send('/api/steps', { step: 'play' });
  await send('/api/steps', { step: 'open' }, { 'user-agent': CHROME.replace('Chrome/', 'HeadlessChrome/') });
  await send('/api/steps', { step: 'open' }, { 'user-agent': 'Mozilla/5.0 (iPhone) Version/18.0 Safari/604.1' });
  assert.deepEqual(await today(), { open: 2, play: 1 });
  assert.equal((await send('/api/steps', { step: 'open' }, { origin: 'https://elsewhere.example' })).status, 403);
  assert.equal((await send('/api/steps', { step: 'min30' })).status, 400, 'the page cannot claim what the server counts');
  assert.equal((await send('/api/steps', { step: 'open', who: 'me' })).status, 400, 'nothing else is taken');
  assert.deepEqual(await today(), { open: 2, play: 1 });
});

test('sign-up, account, first character, first visit and the minutes, each once', async () => {
  const email = uniqueEmail(), c = (await signUp(srv, email)).c, r = await c.post('/api/realms/anniabreen/characters', creation('Newcomer'));
  await sleep(200); let t = await today();
  assert.deepEqual([t.signup, t.account, t.character, t.world], [1, 1, 1, undefined]);
  await c.post('/api/realms/anniabreen/characters', creation('Seconder'));
  const id = r.json.character.id as string, ws = (await WsClient.open(srv, c)).w!; ws.send('hello', { characterId: id }); await ws.wait(m => m.type === 'welcome');
  const a = srv.app.world.actors.get(id)!; a.gh!.s = 59; await sleep(2600); a.gh!.s = 299; await sleep(2600); ws.close();
  t = await today();
  assert.deepEqual([t.signup, t.account, t.character, t.world, t.min1, t.min5, t.min10], [1, 1, 1, 1, 1, 1, undefined]);
  const acc = (await srv.db.query('select account_id from game.characters where id = $1', [id])).rows[0].account_id;
  await steps().entered(acc); assert.equal((await today()).world, 1, 'only the first visit');
  const all = JSON.stringify((await srv.db.query('select * from game.step_counts')).rows); assert.ok(!all.includes(email) && !all.includes(acc), 'day totals only');
});

test('an ad\'s visitors are counted for the ad too, from the page to five minutes, and then the ad is forgotten', async () => {
  const ads = async () => (await steps().report(1)).days[0].ads, ua = CHROME.replace('131', '140'), before = await today();
  for (const body of [{ step: 'open', ad: 'a' }, { step: 'open', ad: 'a' }, { step: 'open', ad: 'zzz' }, { step: 'open', ad: 'b' }, { step: 'loaded', ad: 'a' }, { step: 'play', ad: 'a' }]) assert.equal((await send('/api/steps', body, { 'user-agent': ua })).status, 204);
  assert.deepEqual(await ads(), { a: { open: 1, play: 1 }, b: { open: 1 } }); assert.equal((await today()).open, before.open! + 1, 'one visitor in the total');
  const enter = async (ad: unknown) => {
    const c = new Client(srv.base), g = await c.post('/api/auth/guest', { accept: true, ad }); assert.equal(g.status, 200, g.text);
    const r = await c.post('/api/realms/anniabreen/characters', creation('Ad' + crypto.randomBytes(4).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(r.status, 201, r.text);
    const id = r.json.character.id as string, ws = (await WsClient.open(srv, c)).w!; ws.send('hello', { characterId: id }); await ws.wait(m => m.type === 'welcome');
    return { c, id, ws, by: async () => (await srv.db.query('select a.came_by from game.accounts a join game.characters c on c.account_id = a.id where c.id = $1', [id])).rows[0].came_by };
  };
  const g = await enter('b'), other = await enter('somewhere'); await sleep(200);
  assert.deepEqual((await ads()).b, { open: 1, guest: 1, world: 1 }); assert.equal((await today()).guest, 2); assert.equal(await other.by(), null, 'an unknown ad is no ad');
  assert.equal(await g.by(), 'b'); assert.equal((await g.c.get('/api/account/export')).json.account.came_by, 'b');
  const a = srv.app.world.actors.get(g.id)!; a.gh!.s = 59; await sleep(2600); assert.equal(await g.by(), 'b'); a.gh!.s = 299; await sleep(2600);
  assert.deepEqual((await ads()).b, { open: 1, guest: 1, world: 1, min1: 1, min5: 1 }); assert.equal(await g.by(), null);
  const old = async (days: number) => { await srv.db.query(`update game.accounts set came_by = 'a', created_at = now() - make_interval(days => $2) where id = (select account_id from game.characters where id = $1)`, [other.id, days]); await steps().purge(); return other.by(); };
  assert.equal(await old(5), 'a'); assert.equal(await old(7), null, 'gone with the days, played or not');
  g.ws.close(); other.ws.close();
});

test('a new player carries where they came from for 30 days; the totals, the alert and the Game Master see it', async () => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1', before = (await steps().report(1)).days[0].from.from.youtube;
  assert.equal(before, undefined); await send('/api/steps', { step: 'open', from: 'www.youtube.com' }, { 'user-agent': ua }); await send('/api/steps', { step: 'open', from: 'discord.com' }, { 'user-agent': ua });
  assert.equal((await send('/api/steps', { step: 'open', from: 'x'.repeat(81) }, { 'user-agent': ua })).status, 400);
  const from = async () => (await steps().report(1)).days[0].from; assert.deepEqual((await from()).from.youtube, { open: 1 }); assert.equal((await from()).from.discord, undefined, 'one visitor, one source');
  const c = new Client(srv.base), g = await c.post('/api/auth/guest', { accept: true, from: 'youtube' }); assert.equal(g.status, 200, g.text);
  const r = await c.post('/api/realms/anniabreen/characters', creation('Tubeling')), id = r.json.character.id as string, ws = (await WsClient.open(srv, c)).w!; ws.send('hello', { characterId: id }); await ws.wait(m => m.type === 'welcome'); await sleep(300);
  assert.deepEqual((await from()).from.youtube, { open: 1, world: 1 }); assert.match(posts.filter(p => /Tubeling/.test(p.content))[0].content, /New guest: \*\*Tubeling\*\* just entered the world, without an email so far\. Came from YouTube\. On a computer\./);
  const p = (await steps().report(1)).people.find(x => x.names[0] === 'Tubeling'); assert.deepEqual([p.guest, p.from, p.country, p.device, p.minutes], [true, 'YouTube', null, 'computer', 0]);
  assert.equal((await c.get('/api/account/export')).json.account.came_from, 'youtube');
  const col = async () => (await srv.db.query('select a.came_from, a.came_device from game.accounts a join game.characters c on c.account_id = a.id where c.id = $1', [id])).rows[0];
  const age = async (d: number) => { await srv.db.query('update game.accounts set created_at = now() - make_interval(days => $2) where id = (select account_id from game.characters where id = $1)', [id, d]); await steps().purge(); return col(); };
  assert.deepEqual(await age(29), { came_from: 'youtube', came_device: 'computer' }); assert.deepEqual(await age(31), { came_from: null, came_device: null }); ws.close();
});

test('a sign-up by e-mail keeps the site until the e-mail is opened', async () => {
  const c = new Client(srv.base), email = uniqueEmail(); assert.equal((await c.post('/api/auth/register', { email, password: PASSWORD, from: 'discord.com' })).status, 200);
  assert.match((await c.follow((await waitForEmail(email)).link)).url, /online=verified/);
  assert.equal((await srv.db.query(`select a.came_from from game.accounts a where a.came_from = 'discord'`)).rowCount, 1);
});

test('the owner is left out', async () => {
  const c = (await signUp(srv)).c; await sleep(200); const before = await today();
  await c.post('/api/realms/anniabreen/characters', creation('Ownerson')); await sleep(200);
  assert.equal((await today()).character, before.character);
});

test('a browser\'s error is kept clean, by kind, and is gone after 30 days', async () => {
  const e = { place: 'page', message: 'TypeError: jo@example.com is not a function', stack: 'at f (https://x.y/a.js?s=1:2:3)', build: '0.340' };
  assert.equal((await send('/api/browser-error', e)).status, 204); await send('/api/browser-error', e);
  const r = await steps().report(1); assert.equal(r.errors.length, 1);
  assert.deepEqual([r.errors[0].n, r.errors[0].message, r.errors[0].stack, r.errors[0].browser], [2, 'TypeError: [email] is not a function', 'at f (https://x.y/a.js:2:3)', 'Chrome 131, Linux']);
  assert.equal((await send('/api/browser-error', { ...e, message: 'x'.repeat(700) })).status, 400);
  await srv.db.query(`insert into game.browser_errors (day, kind, build, browser, place, message, stack) values (current_date - 31, 'old', '', '', '', '', '')`);
  await steps().purge(); assert.equal((await srv.db.query(`select 1 from game.browser_errors where kind = 'old'`)).rowCount, 0);
  let last = 0; for (let i = 0; i < 12; i++) last = (await send('/api/browser-error', e)).status; assert.equal(last, 429);
});

test('how a newcomer\'s stay ends: left, closed, lost and back again, after an error; once each, and who came back another day', async () => {
  const c = (await signUp(srv, uniqueEmail())).c, id = (await c.post('/api/realms/anniabreen/characters', creation('Endling'))).json.character.id as string, day0 = (await steps().report(1)).days[0];
  const enter = async () => { const ws = (await WsClient.open(srv, c)).w!; ws.send('hello', { characterId: id }); await ws.wait(m => m.type === 'welcome'); return ws; }, day = async () => { await sleep(250); return (await steps().report(1)).days[0]; };
  const gone = () => { const g: any = srv.app.gateway, e = g.presence.get(id); if (e) g.removeEntry(e); };   // the grace is over
  let ws = await enter(); const acc = srv.app.world.actors.get(id)!.accountId; ws.ws.close(1000, 'leave'); await sleep(200); gone(); let d = await day(); assert.equal(d.ends.left?.min0, 1); assert.equal(d.stops.start ?? 0, (day0.stops.start ?? 0) + 1);
  ws = await enter(); ws.ws.close(1001); await sleep(200); ws = await enter(); d = await day(); assert.equal(d.resumed.closed, 1, 'a reload is no ending'); assert.equal(d.ends.closed, undefined);
  srv.app.world.actors.get(id)!.gh!.s = 400; ws.ws.terminate(); await sleep(200); gone(); d = await day(); assert.deepEqual(d.ends.lost, { min5: 1 });
  ws = await enter(); steps().error({ place: 'page', message: 'Error: x' }, '', '203.0.113.9'); const e0: any = srv.app.gateway; const conn: any = e0.presence.get(id).conn; steps().error({ place: 'page', message: 'Error: x' }, conn.ua, conn.ip); ws.ws.terminate(); await sleep(200); gone(); d = await day(); assert.deepEqual(d.ends.error, { min5: 1 });
  const was = d.steps.again || 0; await steps().entered(acc); assert.equal((await day()).steps.again || 0, was, 'the same day is no return');
  await srv.db.query(`update game.characters set last_played_at = now() - interval '1 day' where account_id = $1`, [acc]); await srv.db.query(`update game.accounts set created_at = now() - interval '1 day' where id = $1`, [acc]);
  await steps().entered(acc); d = await day(); assert.equal(d.steps.again, was + 1); assert.equal(d.steps.day1, 1);
  const all = JSON.stringify((await srv.db.query('select * from game.step_counts')).rows); assert.ok(!all.includes(acc), 'day totals only');
});

test('only a Game Master reads the counts', async () => {
  assert.notEqual((await (await signUp(srv)).c.get('/api/gm/steps')).status, 200);
});

test('yesterday is told once, in the morning, pings nobody, and is tried again when Discord refuses', async () => {
  const day = dayHour(Date.now()).day, y = dayBefore(day); await srv.db.query(`insert into game.step_counts (day, step, n) values ($1, 'open', 7)`, [y]); await srv.db.query(`insert into game.step_counts (day, step, n) values ($1, 'open:a', 3)`, [y]);
  let now = Date.parse(day + 'T05:00:00Z'); const alerts = srv.app.gateway.alerts, mk = () => new Steps(srv.app.cfg, srv.app.db, alerts, { warn() {} }, () => now), s = mk();
  const mine = () => posts.filter(p => /Newcomers on/.test(p.content)).length, n = mine();
  await s.tell(); assert.equal(mine(), n, 'not before nine');
  now = Date.parse(day + 'T10:00:00Z'); status = 500; await s.tell(); assert.equal(mine(), n + 1);
  status = 204; await s.tell(); assert.equal(mine(), n + 1, 'waits an hour'); now += 3601_000; await s.tell(); assert.equal(mine(), n + 2);
  await s.tell(); await mk().tell(); assert.equal(mine(), n + 2, 'once, also after a restart');
  const p = posts.filter(x => /Newcomers on/.test(x.content)).pop(); assert.match(p.content, /Opened the page: \*\*7\*\*/); assert.match(p.content, /From ad a: opened \*\*3\*\*/); assert.ok(!p.content.includes('<@')); assert.deepEqual(p.allowed_mentions, { parse: [], users: [] });
});

test('counts that cannot be written are kept for the next time', async () => {
  let down = true; const real = srv.app.db, db: any = { query: (...a: any[]) => { if (down) throw new Error('away'); return (real.query as any)(...a); } };
  const s = new Steps(srv.app.cfg, db, null, { warn() {} }); const before = (await today()).back || 0;
  s.visit('back', { ip: '203.0.113.9', headers: { 'user-agent': CHROME } } as any); await s.flush(); down = false; await s.flush();
  assert.equal((await today()).back, before + 1);
});

test('an errand taken, finished and left in hand is written under its name and read back beside the other steps', async () => {
  const who = '00000000-0000-4000-8000-0000000000aa', S = steps(), ours = S.ours; S.ours = async () => false;   // no such account: asked as if it were a player's
  try { await S.errand(who, 'CG1', 'take'); await S.errand(who, 'CG1', 'take'); await S.errand(who, 'BW1', 'done'); await S.ended(who, 'closed', 400, 'errands', ['CG1']); } finally { S.ours = ours; }
  const d = (await S.report(1)).days[0]; assert.deepEqual(d.errands, { CG1: { take: 2, held: 1 }, BW1: { done: 1 } }); assert.ok(!Object.keys(d.steps).some(k => k.startsWith('quest')));
  assert.equal(S.errandName('CG1'), 'The Cemetery Gate');
});
