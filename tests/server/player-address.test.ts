/* The whole server behind Cloudflare (server/src/ops/player-address.ts): the real limits count each player by the address Cloudflare
   states, over HTTP and on the game socket, and a request that did not come through Cloudflare gets nowhere. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import net = require('node:net');
import WebSocket = require('ws');
import { startServer, sleep } from './helpers';

test('players behind one Cloudflare address have a request budget each, shared by their pages and their socket', async () => {
  const secret = 'test-origin-'.padEnd(32, 'x'), srv = await startServer({ TRUST_PROXY: '1', CF_ORIGIN_SECRET: secret, RATE_LIMIT_PER_MINUTE: '30' });
  try {
    const via = (player: string, more: Record<string, string> = {}) => ({ 'x-origin-secret': secret, 'x-forwarded-for': '172.70.1.1', 'cf-connecting-ip': player, ...more });
    const get = async (h: Record<string, string>) => { const r = await fetch(srv.base + '/api/config', { headers: h }); await r.arrayBuffer(); return r.status; };
    const upgrade = async (h: Record<string, string>) => { const w = new WebSocket(srv.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: srv.origin, ...h } }); w.on('error', () => {}); const [, r] = await once(w, 'unexpected-response'); w.terminate(); return r.statusCode; };
    for (let i = 0; i < 30; i++) assert.equal(await get(via('203.0.113.7')), 200);
    assert.equal(await get(via('203.0.113.7')), 429, 'one player over the limit');
    assert.equal(await get(via('203.0.113.7', { 'x-forwarded-for': '6.6.6.6, 172.70.1.1' })), 429, 'and a made-up X-Forwarded-For does not help');
    assert.equal(await upgrade(via('203.0.113.7')), 429, 'the same budget on the game socket');
    assert.equal(await get(via('203.0.113.8')), 200, 'another player is not held back');
    assert.equal(await upgrade(via('203.0.113.8')), 401, 'on the socket neither: only not signed in');
    assert.equal(await get({ 'cf-connecting-ip': '203.0.113.9' }), 403, 'without the secret');
    assert.equal(await get(via('203.0.113.9', { 'x-origin-secret': 'wrong' })), 403, 'with a wrong one');
    assert.equal(await upgrade({ 'cf-connecting-ip': '203.0.113.9' }), 403, 'nor on the socket'); assert.equal(await upgrade(via('203.0.113.9', { 'x-origin-secret': 'wrong' })), 403);
  } finally { await srv.close(); }
});

test('a refused game connection is closed by the server, whichever check refused it', async () => {
  const secret = 'test-origin-'.padEnd(32, 'x'), srv = await startServer({ TRUST_PROXY: '1', CF_ORIGIN_SECRET: secret, RATE_LIMIT_PER_MINUTE: '10' });
  const refused = async (more: string) => {   // a client that never hangs up by itself: the answer, then the server's end of the connection
    const c = net.connect(+new URL(srv.base).port, '127.0.0.1'); let got = ''; c.on('data', d => { got += d; }); c.on('error', () => {});
    c.write(`GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${more}\r\n`);
    const shut = await Promise.race([once(c, 'close').then(() => true), sleep(3000).then(() => false)]); c.destroy(); assert.ok(shut, 'closed by the server'); return +got.split(' ')[1];
  };
  try {
    const via = `x-origin-secret: ${secret}\r\ncf-connecting-ip: 203.0.113.7\r\n`;
    assert.equal(await refused(''), 403, 'not through Cloudflare');
    for (let i = 0; i < 10; i++) assert.equal(await refused(via), 403, 'no allowed origin');
    assert.equal(await refused(via), 429, 'over the limit');
  } finally { await srv.close(); }
});
