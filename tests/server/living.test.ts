/* Server Living World step 1 on the real server and PostgreSQL (docs/server/LIVING_WORLD.md). No client ever connects in
   this file: the realm is made when the server starts, its state is written to game.world_state, a restart on the same
   database brings back the same creatures and knows how long the world was away, and a server process that has been
   replaced by a newer one is fenced (its saves are refused and /api/health turns 503). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, type TestServer } from './helpers';

const REALM = 'anniabreen';
const open: TestServer[] = [];
after(async () => { for (const s of open) await s.close().catch(() => {}); });
const ready = async (s: TestServer) => (await fetch(s.base + '/api/ready')).json() as Promise<any>;
const faces = (s: TestServer) => [...s.app.world.populations.get(REALM)!.creatures].map(c => [c.id, c.type, c.sp.key, Math.round(c.s.x * 10) / 10, Math.round(c.s.y * 10) / 10].join('|')).sort();

test('nobody online: the realm lives, is saved, comes back the same after a restart, and one process owns it', async () => {
  const a = await startServer({}, { keep: true }); open.push(a);
  const r1 = await ready(a);
  assert.equal(r1.realtime.connections, 0); assert.ok(r1.world.creatures > 600, 'creatures with nobody online: ' + r1.world.creatures);
  assert.deepEqual(r1.living.realm, [{ id: REALM, epoch: 1, awayS: 0, systems: ['core', 'population', 'treasure', 'ground', 'resources', 'purses', 'market', 'merchant', 'raids', 'road_scenes', 'adventurers', 'guilds', 'banner', 'boards', 'contracts', 'herald', 'escorts', 'fixtures', 'vendors', 'houseclock', 'housedebts', 'wild_camps'], fresh: ['core', 'population', 'treasure', 'ground', 'resources', 'purses', 'market', 'merchant', 'raids', 'road_scenes', 'adventurers', 'guilds', 'banner', 'boards', 'contracts', 'herald', 'escorts', 'fixtures', 'vendors', 'houseclock', 'housedebts', 'wild_camps'], rejected: [] }]);
  await a.app.living!.save();
  const rows = (await a.db.query(`select key, version, jsonb_typeof(data) as t, saved_at from game.world_state where realm_id = $1 order by key`, [REALM])).rows;
  assert.deepEqual(rows.map((r: any) => [r.key, r.version, r.t].join(' ')).sort(), ['_owner 1 object', 'adventurers 1 object', 'banner 4 object', 'boards 1 object', 'contracts 1 object', 'core 1 object', 'escorts 1 object', 'fixtures 1 object', 'ground 1 object', 'guilds 1 object', 'herald 1 object', 'houseclock 1 object', 'housedebts 1 object', 'market 1 object', 'merchant 1 object', 'population 1 object', 'purses 1 object', 'raids 1 object', 'resources 1 object', 'road_scenes 1 object', 'treasure 1 object', 'vendors 1 object', 'wild_camps 1 object']);
  const n = (await a.db.query(`select jsonb_array_length(data->'rows') as n from game.world_state where realm_id = $1 and key = 'population'`, [REALM])).rows[0].n;
  assert.equal(n, r1.world.creatures);
  const before = faces(a); open.splice(open.indexOf(a), 1); await a.close();   // shutdown saves the world

  const b = await startServer({}, { dbUrl: a.dbUrl, keep: true }); open.push(b);
  const r2 = await ready(b);
  assert.equal(r2.living.realm[0].epoch, 2); assert.deepEqual(r2.living.realm[0].fresh, []); assert.deepEqual(r2.living.realm[0].rejected, []); assert.equal(r2.living.restoreErrors, 0);
  assert.deepEqual(faces(b), before, 'the same creatures, by id, species, spawner and place');
  assert.equal((await fetch(b.base + '/api/health')).status, 200);

  // a second process boots the same realm: the older one is fenced at its next save and asks to be stopped
  const c = await startServer({}, { dbUrl: a.dbUrl, keep: true }); open.push(c);
  assert.equal((await ready(c)).living.realm[0].epoch, 3);
  await b.app.living!.save();
  assert.equal(b.app.living!.stats.fenced, true);
  const h = await fetch(b.base + '/api/health'); assert.equal(h.status, 503); assert.equal((await h.json() as any).fenced, true);
  await c.app.living!.save(); assert.equal(c.app.living!.stats.fenced, false); assert.equal((await fetch(c.base + '/api/health')).status, 200);
  open.splice(open.indexOf(b), 1); await b.close(); open.splice(open.indexOf(c), 1); await c.close();
  assert.equal((await ownerEpoch(a.dbUrl)), 3, 'the fenced process did not take the realm back');

  // the world was away for two hours: the next boot knows
  await sql(a.dbUrl, `update game.world_state set saved_at = saved_at - interval '2 hours' where realm_id = '${REALM}' and key = '_owner'`);
  const d = await startServer({}, { dbUrl: a.dbUrl }); open.push(d);
  const away = (await ready(d)).living.realm[0].awayS; assert.ok(away >= 7200 && away < 7260, 'away: ' + away + ' s');
});

async function sql(dbUrl: string, q: string) { const pg = await import('pg'); const c = new pg.default.Client({ connectionString: dbUrl }); await c.connect(); try { return await c.query(q); } finally { await c.end(); } }
async function ownerEpoch(dbUrl: string) { return (await sql(dbUrl, `select version from game.world_state where realm_id = '${REALM}' and key = '_owner'`)).rows[0].version; }
