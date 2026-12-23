/* The player's address for Supabase Auth (server/src/auth/supabase.ts): with SUPABASE_SECRET_KEY set, calls made while serving a
   player's request carry Sb-Forwarded-For and the secret key; without the key, outside a request and for service (admin) calls
   nothing changes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs = require('node:fs');
import path = require('node:path');
import { Sessions } from '../../../server/src/auth/sessions';
import { SupabaseAuth } from '../../../server/src/auth/supabase';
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
    await auth.from('203.0.113.7').getUser('tok');
    assert.equal(f.seen[0].apikey, SECRET);
    assert.equal(f.seen[0]['sb-forwarded-for'], '203.0.113.7');
    assert.equal(f.seen[0].authorization, 'Bearer tok');
    // outside a request (no address known): as before
    await auth.getUser('tok');
    assert.equal(f.seen[1].apikey, 'anon'); assert.equal(f.seen[1]['sb-forwarded-for'], undefined);
    // admin calls keep the service key and never forward
    await auth.from('203.0.113.7').adminDeleteUser('u1');
    assert.equal(f.seen[2].apikey, 'service'); assert.equal(f.seen[2]['sb-forwarded-for'], undefined);
  } finally { await f.close(); }
});

test('without the secret key nothing changes, even inside a request', async () => {
  const f = await fakeAuth();
  try {
    const auth = new SupabaseAuth(f.url, 'anon', 'service');
    await auth.from('203.0.113.7').getUser('tok');
    assert.equal(f.seen[0].apikey, 'anon'); assert.equal(f.seen[0]['sb-forwarded-for'], undefined);
  } finally { await f.close(); }
});

test('sessions: a token refreshed while serving a player goes out for that player, the sweep has no address', async () => {
  const f = await fakeAuth();
  try {
    const cfg = loadConfig({ ...BASE, SUPABASE_SECRET_KEY: SECRET }), db: any = { query: async (q: string) => q.startsWith('select provider_tokens') ? { rowCount: 1, rows: [{ provider_tokens: old }] } : { rowCount: 1, rows: [] } };
    const s = new Sessions(db, cfg, new SupabaseAuth(f.url, 'anon', 'service', 5_000, SECRET)), old = s.encTokens({ access_token: 'a', refresh_token: 'r', expires_in: 1, expires_at: 1, user: { id: 'u1' } });
    await Promise.all([s.from('203.0.113.7').accessToken('x'), s.from('203.0.113.8').accessToken('x')]); await s.accessToken('x');
    assert.deepEqual(f.seen.slice(0, 2).map(h => h['sb-forwarded-for']).sort(), ['203.0.113.7', '203.0.113.8']);
    assert.equal(f.seen[2]['sb-forwarded-for'], undefined);
    assert.equal(s.from('203.0.113.7').beta, s.beta);   // the beta code's limits count once, not once per request
  } finally { await f.close(); }
});

/* one AsyncLocalStorage (or async hook) makes node 22 track every asynchronous step of the whole server */
test('the server never switches node\'s async tracking on', () => {
  const root = path.join(__dirname, '../../../server/src'), bad: string[] = [];
  for (const f of fs.readdirSync(root, { recursive: true }) as string[]) if (/\.ts$/.test(f) && /(from|require\(|import\() ?['"](node:)?async_hooks/.test(fs.readFileSync(path.join(root, f), 'utf8'))) bad.push(f);
  assert.deepEqual(bad, []);
});
