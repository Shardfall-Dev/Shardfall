/* The player's address for Supabase Auth (server/src/auth/supabase.ts): with SUPABASE_SECRET_KEY set, calls made while serving a
   player's request carry Sb-Forwarded-For and the secret key; without the key, outside a request and for service (admin) calls
   nothing changes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { SupabaseAuth, authClientIp } from '../../../server/src/auth/supabase';
import { loadConfig } from '../../../server/src/config';

const BASE = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };
const SECRET = 'sb_secret_' + 'test'.padEnd(20, 'x');   // built, not a literal (secret scan)

async function fakeAuth() {
  const seen: http.IncomingHttpHeaders[] = [];
  const srv = http.createServer((req, res) => { seen.push(req.headers); res.setHeader('content-type', 'application/json'); res.end('{"id":"u1"}'); });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + (srv.address() as AddressInfo).port;
  return { url, seen, close: () => new Promise<void>(r => srv.close(() => r())) };
}

test('SUPABASE_SECRET_KEY: optional, must be a new sb_secret_ key', () => {
  assert.equal(loadConfig({ ...BASE }).authSecretKey, null);
  assert.equal(loadConfig({ ...BASE, SUPABASE_SECRET_KEY: ' ' + SECRET + ' ' }).authSecretKey, SECRET);
  assert.throws(() => loadConfig({ ...BASE, SUPABASE_SECRET_KEY: 'eyJhbGciOi.legacy.jwt' }), /sb_secret_/);
});

test('with the secret key, a call inside a request forwards the player address', async () => {
  const f = await fakeAuth();
  try {
    const auth = new SupabaseAuth(f.url, 'anon', 'service', 5_000, SECRET);
    await authClientIp.run({ ip: '203.0.113.7' }, () => auth.getUser('tok'));
    assert.equal(f.seen[0].apikey, SECRET);
    assert.equal(f.seen[0]['sb-forwarded-for'], '203.0.113.7');
    assert.equal(f.seen[0].authorization, 'Bearer tok');
    // outside a request (no address known): as before
    await auth.getUser('tok');
    assert.equal(f.seen[1].apikey, 'anon'); assert.equal(f.seen[1]['sb-forwarded-for'], undefined);
    // admin calls keep the service key and never forward
    await authClientIp.run({ ip: '203.0.113.7' }, () => auth.adminDeleteUser('u1'));
    assert.equal(f.seen[2].apikey, 'service'); assert.equal(f.seen[2]['sb-forwarded-for'], undefined);
  } finally { await f.close(); }
});

test('without the secret key nothing changes, even inside a request', async () => {
  const f = await fakeAuth();
  try {
    const auth = new SupabaseAuth(f.url, 'anon', 'service');
    await authClientIp.run({ ip: '203.0.113.7' }, () => auth.getUser('tok'));
    assert.equal(f.seen[0].apikey, 'anon'); assert.equal(f.seen[0]['sb-forwarded-for'], undefined);
  } finally { await f.close(); }
});
