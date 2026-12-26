/* Where newcomers stop (server/src/ops/steps.ts): a real server, a real sign-up, a stand-in for the Discord channel. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http = require('node:http');
import { startServer, signUp, uniqueEmail, creation, WsClient, sleep, type TestServer } from './helpers';
import { Steps, dayHour, dayBefore } from '../../server/src/ops/steps';

let srv: TestServer, hook: http.Server, status = 204;
const posts: any[] = [];
before(async () => {
  hook = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d).on('end', () => { posts.push(JSON.parse(b)); res.statusCode = status; res.end(); }); });
  await new Promise<void>(r => hook.listen(0, '127.0.0.1', r));
  srv = await startServer({ PLAYER_ALERT_WEBHOOK: `http://127.0.0.1:${(hook.address() as any).port}/x`, PLAYER_ALERT_MENTION: '123456789012345678', PLAYER_ALERT_SKIP: 'Ownerson', LOGOUT_LINGER_SECONDS: '0' });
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

test('only a Game Master reads the counts', async () => {
  assert.notEqual((await (await signUp(srv)).c.get('/api/gm/steps')).status, 200);
});

test('yesterday is told once, in the morning, pings nobody, and is tried again when Discord refuses', async () => {
  const day = dayHour(Date.now()).day, y = dayBefore(day); await srv.db.query(`insert into game.step_counts (day, step, n) values ($1, 'open', 7)`, [y]);
  let now = Date.parse(day + 'T05:00:00Z'); const alerts = srv.app.gateway.alerts, mk = () => new Steps(srv.app.cfg, srv.app.db, alerts, { warn() {} }, () => now), s = mk();
  const mine = () => posts.filter(p => /Newcomers on/.test(p.content)).length, n = mine();
  await s.tell(); assert.equal(mine(), n, 'not before nine');
  now = Date.parse(day + 'T10:00:00Z'); status = 500; await s.tell(); assert.equal(mine(), n + 1);
  status = 204; await s.tell(); assert.equal(mine(), n + 1, 'waits an hour'); now += 3601_000; await s.tell(); assert.equal(mine(), n + 2);
  await s.tell(); await mk().tell(); assert.equal(mine(), n + 2, 'once, also after a restart');
  const p = posts.filter(x => /Newcomers on/.test(x.content)).pop(); assert.match(p.content, /Opened the page: \*\*7\*\*/); assert.ok(!p.content.includes('<@')); assert.deepEqual(p.allowed_mentions, { parse: [], users: [] });
});

test('counts that cannot be written are kept for the next time', async () => {
  let down = true; const real = srv.app.db, db: any = { query: (...a: any[]) => { if (down) throw new Error('away'); return (real.query as any)(...a); } };
  const s = new Steps(srv.app.cfg, db, null, { warn() {} }); const before = (await today()).back || 0;
  s.visit('back', { ip: '203.0.113.9', headers: { 'user-agent': CHROME } } as any); await s.flush(); down = false; await s.flush();
  assert.equal((await today()).back, before + 1);
});
