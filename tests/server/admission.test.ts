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

  // one address: four sockets from four accounts, the fifth upgrade is refused before the session is read (429); another address is fine
  const users = await Promise.all([0, 1, 2, 3, 4].map(i => player(srv, 'Ip' + 'abcde'[i])));
  const same = users.slice(0, 4).map(u => sock(srv, u.c, '203.0.113.7'));
  for (const s of same) assert.equal(await s.status, null);
  assert.equal(await sock(srv, users[4].c, '203.0.113.7').status, 429);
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

test('the caps are configuration, checked at start', async () => {
  const base = { PUBLIC_URL: 'http://localhost:1', DATABASE_URL: 'postgres://x/y', SUPABASE_AUTH_URL: 'http://a', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
  assert.deepEqual(loadConfig(base as any).admission, { perAccount: 3, perIp: 30, total: 2000, helloMs: 10_000 });
  assert.deepEqual(loadConfig({ ...base, WS_MAX_PER_ACCOUNT: '5', WS_MAX_PER_IP: '50', WS_MAX_CONNECTIONS: '100', WS_HELLO_SECONDS: '20' } as any).admission, { perAccount: 5, perIp: 50, total: 100, helloMs: 20_000 });
  assert.throws(() => loadConfig({ ...base, WS_MAX_PER_ACCOUNT: '0' } as any), /WS_MAX_PER_ACCOUNT/);
});
