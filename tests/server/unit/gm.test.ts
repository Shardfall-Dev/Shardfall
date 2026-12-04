/* Game Master password hashing (v0.44): scrypt server hash, config parsing, and the offline PBKDF2 line the browser checks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import fs = require('node:fs');
import path = require('node:path');
import { hashGmPassword, verifyGmPassword, parseGmHash } from '../../../server/src/gm/password';
import { offlineHash } from '../../../tools/gm_hash';
import { loadConfig } from '../../../server/src/config';

const FAST = { logN: 14 };   // the minimum the server accepts; keeps the unit run quick
const PW = 'test-gm-password-1';

test('a GM hash verifies only its own password and never contains it', async () => {
  const h = await hashGmPassword(PW, FAST);
  assert.match(h, /^scrypt\$14\$8\$1\$/); assert.equal(h.includes(PW), false);
  const parsed = parseGmHash(h); assert.ok(parsed);
  assert.equal(await verifyGmPassword(PW, parsed), true);
  assert.equal(await verifyGmPassword(PW + 'x', parsed), false);
  assert.equal(await verifyGmPassword('', parsed), false);
  assert.equal(await verifyGmPassword(42 as any, parsed), false);
  assert.equal(await verifyGmPassword(PW, null), false);
  assert.notEqual(await hashGmPassword(PW, FAST), h, 'a fresh salt every time');
});

test('the default hash uses the OWASP scrypt parameters', async () => {
  const h = await hashGmPassword(PW); assert.match(h, /^scrypt\$17\$8\$1\$/); assert.equal(await verifyGmPassword(PW, parseGmHash(h)), true);
});

test('malformed or weak hashes are refused', () => {
  for (const bad of ['', PW, 'scrypt$10$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'bcrypt$x', 'scrypt$17$8$1$short$short'])
    assert.equal(parseGmHash(bad), null, bad);
});

const ENV = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'k', SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') };
test('config: GM is off without a hash, refuses a plaintext password, reads the allow-list', async () => {
  assert.equal(loadConfig(ENV as any).gm.hash, null);
  assert.throws(() => loadConfig(Object.assign({ GM_PASSWORD_HASH: PW }, ENV) as any), /not a valid hash/);
  const h = await hashGmPassword(PW, FAST); const id = crypto.randomUUID();
  const c = loadConfig(Object.assign({ GM_PASSWORD_HASH: h, GM_ACCOUNT_IDS: id, GM_SESSION_MINUTES: '30' }, ENV) as any);
  assert.ok(c.gm.hash); assert.ok(c.gm.accounts!.has(id)); assert.equal(c.gm.sessionMs, 30 * 60_000);
  assert.throws(() => loadConfig(Object.assign({ GM_PASSWORD_HASH: h, GM_ACCOUNT_IDS: 'someone@example.com' }, ENV) as any), /not an account UUID/);
});

test('config: in production a GM hash without GM_ACCOUNT_IDS stops the server (MP-01-05)', async () => {
  const h = await hashGmPassword(PW, FAST); const id = crypto.randomUUID();
  const prod = Object.assign({ NODE_ENV: 'production', PUBLIC_URL: 'https://play.example.com' }, ENV, { PUBLIC_URL: 'https://play.example.com' });
  assert.throws(() => loadConfig(Object.assign({ GM_PASSWORD_HASH: h }, prod) as any), /GM_ACCOUNT_IDS/);
  assert.equal(loadConfig(prod as any).gm.hash, null);   // GM simply off: fine
  assert.ok(loadConfig(Object.assign({ GM_PASSWORD_HASH: h, GM_ACCOUNT_IDS: id }, prod) as any).gm.accounts!.has(id));
  assert.ok(loadConfig(Object.assign({ GM_PASSWORD_HASH: h }, ENV) as any).gm.hash);   // development stays open for local work
});

test('offline hash: matches what the browser computes (PBKDF2-SHA256) and src/gm.js ships only a hash', () => {
  const salt = Buffer.alloc(16, 7); const line = offlineHash(PW, salt, 1000);
  const [alg, iter, s, k] = line.split('$'); assert.equal(alg, 'pbkdf2-sha256'); assert.equal(+iter, 1000); assert.equal(s, salt.toString('base64'));
  assert.equal(k, crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256').toString('base64'));
  const src = fs.readFileSync(path.join(__dirname, '../../../src/gm.js'), 'utf8');
  const m = /GM_OFFLINE_HASH = '([^']+)'/.exec(src); assert.ok(m, 'src/gm.js has GM_OFFLINE_HASH');
  assert.match(m![1], /^pbkdf2-sha256\$\d{6,}\$[A-Za-z0-9+/=]{24}\$[A-Za-z0-9+/=]{44}$/, 'a PBKDF2 line with at least 100k rounds, nothing else');
});
