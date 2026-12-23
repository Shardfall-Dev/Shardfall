/* Connection admission (MP-01-03, R-09): sockets per account, per client address (behind a trusted proxy), on the whole process,
   and the hello deadline. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import WebSocket = require('ws');
import { startServer, signUp, creation, sleep, currentRelease, type TestServer, type Client } from './helpers';
import { loadConfig } from '../../server/src/config';
import P = require('../../shared/protocol');

const open: TestServer[] = [];
after(async () => { for (const s of open) await s.close(); });
const R = '/api/realms/anniabreen/characters';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);

interface Sock { ws: WebSocket; msgs: any[]; closed: Promise<{ code: number; reason: string }>; status: Promise<number | null> }
/* a socket from a chosen client address (X-Forwarded-For; the servers here trust the proxy) */
function sock(srv: TestServer, c: Client, ip: string): Sock {
  const ws = new WebSocket(srv.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: srv.origin, cookie: c.cookieHeader(), 'x-forwarded-for': ip } });
  const msgs: any[] = []; ws.on('message', (d: any) => msgs.push(JSON.parse(String(d)))); ws.on('error', () => {});
  const status = new Promise<number | null>(res => { ws.on('open', () => res(null)); ws.on('unexpected-response', (_q: any, r: any) => res(r.statusCode)); });
  const closed = new Promise<{ code: number; reason: string }>(res => ws.on('close', (code: number, reason: Buffer) => res({ code, reason: String(reason) })));
  return { ws, msgs, closed, status };
}
const isOpen = (s: Sock) => s.ws.readyState === WebSocket.OPEN;
const accountOf = async (srv: TestServer, ch: string) => (await srv.db.query('select account_id from game.characters where id = $1', [ch])).rows[0].account_id as string;
async function player(srv: TestServer, tag: string) { const u = await signUp(srv); const ch = (await u.c.post(R, creation(uniq(tag)))).json.character; return Object.assign(u, { ch }); }

test('per account, per address and the hello deadline', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_PER_ACCOUNT: '3', WS_MAX_PER_IP: '4', WS_HELLO_SECONDS: '2' }); open.push(srv);
  const g = () => srv.app.gateway.stats() as any;

  // the fourth socket of one account is refused (4009), and the page is told why; closing one frees the place
  const a = await player(srv, 'Acct');
  const three = [sock(srv, a.c, '198.51.100.1'), sock(srv, a.c, '198.51.100.2'), sock(srv, a.c, '198.51.100.3')];
  for (const s of three) assert.equal(await s.status, null, 'upgrade accepted');
  const fourth = sock(srv, a.c, '198.51.100.4'); assert.equal(await fourth.status, null);
  const shut = await fourth.closed; assert.equal(shut.code, P.CLOSE.TOO_MANY); assert.match(shut.reason, /account/);
  assert.ok(three.every(isOpen), 'the first three stay'); assert.equal(g().refusedAccount, 1);
  three[0].ws.close(); await three[0].closed; await sleep(50);
  const again = sock(srv, a.c, '198.51.100.5'); assert.equal(await again.status, null); await sleep(200); assert.ok(isOpen(again), 'a freed place is taken');

  // an idle socket that never says hello is closed (1008); one that said hello stays
  const idle = await again.closed; assert.equal(idle.code, P.CLOSE.POLICY); assert.equal(idle.reason, 'hello timeout');
  for (const s of three.slice(1)) assert.equal((await s.closed).code, P.CLOSE.POLICY);
  const b = await player(srv, 'Hail'); const hb = sock(srv, b.c, '198.51.100.9'); assert.equal(await hb.status, null);
  hb.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: b.ch.id, release: currentRelease() } }));
  await sleep(2600); assert.ok(hb.msgs.some(m => m.type === 'welcome'), 'joined'); assert.ok(isOpen(hb), 'a socket with a character is not timed out');
  assert.ok(g().helloTimeouts >= 3); hb.ws.close();

  // one address: four sockets from four accounts, the fifth is refused (4009), and the page is told why; another address is fine
  const users = await Promise.all([0, 1, 2, 3, 4].map(i => player(srv, 'Ip' + 'abcde'[i])));
  const same = users.slice(0, 4).map(u => sock(srv, u.c, '203.0.113.7'));
  for (const s of same) assert.equal(await s.status, null);
  const fifth = await sock(srv, users[4].c, '203.0.113.7').closed; assert.equal(fifth.code, P.CLOSE.TOO_MANY); assert.match(fifth.reason, /this address/); assert.ok(same.every(isOpen));
  assert.equal((srv.app.gateway as any).ipRefusalLogged.size, 1, 'and it is logged');
  const other = sock(srv, users[4].c, '203.0.113.8'); assert.equal(await other.status, null);
  assert.ok(g().refusedIp >= 1);
  for (const s of [...same, other]) s.ws.close();
});

test('server full: past the process cap a socket is closed 1013 "server full" and the page retries', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_CONNECTIONS: '2' }); open.push(srv);
  const ps = await Promise.all(['Fa', 'Fb', 'Fc'].map(t => player(srv, t)));
  const s1 = sock(srv, ps[0].c, '192.0.2.1'), s2 = sock(srv, ps[1].c, '192.0.2.2');
  assert.equal(await s1.status, null); assert.equal(await s2.status, null);
  const s3 = sock(srv, ps[2].c, '192.0.2.3'); assert.equal(await s3.status, null);
  const shut = await s3.closed; assert.equal(shut.code, P.CLOSE.TRY_LATER); assert.equal(shut.reason, 'server full');
  assert.equal((srv.app.gateway.stats() as any).refusedFull, 1);
  s1.ws.close(); await s1.closed; await sleep(50);
  const s4 = sock(srv, ps[2].c, '192.0.2.3'); assert.equal(await s4.status, null); await sleep(200); assert.ok(isOpen(s4), 'a place freed is taken');
  s2.ws.close(); s4.ws.close();
});

test('places kept: a full realm still takes back a player who dropped, and a Game Master; the total holds', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_CONNECTIONS: '5', WS_RESERVED_PLACES: '2', WS_RESERVED_GM: '1', WS_HELLO_SECONDS: '60', LOGOUT_LINGER_SECONDS: '300' }); open.push(srv);
  const [a, b, n, x, y, m] = await Promise.all(['Ka', 'Kb', 'Kn', 'Kx', 'Ky', 'Km'].map(t => player(srv, t)));
  const hello = async (s: Sock, id: string) => { s.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: id, release: currentRelease() } })); for (let i = 0; i < 100 && !s.msgs.some(q => q.type === 'welcome'); i++) await sleep(50); assert.ok(s.msgs.some(q => q.type === 'welcome'), 'joined'); srv.app.world.actors.get(id)!.gh = { s: 0, end: 'veteran' } as any; };
  const kept = async (s: Sock) => { assert.equal(await s.status, null); await sleep(150); return isOpen(s); };
  const full = async (s: Sock) => { assert.equal(await s.status, null); const e = await s.closed; return e.code === P.CLOSE.TRY_LATER && e.reason === 'server full'; };
  const conns = () => [...(srv.app.gateway as any).conns] as any[], openNow = () => conns().filter(o => o.socket.readyState === 1).length;
  const young = () => { for (const o of conns()) if (!o.characterId) o.openedAt = Date.now(); };   // every arrival still has time to say hello
  /* two players in the world and a third arrival: the three ordinary places */
  const sa = sock(srv, a.c, '192.0.2.10'), sb = sock(srv, b.c, '192.0.2.11'); assert.ok(await kept(sa)); assert.ok(await kept(sb)); await hello(sa, a.ch.id); await hello(sb, b.ch.id);
  const sn = sock(srv, n.c, '192.0.2.12'); assert.ok(await kept(sn)); assert.ok(await full(sock(srv, x.c, '192.0.2.13')), 'a new arrival waits');
  /* A drops; a new arrival gets the freed place first; A still comes back, on one connection at a time */
  sa.ws.terminate(); await sa.closed; await sleep(100); assert.ok(srv.app.world.actors.has(a.ch.id), 'the character stays'); const sx = sock(srv, x.c, '192.0.2.13'); assert.ok(await kept(sx));
  assert.ok(await full(sock(srv, y.c, '192.0.2.14'))); young();
  const try1 = sock(srv, a.c, '192.0.2.10'); assert.ok(await kept(try1), 'the kept place'); young();
  const back = sock(srv, a.c, '192.0.2.10'); assert.ok(await kept(back)); assert.equal((await try1.closed).code, P.CLOSE.TRY_LATER, 'the new try takes the place of the one before'); await hello(back, a.ch.id);
  assert.ok(isOpen(sn) && isOpen(sx) && isOpen(sb));
  /* playing on one connection, another is an ordinary arrival; once that one is quiet, the new one takes its place and adds none */
  assert.ok(await full(sock(srv, a.c, '192.0.2.10')));
  conns().find(o => o.characterId === a.ch.id).lastRefill -= 60_000; young(); const again = sock(srv, a.c, '192.0.2.10'); assert.ok(await kept(again)); assert.equal((await back.closed).code, P.CLOSE.TAKEN_OVER);
  assert.equal(openNow(), 4); assert.ok(srv.app.world.actors.has(a.ch.id)); await hello(again, a.ch.id);
  /* an arrival that had time to enter and has not makes room for a player coming back, the oldest first; one in the world never does */
  sb.ws.terminate(); await sb.closed; await sleep(100); const sy = sock(srv, y.c, '192.0.2.14'); assert.ok(await full(sy)); conns().find(o => o.socket.readyState === 1 && !o.characterId).openedAt -= 60_000;
  const b2 = sock(srv, b.c, '192.0.2.11'); assert.ok(await kept(b2)); assert.equal((await sn.closed).code, P.CLOSE.TRY_LATER); assert.ok(isOpen(sx) && isOpen(again)); assert.equal(openNow(), 3); await hello(b2, b.ch.id);
  /* the last place is a Game Master's */
  const d = await player(srv, 'Kd'); again.ws.terminate(); await again.closed; await sleep(100); const sd = sock(srv, d.c, '192.0.2.16'); assert.ok(await kept(sd)); await hello(sd, d.ch.id); young();
  assert.ok(await kept(sock(srv, a.c, '192.0.2.10'))); assert.equal(openNow(), 4);
  const gc = (srv.app.gateway as any).cfg.gm; gc.hash = {}; gc.accounts = new Set([await accountOf(srv, m.ch.id)]);
  const gm = sock(srv, m.c, '192.0.2.15'); assert.ok(await kept(gm), 'a Game Master gets in');
  assert.ok(await full(sock(srv, m.c, '192.0.2.15')), 'the total holds for everyone'); assert.equal(openNow(), 5);
});

/* a connection whose network went away looks open to the server for a while: the player coming back on a new one is not a second player */
test('places kept: coming back while the old connection still looks open', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_CONNECTIONS: '3', WS_RESERVED_PLACES: '1', WS_RESERVED_GM: '0', WS_HELLO_SECONDS: '60' }); open.push(srv);
  const [a, n] = await Promise.all(['La', 'Ln'].map(t => player(srv, t))); const s1 = sock(srv, a.c, '192.0.2.20'); assert.equal(await s1.status, null);
  const hello = async (s: Sock) => { s.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: a.ch.id, release: currentRelease() } })); for (let i = 0; i < 100 && !s.msgs.some(q => q.type === 'welcome'); i++) await sleep(50); assert.ok(s.msgs.some(q => q.type === 'welcome')); };
  await hello(s1); const sn = sock(srv, n.c, '192.0.2.21'); assert.equal(await sn.status, null);
  const c1 = [...(srv.app.gateway as any).conns].find((o: any) => o.characterId === a.ch.id) as any; c1.lastRefill -= 60_000;   // silent for a minute
  const s2 = sock(srv, a.c, '192.0.2.20'); assert.equal(await s2.status, null); await hello(s2); assert.equal((await s1.closed).code, P.CLOSE.TAKEN_OVER); assert.ok(isOpen(s2) && isOpen(sn));
});

/* with two connections an account (production), a player on a bad network can have both of them dead on the server's side: coming back
   takes their place, whether the realm is full or not; a page refused for its account would stop trying */
test('an account at its own cap: a player coming back replaces its dead connections, never one it is playing on', async () => {
  const srv = await startServer({ TRUST_PROXY: 'true', WS_MAX_PER_ACCOUNT: '2', WS_HELLO_SECONDS: '60' }); open.push(srv);
  const a = await player(srv, 'Mb'), hello = async (s: Sock) => { s.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: a.ch.id, release: currentRelease() } })); for (let i = 0; i < 100 && !s.msgs.some(q => q.type === 'welcome'); i++) await sleep(50); assert.ok(s.msgs.some(q => q.type === 'welcome')); };
  const s1 = sock(srv, a.c, '192.0.2.30'); assert.equal(await s1.status, null); await hello(s1); const s2 = sock(srv, a.c, '192.0.2.31'); assert.equal(await s2.status, null);
  const s3 = sock(srv, a.c, '192.0.2.32'); assert.equal((await s3.closed).code, P.CLOSE.TOO_MANY, 'playing on the first: a third is refused'); assert.ok(isOpen(s1) && isOpen(s2));
  ([...(srv.app.gateway as any).conns].find((o: any) => o.characterId === a.ch.id) as any).lastRefill -= 60_000;   // the first has gone quiet, the second never said hello
  const s4 = sock(srv, a.c, '192.0.2.33'); assert.equal(await s4.status, null); await hello(s4); await Promise.all([s1.closed, s2.closed]); assert.ok(isOpen(s4));
  /* the same for its address: the last place there is its own dead connection */
  const near = await startServer({ TRUST_PROXY: 'true', WS_MAX_PER_IP: '2', WS_HELLO_SECONDS: '60' }); open.push(near);
  const b = await player(near, 'Mc'), n = await player(near, 'Md'), say = async (s: Sock) => { s.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: b.ch.id, release: currentRelease() } })); for (let i = 0; i < 100 && !s.msgs.some(q => q.type === 'welcome'); i++) await sleep(50); assert.ok(s.msgs.some(q => q.type === 'welcome')); };
  const t1 = sock(near, b.c, '192.0.2.40'); assert.equal(await t1.status, null); await say(t1); const tn = sock(near, n.c, '192.0.2.40'); assert.equal(await tn.status, null);
  assert.equal((await sock(near, b.c, '192.0.2.40').closed).code, P.CLOSE.TOO_MANY);
  ([...(near.app.gateway as any).conns].find((o: any) => o.characterId === b.ch.id) as any).lastRefill -= 60_000;
  const t2 = sock(near, b.c, '192.0.2.40'); assert.equal(await t2.status, null); await say(t2); await t1.closed; assert.ok(isOpen(t2) && isOpen(tn));
});

test('the caps are configuration, checked at start', async () => {
  const base = { PUBLIC_URL: 'http://localhost:1', DATABASE_URL: 'postgres://x/y', SUPABASE_AUTH_URL: 'http://a', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
  assert.deepEqual(loadConfig(base as any).admission, { perAccount: 3, perIp: 30, total: 2000, reserved: 12, reservedGm: 2, helloMs: 10_000 });
  assert.deepEqual(loadConfig({ ...base, WS_MAX_PER_ACCOUNT: '5', WS_MAX_PER_IP: '50', WS_MAX_CONNECTIONS: '100', WS_HELLO_SECONDS: '20' } as any).admission, { perAccount: 5, perIp: 50, total: 100, reserved: 10, reservedGm: 2, helloMs: 20_000 });
  assert.throws(() => loadConfig({ ...base, WS_MAX_PER_ACCOUNT: '0' } as any), /WS_MAX_PER_ACCOUNT/);
  const kept = (o: any) => { const a = loadConfig({ ...base, ...o } as any).admission; return [a.total, a.reserved, a.reservedGm]; };
  assert.deepEqual(kept({ WS_MAX_CONNECTIONS: '120', WS_RESERVED_PLACES: '20', WS_RESERVED_GM: '4' }), [120, 20, 4]);
  assert.deepEqual(kept({ WS_RESERVED_PLACES: '0' }), [2000, 0, 0]); assert.deepEqual(kept({ WS_MAX_CONNECTIONS: '2' }), [2, 0, 0]);
  assert.throws(() => kept({ WS_MAX_CONNECTIONS: '10', WS_RESERVED_PLACES: '10' }), /WS_RESERVED_PLACES/); assert.throws(() => kept({ WS_RESERVED_PLACES: '3', WS_RESERVED_GM: '4' }), /WS_RESERVED_GM/);
});
