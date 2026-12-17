/* Origin lock behind Cloudflare (server/src/ops/origin.ts): with CF_ORIGIN_SECRET set only requests carrying it are served
   (health and readiness stay open for Fly's checks), and a TRUST_PROXY hop count grows by Cloudflare's hop. */
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { loadConfig } from '../../../server/src/config';
import { fastifyTrustProxy } from '../../../server/src/config/trust-proxy';
import { installOriginLock, originMatches } from '../../../server/src/ops/origin';

const BASE = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };
const SECRET = 'test-origin-'.padEnd(32, 'x');   // built, not a literal: a long random-looking literal trips the secret scan

test('CF_ORIGIN_SECRET: off by default, length checked, adds Cloudflare to a hop count', () => {
  assert.equal(loadConfig({ ...BASE }).originSecret, null);
  assert.equal(loadConfig({ ...BASE, TRUST_PROXY: '1' }).trustProxy, 1);
  const c = loadConfig({ ...BASE, TRUST_PROXY: '1', CF_ORIGIN_SECRET: SECRET });
  assert.equal(c.originSecret, SECRET); assert.equal(c.trustProxy, 2);
  assert.throws(() => loadConfig({ ...BASE, CF_ORIGIN_SECRET: 'short' }), /at least 24/);
  assert.throws(() => loadConfig({ ...BASE, TRUST_PROXY: 'true', CF_ORIGIN_SECRET: SECRET }), /hop count/);
});

test('origin lock: refuses requests without the secret, keeps health and readiness open', async () => {
  const app = Fastify(); installOriginLock(app, SECRET);
  app.get('/api/health', async () => 'ok'); app.get('/api/ready', async () => 'ok'); app.get('/api/x', async () => 'x'); app.get('/ws', async () => 'ws');
  const get = (url: string, h: Record<string, string> = {}) => app.inject({ url, headers: h }).then(r => r.statusCode);
  assert.equal(await get('/api/x'), 403);
  assert.equal(await get('/ws'), 403);
  assert.equal(await get('/api/x', { 'x-origin-secret': SECRET.slice(1) }), 403);
  assert.equal(await get('/api/x', { 'x-origin-secret': SECRET }), 200);
  assert.equal(await get('/api/health'), 200);
  assert.equal(await get('/api/ready?x=1'), 200);
  assert.equal(await get('/api/health/../x'), 403);
  await app.close();
  assert.equal(originMatches(SECRET, undefined), false);
});

test('behind Cloudflare and Fly, the player address is the one Cloudflare appended', async () => {
  const c = loadConfig({ ...BASE, TRUST_PROXY: '1', CF_ORIGIN_SECRET: SECRET });
  const app = Fastify({ trustProxy: fastifyTrustProxy(c.trustProxy) }); app.get('/', async req => req.ip);
  // the player wrote 6.6.6.6; Cloudflare appended the player 203.0.113.7; Fly appended Cloudflare's edge 172.70.1.1
  const r = await app.inject({ url: '/', remoteAddress: '172.16.0.9', headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.7, 172.70.1.1' } });
  assert.equal(r.body, '203.0.113.7');
  await app.close();
});
