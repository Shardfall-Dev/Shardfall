/* Online only (owner, 2026-12-16): ONLINE_ONLY makes the realm's /api/config say so, and the title then offers Play Online only
   (src/online.js onProbeMode). Off unless set; production and the public test
   realm set it in their fly.*.toml. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../../../server/src/config';

const BASE = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };

test('ONLINE_ONLY: off by default, on when set; production and the test realm set it', () => {
  assert.equal(loadConfig({ ...BASE }).onlineOnly, false);
  assert.equal(loadConfig({ ...BASE, ONLINE_ONLY: 'true' }).onlineOnly, true);
  assert.equal(loadConfig({ ...BASE, OAUTH_DISCORD_ENABLED: 'true' }).oauth.discord, true);
  const toml = (f: string) => fs.readFileSync(path.join(__dirname, '../../../server/deploy', f), 'utf8');
  assert.match(toml('fly.production.toml'), /^\s*ONLINE_ONLY = "true"/m);
  assert.match(toml('fly.staging.toml'), /^\s*ONLINE_ONLY = "true"/m);
});
