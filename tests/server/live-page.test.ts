/* The owner's live page (server/src/ops/live-page.ts, docs/server/LIVE_PAGE.md): a real server, real sign-ups, a stand-in Discord. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import http = require('node:http');
import { startServer, Client, signUp, uniqueEmail, creation, WsClient, sleep, type TestServer } from './helpers';
import { LivePage, madePassword, type InWorld } from '../../server/src/ops/live-page';

let srv: TestServer, hook: http.Server, status = 204;
const posts: string[] = [], KEY = crypto.randomBytes(32), PW = madePassword(KEY);
let env: Record<string, string>;
before(async () => {
  hook = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d).on('end', () => { posts.push(JSON.parse(b).content); res.statusCode = status; res.end(); }); });
  await new Promise<void>(r => hook.listen(0, '127.0.0.1', r));
  env = { PLAYER_ALERT_WEBHOOK: `http://127.0.0.1:${(hook.address() as any).port}/x`, PLAYER_ALERT_SKIP: 'Ownerson', GUEST_PLAY: 'true', SESSION_ENCRYPTION_KEY: KEY.toString('base64') };
  srv = await startServer(env);
});
after(async () => { await srv?.close(); hook?.close(); });

const live = (c: Client) => c.get('/api/players/live');
const enter = async (c: Client, name: string) => {
  const r = await c.post('/api/realms/anniabreen/characters', creation(name)); assert.equal(r.status, 201, r.text);
  const id = r.json.character.id as string, ws = (await WsClient.open(srv, c)).w!; ws.send('hello', { characterId: id }); await ws.wait(m => m.type === 'welcome'); return { id, ws };
};
const inside = async () => { const c = new Client(srv.base); assert.equal((await c.post('/api/players/login', { password: PW })).status, 204); await sleep(4100); return c; };

test('nothing is given without the password; the page holds no data and search engines are told to stay away', async () => {
  const c = new Client(srv.base), p = await c.get('/players');
  assert.equal(p.status, 200); assert.match(p.headers.get('x-robots-tag')!, /noindex/); assert.match(p.text, /name="robots" content="noindex/); assert.ok(!p.text.includes(PW)); assert.match(p.headers.get('content-security-policy')!, /default-src 'none'/);
  assert.equal((await live(c)).status, 401);
  const wrong = await c.post('/api/players/login', { password: 'letmein123' }); assert.equal(wrong.status, 401); assert.equal(wrong.headers.get('set-cookie'), null); assert.equal((await live(c)).status, 401);
  assert.equal((await c.post('/api/players/login', { password: PW }, { origin: 'https://elsewhere.example' })).status, 403);
  const until = String(Date.now() + 1e9); c.cookies.set('sf_players', `${until}.${'A'.repeat(43)}`); assert.equal((await live(c)).status, 401, 'a made-up cookie');
  const player = (await signUp(srv)).c; assert.equal((await live(player)).status, 401, 'a signed-in player is nobody here');
});

test('who is in the world, guest or not, where, from where; own characters are marked; no email, address or account id', async () => {
  const email = uniqueEmail(), a = (await signUp(srv, email)).c, g = new Client(srv.base), o = (await signUp(srv)).c;
  assert.equal((await g.post('/api/auth/guest', { accept: true, from: 'youtube' }, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1' } })).status, 200);
  const A = await enter(a, 'Signedone'), G = await enter(g, 'Guestling'), O = await enter(o, 'Ownerson');
  const act = srv.app.world.actors.get(G.id)!; act.gh!.s = 754; Object.assign(act.s, { x: 1406, y: 398 }); act.ch.quests = { BD1: { s: 'done', p: [2] }, COURT: { s: 'done', p: [1] }, NOPE: { s: 'done', p: [] } };
  const c = await inside(), r = await live(c); assert.equal(r.status, 200, r.text);
  const by = (n: string) => r.json.online.find((x: any) => x.name === n), x = by('Guestling');
  assert.equal(r.json.online.length, 3); assert.equal(x.guest, true); assert.equal(x.ours, false); assert.equal(x.from, 'YouTube'); assert.equal(x.minutes, 12); assert.equal(x.place, 'Mynoc, by Ansel, armourer'); assert.deepEqual(x.quests, { done: 1, now: [] }); assert.equal(x.connected, true);
  assert.equal(by('Signedone').guest, false); assert.equal(by('Ownerson').ours, true, 'the owner is marked');
  assert.ok(r.json.people.some((p: any) => p.names[0] === 'Guestling')); assert.ok(!r.json.people.some((p: any) => p.names[0] === 'Ownerson'), 'and is no new player');
  const acc = (await srv.db.query('select account_id from game.characters where id = any($1)', [[A.id, G.id, O.id]])).rows.map(q => q.account_id);
  for (const secret of [email, '@', '127.0.0.1', PW, A.id, G.id, ...acc]) assert.ok(!r.text.includes(secret), 'not in the answer: ' + secret);
  /* idle: only what the player does counts, not the page's own pings */
  const conn = [...(srv.app.gateway as any).conns].find((k: any) => k.characterId === G.id); conn.actedAt -= 600_000; G.ws.send('ping', { t: 1 }); await sleep(4200);
  const idle = (await live(c)).json.online.find((q: any) => q.name === 'Guestling'); assert.ok(Date.now() - Date.parse(idle.acted) > 590_000);
  G.ws.send('say', { t: 'hello' }); await sleep(4200); assert.ok(Date.now() - Date.parse((await live(c)).json.online.find((q: any) => q.name === 'Guestling').acted) < 10_000);
  for (const w of [A, G, O]) w.ws.close();
});

test('the password reaches the private channel once, again when Discord refused it, and the morning post repeats it', async () => {
  const said = () => posts.filter(p => p.includes('Who is playing, live')); assert.equal(said().length, 1); assert.ok(said()[0].includes(`${srv.origin}/players`) && said()[0].includes(PW));
  const page = new LivePage(srv.app.cfg, srv.app.db, srv.app.gateway.steps!, { inWorld: () => [] as InWorld[] }, { watch: null, pockets: [], posts: [], shrines: [], storeys: [] }, null), alerts = srv.app.gateway.alerts!;
  await page.tell(alerts); assert.equal(said().length, 1, 'a restart says nothing');
  await srv.db.query(`delete from game.step_counts where day = '2000-01-01'`); status = 500; await page.tell(alerts); status = 204; await page.tell(alerts); assert.equal(said().length, 3, 'refused once, then sent');
  assert.ok(srv.app.gateway.steps!.footer.includes(PW)); assert.deepEqual((await srv.app.gateway.steps!.report(14)).days.filter(d => Object.keys(d.steps).some(s => s.startsWith('told'))), []);
});

test('a password of the owner\'s own works however a phone types it, is never sent out, and ends older sign-ins; wrong ones are limited', () => {
  let now = Date.now(); const cfg = (p: string | null) => ({ sessionKey: KEY, cookiePrefix: '', cookieSecure: true, publicUrl: new URL('https://realm.example'), playersPassword: p });
  const make = (p: string | null) => new LivePage(cfg(p), null as any, null as any, { inWorld: () => [] }, { watch: null, pockets: [], posts: [], shrines: [], storeys: [] }, null, () => now);
  const old = make(null), mine = make('Blue Horse 77'), cookie = (page: LivePage, pw: string) => { const s = page.login(pw)!; assert.match(s, /HttpOnly; SameSite=Strict; Secure$/); return { cookies: { sf_players: /=([^;]+)/.exec(s)![1] } }; };
  const c = cookie(old, PW.toUpperCase() + ' '); assert.ok(old.signedIn(c)); assert.ok(!mine.signedIn(c), 'a new password ends it');
  const d = cookie(mine, 'blue horse 77'); assert.ok(mine.signedIn(d)); assert.ok(!mine.line().includes('Horse')); now += 31 * 86400_000; assert.ok(!mine.signedIn(d), 'after 30 days');
  for (let i = 0; i < 60; i++) assert.equal(mine.login('guess' + i), null); assert.equal(mine.login('Blue Horse 77'), 'wait'); now += 3600_001; assert.ok(mine.login('Blue Horse 77') !== 'wait');
});

test('one address gets few tries', async () => {
  const c = new Client(srv.base); let last = 0; for (let i = 0; i < 10 && last !== 429; i++) last = (await c.post('/api/players/login', { password: 'wrong-' + i })).status; assert.equal(last, 429);
});
