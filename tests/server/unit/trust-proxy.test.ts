/* TRUST_PROXY (deployment, server/deploy/): a hop count must reach Fastify as a number. Behind Fly.io's proxy the client can
   write its own X-Forwarded-For entries; only the last one, appended by the proxy, is real. `true` would take the first. */
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { loadConfig } from '../../../server/src/config';
import { fastifyTrustProxy, isPrivatePeer } from '../../../server/src/config/trust-proxy';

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
  const ip = async (trustProxy: boolean | number, peer = '172.16.0.9') => {
    const app = Fastify({ trustProxy: fastifyTrustProxy(trustProxy) }); app.get('/', async req => req.ip);
    const r = await app.inject({ url: '/', remoteAddress: peer, headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' } });
    await app.close(); return r.body;
  };
  assert.equal(await ip(loadConfig({ ...BASE, TRUST_PROXY: '1' }).trustProxy as number), '203.0.113.7');
  assert.equal(await ip(true), '6.6.6.6', 'why a hop count: `true` believes the client');
});

test('a hop count believes forwarded addresses only from a private peer (Fastify 5.12 refuses bare hop counts)', async () => {
  const ip = async (peer: string) => {
    const app = Fastify({ trustProxy: fastifyTrustProxy(1) }); app.get('/', async req => req.ip);
    const r = await app.inject({ url: '/', remoteAddress: peer, headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' } });
    await app.close(); return r.body;
  };
  assert.equal(await ip('172.16.0.9'), '203.0.113.7', "Fly's proxy over IPv4");
  assert.equal(await ip('fdaa:0:1::3'), '203.0.113.7', "Fly's proxy over its private IPv6 network");
  assert.equal(await ip('::ffff:172.19.2.1'), '203.0.113.7', 'IPv4-mapped private peer');
  assert.equal(await ip('127.0.0.1'), '203.0.113.7', 'a proxy on the same host');
  assert.equal(await ip('198.51.100.4'), '198.51.100.4', 'a public client connecting directly is not believed');
  for (const a of ['10.1.2.3', '192.168.1.1', '::1', 'fe80::1']) assert.ok(isPrivatePeer(a), a);
  for (const a of ['8.8.8.8', '2001:db8::1', '', 'nonsense']) assert.ok(!isPrivatePeer(a), a);
  assert.equal(fastifyTrustProxy(true), true);
  assert.equal(fastifyTrustProxy('10.0.0.0/8'), '10.0.0.0/8');
});
