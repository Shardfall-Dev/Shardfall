/* Which world features a server starts with when its environment says nothing (docs/STANDING_DECISIONS.md, 2026-12-23): Asmax turned on
   what a robbery leaves on the cart road; the ones Asmax was not asked about stay off. Random camps: wildcamps.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../../../server/src/config';
const BASE = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };

test('robbed carts are on by default and can be turned off; what Asmax has not switched on is off', () => {
  const c = loadConfig({ ...BASE });
  assert.equal(c.roadAftermath, true);
  assert.equal(loadConfig({ ...BASE, ROAD_AFTERMATH: 'off' }).roadAftermath, false);
  assert.deepEqual([c.roadRescue, c.roadWitness, c.npcCustody, c.busyRespawn], [false, false, false, false]);
});
