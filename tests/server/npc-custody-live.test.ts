/* Living Wilderness — an outlaw robs a body on the running server with NPC_CUSTODY on, and off (server/src/world/npchold.ts,
   Gateway.npcWrite, docs/server/NPC_CUSTODY.md): the real world, save queue and PostgreSQL. Mott is put beside the body and told
   to take, as his loot errand ends; the rest is the server's own. A crash is the in-process stand-in for kill -9
   (kill-loot.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash), SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const GUS = ECO.posts.find(p => p.name === 'Gus, provisioner')!, AT = COL.nearestStand(T.world, GUS.x, GUS.y + 40, 12)!;
const open: TestServer[] = [], dbs = new Set<string>();
const boot = async (on: boolean, dbUrl?: string) => { const s = await startServer(on ? { NPC_CUSTODY: 'on' } : {}, { dbUrl, keep: true }); open.push(s); dbs.add(s.dbUrl); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); for (const u of dbs) await a.query(`drop database if exists ${u.replace(/^.*\//, '')} with (force)`); await a.end();
});

const row = async (s: TestServer, key: string) => (await s.db.query('select data from game.world_state where realm_id = $1 and key = $2', [REALM, key])).rows[0]?.data;
async function places(s: TestServer, sid: string) {
  const out: string[] = [];
  for (const r of (await row(s, 'ground'))?.rows || []) for (const g of r.it) if (g[0] === sid) out.push(r.id);
  const h = (await row(s, 'npc_custody'))?.holds || {}; for (const n of Object.keys(h)) for (const g of h[n]) if (g[0] === sid) out.push(n);
  for (const r of (await s.db.query('select character_id::text as c from game.items where id = $1', [sid])).rows) out.push(r.c);
  return out;
}
const until = async (what: string, f: () => unknown) => { for (let i = 0; i < 160; i++) { if (await f()) return; await sleep(50); } assert.fail('never: ' + what); };
const at = (s: TestServer, sid: string, where: string) => until(sid + ' at ' + where, async () => (await places(s, sid)).join() === where);
const W = (s: TestServer) => s.app.world as any;
const mottOf = (s: TestServer) => W(s).advsOf(REALM).list.find((a: any) => a.d.crim === 'thief');
const bodyOf = (s: TestServer, owner: string) => [...W(s).remains.values()].filter((r: any) => r.owner === owner).pop() as any;
const queued = (s: TestServer) => W(s).npcs.waiting(REALM).length;
/* his loot errand's last step, at the body */
function rob(s: TestServer, r: any) { const A = W(s).advsOf(REALM), m = mottOf(s); m.f.s.x = r.s.x + .5; m.f.s.y = r.s.y; W(s).place(m.f); m.pack = []; m.rob = true; A.take(m, r.id); return m; }
const fell = (s: TestServer) => { const m = mottOf(s); W(s).folkFighter(REALM, m.f.nid).m.hurt(m.fr, 1e6, null); return bodyOf(s, m.d.id); };

async function player(s: TestServer) {
  const ses = await s.app.sessions.create({ user: { id: crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(s.base); c.cookies.set('sf_session', ses.token); c.csrf = ses.csrf;
  const made = await c.post(RT, creation('Corin' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text);
  await s.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: AT.x, y: AT.y })]);
  return { c, id: made.json.character.id as string };
}
type P = Awaited<ReturnType<typeof player>>;
async function join(s: TestServer, p: P) {
  const o = new Client(s.base); o.cookies = p.c.cookies; o.csrf = p.c.csrf; const { w } = await WsClient.open(s, o); w!.send('hello', { characterId: p.id });
  await w!.wait(m => m.type === 'welcome', 8000); s.app.world.actors.get(p.id)!.gh = { s: 0, end: 'veteran' } as any; return w!;
}
/* an exceptional, marked dagger of a rare metal, as the rules make it, worn a little; then its owner dies with it */
async function deadWith(s: TestServer) {
  const p = await player(s), rec = SF.RECIPES.find((x: any) => x.out === 'dagger'), ch = { id: p.id, name: 'Corin', skills: { [rec.skill]: { v: 1000 } } };
  const it = SF.craftOutputs(ch, SF.craftPlan(ch, { items: [], ver: 0 }, rec, 'verite', null), true, { mark: true }, true)[0], props: any = { cond: 87.25 };
  for (const k of Object.keys(it)) if (!['id', 'uid', 'qty', 'sid', 'cond'].includes(k)) props[k] = it[k];
  const sid = crypto.randomUUID(); await s.db.query(`insert into game.items (id, character_id, container, position, item_def, qty, props) values ($1, $2, 'pack', 90, 'dagger', 1, $3)`, [sid, p.id, JSON.stringify(props)]);
  const w = await join(s, p); await w.wait(m => m.type === 'inv'); W(s).die(W(s).actors.get(p.id), 'a wolf');
  const r = bodyOf(s, p.id); await at(s, sid, r.id); return { p, w, sid, r, props: JSON.parse(JSON.stringify(props)) };
}
async function takesBack(s: TestServer, p: P, w: WsClient, r: any, sid: string, props: any) {
  const a = s.app.world.actors.get(p.id)! as any; a.ghost = false; a.hp = 40; a.s.x = r.s.x; a.s.y = r.s.y; W(s).place(a);
  w.send('item', { op: 'take', from: r.nid, item: sid }); await at(s, sid, p.id);
  const back = (await s.db.query('select item_def, qty, props from game.items where id = $1', [sid])).rows[0];
  assert.deepEqual([back.item_def, back.qty, back.props], ['dagger', 1, props], 'the same dagger: maker, quality, metal, wear, salvage');
}
const notoOf = (s: TestServer) => W(s).lawOf(REALM).notoriety(mottOf(s).d.id, W(s).now);

test('on: robbed, a crash, the outlaw\'s death, a crash, and the owner takes the same dagger back', async () => {
  let s = await boot(true); const { p, w, sid, r, props } = await deadWith(s), MOTT = mottOf(s).d.id;
  const kg = W(s).npcs.kg(REALM, MOTT); rob(s, r);
  assert.ok(!r.cont.items.some((i: any) => i.sid === sid), 'off the body at once');
  const w0 = W(s).advsOf(REALM), m = mottOf(s); assert.ok(!m.pack.some((i: any) => i.id === 'dagger'), 'not among his goods to sell');
  assert.ok(W(s).npcs.kg(REALM, MOTT) > kg && w0.packKg(m) >= W(s).npcs.kg(REALM, MOTT), 'he carries its weight');
  await at(s, sid, MOTT); await until('answered', () => !queued(s)); assert.equal(notoOf(s), 'criminal');
  w0.sellAll(m); assert.ok(W(s).npcs.list(REALM, MOTT).some((i: any) => i.sid === sid), 'he does not sell it');
  await s.app.living!.save(); assert.deepEqual(await places(s, sid), [MOTT]); crash(s); w.close();

  s = await boot(true, s.dbUrl); assert.ok(W(s).npcs.list(REALM, MOTT).some((i: any) => i.sid === sid), 'still his after the crash');
  const b = fell(s); assert.ok(b.cont.items.some((i: any) => i.sid === sid), 'on his body'); assert.ok(b.cont.items.some((i: any) => i.sid !== sid), 'with his own kit');
  await at(s, sid, b.id); crash(s);

  s = await boot(true, s.dbUrl); const w2 = await join(s, p), b2 = [...W(s).remains.values()].find((x: any) => x.id === b.id) as any;
  assert.ok(b2.kept.includes(sid), 'known as another\'s after the restart too');
  await takesBack(s, p, w2, b2, sid, props); crash(s); w2.close();
});

test('on: he dies before the take is written, and walks back for his body: both in order, still one item', async () => {
  const s = await boot(true), { w, sid, r } = await deadWith(s), MOTT = mottOf(s).d.id;
  rob(s, r); const takes = queued(s), b = fell(s); assert.ok(takes > 1); assert.equal(queued(s), takes + 1);
  assert.ok(W(s).npcs.owes(b)); await at(s, sid, b.id); await until('answered', () => !queued(s));
  const m = mottOf(s); m.fr.dead = null; m.f.s.x = b.s.x; m.f.s.y = b.s.y;
  const got = W(s).advReclaim(REALM, m, b.id); assert.ok(got.length && !got.some((i: any) => i.sid === sid), 'his own kit comes back the old way');
  await at(s, sid, MOTT); assert.equal(b.cont.items.length, 0);
  const ops = (await s.db.query(`select op, gold::int as gold, category from game.econ_journal where items @> $1::jsonb and op like 'npc_%' order by op desc`, [JSON.stringify([{ sid }])])).rows;
  assert.deepEqual(ops, ['npc_take', 'npc_take', 'npc_drop'].map(op => ({ op, gold: 0, category: null }))); crash(s); w.close();
});

test('on: failed writes move nothing and are tried again; a lost answer is asked for, and no ground is written while it is unknown', async () => {
  const s = await boot(true), { w, sid, r } = await deadWith(s), MOTT = mottOf(s).d.id, C = (s.app.gateway as any).custody, move = C.move.bind(C), outcome = C.outcome.bind(C);
  C.move = async () => { throw new Error('injected: the write failed'); };
  r.cont.items = r.cont.items.filter((i: any) => i.sid === sid);   // the dagger alone: goods without an id are taken, and a crime, at once
  rob(s, r); await until('a failure', () => (s.app.gateway as any).counters.itemWriteFailures > 0);
  await s.app.living!.save(); assert.deepEqual(await places(s, sid), [r.id], 'a world save still shows it on the body'); assert.equal(notoOf(s), 'innocent', 'no crime yet');
  C.move = move; await at(s, sid, MOTT); await until('answered', () => !queued(s)); assert.equal(notoOf(s), 'criminal');

  C.move = async (...a: any[]) => { await move(...a); throw new Error('injected: the answer was lost'); };   // committed; the database says so when asked
  let b = fell(s); await at(s, sid, b.id); await until('answered', () => !queued(s)); C.move = move;

  const m = mottOf(s); m.fr.dead = null; m.f.s.x = b.s.x; m.f.s.y = b.s.y; W(s).advReclaim(REALM, m, b.id); await at(s, sid, MOTT); await until('answered', () => !queued(s));
  C.move = async (...a: any[]) => { await move(...a); throw new Error('injected: the answer was lost'); }; let deaf = true; C.outcome = async (...a: any[]) => { if (deaf) throw new Error('injected: the database is away'); return outcome(...a); };
  b = fell(s); await until('unknown', () => (s.app.gateway as any).npcUnsure.size);
  assert.equal(s.app.living!.capture(REALM, ['core', 'ground'], {}), null, 'no other write carries the ground');
  await s.app.living!.save(); assert.deepEqual(await places(s, sid), [b.id], 'a world save writes nothing over it');
  deaf = false; C.move = move; await until('answered', () => !queued(s)); assert.equal((s.app.gateway as any).npcUnsure.size, 0);
  await s.app.living!.save(); assert.deepEqual(await places(s, sid), [b.id]);
  assert.equal((await s.db.query(`select count(*)::int as n from game.econ_journal where items @> $1::jsonb and op like 'npc_%'`, [JSON.stringify([{ sid }])])).rows[0].n, 4, 'one receipt a move'); crash(s); w.close();
});

test('off: nothing is asked of the database; what was held while it was on still falls with him', async () => {
  let s = await boot(true); const one = await deadWith(s), MOTT = mottOf(s).d.id; rob(s, one.r); await at(s, one.sid, MOTT); crash(s); one.w.close();
  s = await boot(false, s.dbUrl); assert.equal(W(s).npcs.on, false);
  const two = await deadWith(s), m = rob(s, two.r);
  assert.equal(queued(s), 0); assert.ok(m.pack.some((i: any) => i.id === 'dagger'), 'a copy without the id, as today');
  const b = fell(s); await at(s, one.sid, b.id); assert.deepEqual(await places(s, two.sid), [], 'today\'s defect (#788), until it is turned on');
  crash(s); two.w.close();
});
