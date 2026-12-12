/* TRUST_PROXY (deployment, server/deploy/): a hop count must reach Fastify as a number. Behind Fly.io's proxy the client can
   write its own X-Forwarded-For entries; only the last one, appended by the proxy, is real. `true` would take the first. */
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { loadConfig } from '../../../server/src/config';

const BASE = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };

test('TRUST_PROXY: true, a hop count, an address list, or off', () => {
  assert.equal(loadConfig({ ...BASE }).trustProxy, false);
  assert.equal(loadConfig({ ...BASE, TRUST_PROXY: 'true' }).trustProxy, true);
  assert.equal(loadConfig({ ...BASE, TRUST_PROXY: '1' }).trustProxy, 1);
  assert.equal(loadConfig({ ...BASE, TRUST_PROXY: '2' }).trustProxy, 2);
  assert.equal(loadConfig({ ...BASE, TRUST_PROXY: '10.0.0.0/8' }).trustProxy, '10.0.0.0/8');
  assert.throws(() => loadConfig({ ...BASE, TRUST_PROXY: '0' }), /TRUST_PROXY/);
});

test('one trusted hop takes the address the proxy appended, not one the client wrote', async () => {
  const ip = async (trustProxy: boolean | number) => {
    const app = Fastify({ trustProxy }); app.get('/', async req => req.ip);
    const r = await app.inject({ url: '/', remoteAddress: '172.16.0.9', headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' } });
    await app.close(); return r.body;
  };
  assert.equal(await ip(loadConfig({ ...BASE, TRUST_PROXY: '1' }).trustProxy as number), '203.0.113.7');
  assert.equal(await ip(true), '6.6.6.6', 'why a hop count: `true` believes the client');
});
