/* The player's address behind Cloudflare (server/src/ops/player-address.ts): `cf-connecting-ip` is believed with the valid origin
   secret and never without; every reader of req.ip gets it, over HTTP and on the WebSocket upgrade, and so does the log. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import net = require('node:net');
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import WebSocket = require('ws');
import { fastifyTrustProxy } from '../../../server/src/config/trust-proxy';
import { installOriginLock } from '../../../server/src/ops/origin';
import { cloudflareAddress, installPlayerAddress, requestLog } from '../../../server/src/ops/player-address';

const SECRET = 'test-origin-'.padEnd(32, 'x');   // built, not a literal: a long random-looking literal trips the secret scan
const EDGE = '172.70.1.1', PLAYER = '203.0.113.7', FLY = '172.16.0.9';   // 172.70.0.0/15 is Cloudflare's own, not private

/* as app.ts wires it; /ip answers what a later onRequest hook (the rate limit's place) and the handler see */
async function server(secret: string | null, lock = false) {
  const lines: any[] = [], stream = new Writable({ write(b, _e, cb) { lines.push(JSON.parse(String(b))); cb(); } });
  const app = Fastify({ trustProxy: fastifyTrustProxy(secret ? 2 : 1), logger: { level: 'info', stream, serializers: { req: requestLog(secret) } } });
  const early = new WeakMap<object, string>();
  installPlayerAddress(app, secret); if (lock) installOriginLock(app, secret);
  app.addHook('onRequest', async req => { early.set(req, req.ip); });
  await app.register(websocket);
  app.get('/ip', async req => ({ hook: early.get(req), ip: req.ip }));
  app.register(async a => { a.get('/ws', { websocket: true }, (s: WebSocket, req) => { s.send(JSON.stringify({ hook: early.get(req), ip: req.ip })); }); });
  const ask = async (headers: Record<string, string | string[]>) => {
    lines.length = 0;
    const r = await app.inject({ url: '/ip', remoteAddress: FLY, headers: { 'x-forwarded-for': EDGE, ...headers } as any });
    const j = r.json(); assert.equal(j.hook, j.ip, 'hooks and handlers agree');
    assert.equal(lines.find(l => l.msg === 'incoming request').req.remoteAddress, j.ip, 'and so does the log');
    return j.ip as string;
  };
  return { app, ask, lines };
}

test('with the valid secret the player is who Cloudflare says', async () => {
  const s = await server(SECRET), ok = { 'x-origin-secret': SECRET };
  assert.equal(await s.ask({ ...ok, 'cf-connecting-ip': PLAYER }), PLAYER);
  assert.equal(await s.ask({ ...ok, 'cf-connecting-ip': '2001:db8:1:2::9' }), '2001:db8:1:2::9');
  assert.equal(await s.ask({ ...ok, 'cf-connecting-ip': PLAYER, 'x-forwarded-for': `6.6.6.6, ${EDGE}` }), PLAYER, 'whatever X-Forwarded-For says');
  assert.notEqual(await s.ask({ ...ok, 'cf-connecting-ip': PLAYER }), await s.ask({ ...ok, 'cf-connecting-ip': '203.0.113.8' }), 'two players behind one edge are two');
  await s.app.close();
});

test('the header is never believed without the valid secret', async () => {
  const s = await server(SECRET), forged = { 'cf-connecting-ip': '6.6.6.6' };
  assert.equal(await s.ask(forged), EDGE, 'no secret');
  for (const bad of ['', 'wrong', SECRET.slice(1), SECRET + 'x', SECRET.toUpperCase(), `${SECRET}, ${SECRET}`]) assert.equal(await s.ask({ ...forged, 'x-origin-secret': bad }), EDGE, 'wrong secret: ' + bad.length);
  await s.app.close();
  const off = await server(null);   // no CF_ORIGIN_SECRET on this server: nothing a client sends counts
  for (const x of [undefined, '', 'null', 'undefined', SECRET]) assert.equal(await off.ask(x === undefined ? forged : { ...forged, 'x-origin-secret': x }), EDGE);
  await off.app.close();
});

test('a header that is not exactly one address falls back to the address known before', async () => {
  const s = await server(SECRET);
  assert.equal(await s.ask({ 'x-origin-secret': SECRET }), EDGE, 'no header');
  for (const bad of ['', 'nonsense', '6.6.6.6, 203.0.113.7', '203.0.113.7:443', '[2001:db8::1]', '203.0.113.999', '203.0.113.0/24']) assert.equal(await s.ask({ 'x-origin-secret': SECRET, 'cf-connecting-ip': bad }), EDGE, bad);
  assert.equal(cloudflareAddress(SECRET, { 'x-origin-secret': SECRET, 'cf-connecting-ip': ['6.6.6.6'] as any }), null);
  await s.app.close();
});

test('the WebSocket upgrade gets the same address, and the secret is in no log line', async () => {
  const s = await server(SECRET, true); await s.app.listen({ host: '127.0.0.1', port: 0 });
  const at = 'ws://127.0.0.1:' + (s.app.server.address() as net.AddressInfo).port + '/ws';
  const open = async (headers: Record<string, string>) => { const w = new WebSocket(at, { headers }); const [m] = await once(w, 'message'); w.close(); await once(w, 'close'); return JSON.parse(String(m)); };
  assert.deepEqual(await open({ 'x-origin-secret': SECRET, 'cf-connecting-ip': PLAYER, 'x-forwarded-for': EDGE }), { hook: PLAYER, ip: PLAYER });
  assert.equal(s.lines.find(l => l.msg === 'incoming request' && l.req.url === '/ws').req.remoteAddress, PLAYER);
  assert.ok(!JSON.stringify(s.lines).includes(SECRET));
  await s.app.close();
});
