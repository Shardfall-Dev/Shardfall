/* Random camps on the real server and PostgreSQL (server/src/world/wildcamps.ts): a restart on the same database brings back the
   same camps with the same creatures, neither re-rolled nor doubled; started with WILD_CAMPS=off it sends everyone home and keeps an empty row. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, type TestServer } from './helpers';
import { TRAVELLERS } from '../../server/src/world/wildcamps';

const REALM = 'anniabreen', open: TestServer[] = [];
after(async () => { delete process.env.WILD_CAMPS; for (const s of open) await s.close().catch(() => {}); });
const camps = (s: TestServer) => s.app.world.wildCampsOf(REALM), pop = (s: TestServer) => s.app.world.populations.get(REALM)!;
const face = (s: TestServer) => camps(s).camps.map(k => [k.id, k.kind, k.variant, k.x, k.y, k.phase, k.members.map(m => m.id).join()].join('|'));
const stop = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };

test('camps survive a restart as they stood, and are taken down when the switch is off', async () => {
  delete process.env.WILD_CAMPS;   // on is the default
  const a = await startServer({}, { keep: true }); open.push(a); const w = a.app.world, W = camps(a), rl = w.folk.get(REALM)!.roadlife! as any;
  for (let i = 0; i < 20000 && !rl.landOf(500, 1100); i++) rl.lands()?.step(200000);
  for (let i = 0; i < 4000 && W.camps.filter(k => k.kind !== TRAVELLERS).length < 2; i++) W.found(); assert.ok(W.camps.length >= 2);
  const before = face(a), ids = [...pop(a).creatures].map(c => c.id).sort(), old = new Map(W.camps.flatMap(k => k.members.map(m => [m.id, m.back] as const))); await stop(a);

  const b = await startServer({}, { dbUrl: a.dbUrl, keep: true }); open.push(b);
  assert.deepEqual(face(b), before); assert.equal(b.app.living!.stats.restoreErrors, 0);
  const now = [...pop(b).creatures].map(c => c.id); assert.equal(new Set(now).size, now.length); for (const id of ids) assert.ok(now.includes(id), id); await stop(b);

  process.env.WILD_CAMPS = 'off';
  const c = await startServer({}, { dbUrl: a.dbUrl }); open.push(c);
  assert.equal(camps(c).camps.length, 0); let n = 0;
  for (const m of pop(c).creatures) { const at = old.get(m.id); if (at) { n++; assert.ok(Math.hypot(m.home.x - at[0], m.home.y - at[1]) < .1, m.id + ' has its old home again'); } } assert.equal(n, old.size);
  await c.app.living!.save();
  assert.deepEqual((await c.db.query(`select data from game.world_state where realm_id = $1 and key = 'wild_camps'`, [REALM])).rows[0].data, { v: 1, n: 0, next: 0, rng: 0, rests: [], camps: [] });
});
