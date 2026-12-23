/* Living Wilderness — one item from a body to an NPC and back, on the real PostgreSQL (server/src/world/custody.ts,
   docs/server/NPC_CUSTODY.md). Bodies are made and looted by the real server; the transfer itself is called here and nowhere in
   the server yet. A crash is the in-process stand-in for kill -9, as in kill-loot.test.ts. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import type { ItemRow } from '../../server/src/characters/service';
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { loadTownsfolk } from '../../server/src/world/townsfolk';
import { NpcCustody, assertFree, npcRights, revisionOf, CUSTODY, type Permit, type RightsAt } from '../../server/src/world/custody';
import type { GroundItem, GroundRow } from '../../server/src/world/ground';
import { PgWorldStore, isFenced, type Fence } from '../../server/src/world/store';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash), SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const MOTT = loadTownsfolk(ROOT, T.hash).adventurers!.find(a => a.crim === 'thief')!.id;
const open: TestServer[] = []; let dbUrl = '', db: pg.Pool;
const boot = async () => { const s = await startServer({}, { dbUrl: dbUrl || undefined, keep: true }); open.push(s); dbUrl = s.dbUrl; return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
before(async () => { const s = await boot(); await s.app.living!.save(); crash(s); db = new pg.Pool({ connectionString: dbUrl, max: 10 }); });
after(async () => {
  await db.end(); for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbUrl.replace(/^.*\//, '')} with (force)`); await a.end();
});

const id = () => crypto.randomUUID();
const claim = async (): Promise<Fence> => ({ realmId: REALM, epoch: (await new PgWorldStore(db as any).claim(REALM)).epoch });
const on = (d: pg.Pool = db) => new NpcCustody(d as any, { enabled: true });
const yes: Permit = () => ({ ok: true, crime: false });
const stored = async (key: string) => (await db.query('select version, data from game.world_state where realm_id = $1 and key = $2', [REALM, key])).rows[0];
const ground = async (): Promise<GroundRow[]> => (await stored('ground')).data.rows;
const bodyRow = async (rid: string) => (await ground()).find(r => r.id === rid)!;
const receipts = async (op: string) => (await db.query('select op, category, gold::int as gold, moves, items, detail from game.econ_journal where tx_id = $1', [op])).rows;
/* every place in the database that holds this item */
async function places(sid: string) {
  const out: string[] = [];
  for (const r of await ground()) for (const g of r.it) if (g[0] === sid) out.push(r.id);
  const h = (await stored(CUSTODY.key))?.data.holds || {}; for (const n of Object.keys(h)) for (const g of h[n]) if (g[0] === sid) out.push('npc:' + n);
  for (const r of (await db.query('select character_id::text as c from game.items where id = $1', [sid])).rows) out.push(r.c);
  return out;
}
/* a dagger as the rules make one for a master smith: exceptional, marked, of a rare metal, then worn a little */
function dagger(): GroundItem {
  const r = SF.RECIPES.find((x: any) => x.out === 'dagger'), ch = { id: id(), name: 'Corin', skills: { [r.skill]: { v: 1000 } } };
  const it = SF.craftOutputs(ch, SF.craftPlan(ch, { items: [], ver: 0 }, r, 'verite', null), true, { mark: true }, true)[0];
  const props: Record<string, unknown> = {}; for (const k of Object.keys(it)) if (!['id', 'uid', 'qty', 'sid'].includes(k)) props[k] = it[k];
  assert.ok(props.quality === 'exceptional' && props.maker === 'Corin' && props.material === 'verite' && (props.salvage as any).metal === 'verite', JSON.stringify(props));
  return JSON.parse(JSON.stringify([id(), 'dagger', 1, { ...props, cond: 87.25 }]));   // plain JSON, as a row holds it
}
let seq = 9_000_000;
const body = (it: GroundItem[], o: Partial<GroundRow> = {}): GroundRow => ({ id: 'corpse:' + ++seq, k: 'b', x: 1200.5, y: 900.25, s: 0, u: 2_000_000_000, n: "Owl's body", o: id(), on: 'Owl', it, ...o });
const lay = async (...rows: GroundRow[]) => { await db.query(`update game.world_state set data = $2::jsonb where realm_id = $1 and key = 'ground'`, [REALM, JSON.stringify({ v: 1, rows: [...await ground(), ...rows] })]); };
const intent = (b: GroundRow, sid: string, npc = MOTT) => ({ op: id(), npc, body: b.id, sid, seen: revisionOf(b) });
const grave = (npc: string, it: GroundItem[] = []) => body(it, { o: npc, on: 'Mott', n: "Mott's body" });

test('disabled by default: nothing is read, moved or written', async () => {
  const f = await claim(), g = dagger(), b = body([g]); await lay(b);
  assert.deepEqual(await new NpcCustody(db as any).take(f, intent(b, g[0]), yes), { ok: false, why: 'disabled' });
  assert.deepEqual(await places(g[0]), [b.id]); assert.equal(await stored(CUSTODY.key), undefined);
});

test('the whole way: a player dies, the outlaw takes the crafted dagger, the server restarts, the outlaw dies, the player takes the same dagger back', async () => {
  const s = await boot(), at = COL.nearestStand(T.world, ECO.posts.find(p => p.name === 'Gus, provisioner')!.x, ECO.posts.find(p => p.name === 'Gus, provisioner')!.y + 40, 12)!;
  const ses = await s.app.sessions.create({ user: { id: id() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(s.base); c.cookies.set('sf_session', ses.token); c.csrf = ses.csrf;
  const made = await c.post(RT, creation('Corin' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text); const me = made.json.character.id as string;
  const [sid, def, qty, props] = dagger();
  await db.query('update game.characters set position = $2 where id = $1', [me, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  await db.query(`insert into game.items (id, character_id, container, position, item_def, qty, props) values ($1, $2, 'pack', 90, $3, $4, $5)`, [sid, me, def, qty, JSON.stringify(props)]);
  const join = async (srv: TestServer) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; const { w } = await WsClient.open(srv, o); w!.send('hello', { characterId: me }); await w!.wait(m => m.type === 'welcome', 8000); srv.app.world.actors.get(me)!.gh = { s: 0, end: 'veteran' }; return w!; };
  const w1 = await join(s), W = s.app.world; await w1.wait(m => m.type === 'inv');
  (W as any).die(W.actors.get(me)!, 'a wolf');
  for (let i = 0; i < 100 && (await places(sid))[0] === me; i++) await sleep(50);
  const corpse = (await ground()).find(r => r.o === me)!; assert.deepEqual(await places(sid), [corpse.id], 'the dagger is on the body');
  const onBody = corpse.it.find(g => g[0] === sid)!; assert.equal((onBody[3] as any).maker, 'Corin'); assert.deepEqual((onBody[3] as any).salvage, (props as any).salvage);
  crash(s); w1.close();

  const took = await on().take(await claim(), intent(corpse, sid), b => npcRights(SF, b, { now: 100, diedAt: 60, reach: 1.6, guarded: false, npc: { id: MOTT, outlaw: true, x: b.x + 1, y: b.y } }));
  assert.ok(took.ok && took.crime, JSON.stringify(took)); assert.deepEqual(await places(sid), ['npc:' + MOTT]);

  const s2 = await boot(); await s2.app.living!.save(); crash(s2);   // a restart, and a whole world save of a server that does not know the row
  assert.deepEqual(await places(sid), ['npc:' + MOTT], 'still his, and only his');

  const mine = grave(MOTT); mine.x = corpse.x; mine.y = corpse.y; mine.u = corpse.u;
  const fell = await on().drop(await claim(), { op: id(), npc: MOTT, body: mine }); assert.ok(fell.ok, JSON.stringify(fell));
  assert.deepEqual(await places(sid), [mine.id]); assert.deepEqual((await bodyRow(mine.id)).it, [onBody]);

  await db.query('update game.characters set ghost = false, hp = 40 where id = $1', [me]);
  const s3 = await boot(), w3 = await join(s3); await w3.wait(m => m.type === 'inv');
  const r = [...s3.app.world.remains.values()].find(x => x.id === mine.id)!; assert.ok(r, 'his body came back');
  w3.send('item', { op: 'take', from: r.nid, item: sid });
  for (let i = 0; i < 100 && (await places(sid))[0] !== me; i++) await sleep(50);
  assert.deepEqual(await places(sid), [me], 'the player holds it, and nobody else');
  const back = (await db.query('select item_def, qty, props from game.items where id = $1', [sid])).rows[0];
  assert.deepEqual([back.item_def, back.qty, back.props], [onBody[1], onBody[2], onBody[3]], 'the same dagger: maker, quality, metal, wear, salvage');
  crash(s3); w3.close();
});

test('two NPCs for one item, thirty times: one holder, one receipt', async () => {
  const f = await claim(), C = on();
  for (let k = 0; k < 30; k++) {
    const g = dagger(), b = body([g]); await lay(b);
    const two = ['adv_a' + k, 'adv_b' + k].map(n => intent(b, g[0], n)), got = await Promise.all(two.map(i => C.take(f, i, yes)));
    assert.deepEqual(got.map(r => r.ok).sort(), [false, true], JSON.stringify(got));
    assert.deepEqual(await places(g[0]), ['npc:' + two[got.findIndex(r => r.ok)].npc]);
    assert.equal((await Promise.all(two.map(i => receipts(i.op)))).flat().length, 1);
  }
});

test('an NPC and a player for one item, thirty times: one holder, whoever was first', async t => {
  const f = await claim(), C = on(), s = open[0], won = { npc: 0, player: 0 };
  const ses = await s.app.sessions.create({ user: { id: id() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const me = (await s.app.chars.create(ses.accountId, REALM, creation('Taryn'), null)).character.id as string;
  const rows = async () => (await db.query<ItemRow>('select id, container, slot, position, item_def, qty, props from game.items where character_id = $1 order by id', [me])).rows;
  for (let k = 0; k < 30; k++) {
    const g = dagger(), b = body([g]); await lay(b); const had = await rows(), i = intent(b, g[0], 'adv_c' + k);
    /* the player's own write: the item in its rows and the ground without it, in one transaction */
    const player = async () => { await s.app.chars.saveInventory(me, [...had, { id: g[0], container: 'pack', slot: null, position: 60 + k, item_def: g[1], qty: g[2], props: g[3]! }], undefined, f, async c => {
      await assertFree(c, f, [g[0]]);
      await c.query(`update game.world_state set data = $2::jsonb where realm_id = $1 and key = 'ground'`, [REALM, JSON.stringify({ v: 1, rows: (await c.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0].data.rows.map((r: GroundRow) => ({ ...r, it: r.it.filter(x => x[0] !== g[0]) })) })]);
    }); };
    const npc = async () => { const r = await C.take(f, i, yes); if (!r.ok) throw new Error(r.why); };
    const got = k === 0 ? [...await Promise.allSettled([player()]), ...await Promise.allSettled([npc()])] : k === 1 ? (await Promise.allSettled([npc()])).concat(await Promise.allSettled([player()]) as any).reverse()
      : await Promise.allSettled([player(), sleep(k % 10).then(npc)]);   // one round each way in turn, then together: the NPC starts 0 to 9 ms behind, as the player's write has more to do first
    assert.equal(got.filter(r => r.status === 'fulfilled').length, 1, JSON.stringify(got.map(r => String((r as any).reason))));
    const p = got[0].status === 'fulfilled'; won[p ? 'player' : 'npc']++;
    assert.deepEqual(await places(g[0]), [p ? me : 'npc:adv_c' + k]); assert.equal((await receipts(i.op)).length, p ? 0 : 1);
    if (!p) assert.deepEqual(await rows(), had, 'the loser keeps what it had');
  }
  t.diagnostic('winners: ' + JSON.stringify(won)); assert.ok(won.npc && won.player, 'both sides won some: ' + JSON.stringify(won));
});

test('a failure before the commit moves nothing; the same operation then goes through; a lost answer, a new process and a retry all give the one receipt', async () => {
  const f = await claim(), g = dagger(), b = body([g]), i = intent(b, g[0]); await lay(b);
  await db.query(`create or replace function public.sf_fail_custody() returns trigger language plpgsql as $$ begin raise exception 'injected journal failure'; end $$`);
  const failing = async (fn: () => Promise<unknown>) => {
    await db.query(`create trigger sf_fail_custody before insert on game.econ_journal for each row when (new.op like 'npc_%') execute function public.sf_fail_custody()`);
    try { await assert.rejects(fn(), /injected journal failure/); } finally { await db.query('drop trigger sf_fail_custody on game.econ_journal'); }
  };
  await failing(() => on().take(f, i, yes)); assert.deepEqual(await places(g[0]), [b.id]); assert.deepEqual(await bodyRow(b.id), b);

  /* the COMMIT reaches the database and the connection dies before the answer: the caller is told it is done */
  const d = new pg.Pool({ connectionString: dbUrl, max: 2 }), connect = d.connect.bind(d) as any; let cut = 0;
  (d as any).connect = (cb?: any) => { if (cb) return connect(cb); return connect().then((c: any) => { const q = c.query.bind(c); c.query = (...a: any[]) => a[0] === 'COMMIT' && !cut++ ? q('COMMIT').then(() => { c.query = q; throw new Error('Connection terminated unexpectedly'); }) : q(...a); return c; }); };
  const first = await on(d).take(f, i, yes); await d.end(); assert.equal(cut, 1); assert.ok(first.ok && !first.replayed);
  assert.deepEqual(await places(g[0]), ['npc:' + MOTT]);

  const f2 = await claim(), again = await on().take(f2, i, () => { throw new Error('a replay asks nothing'); });
  assert.deepEqual(again, { ...first, replayed: true }); assert.equal((await receipts(i.op)).length, 1);
  await assert.rejects(on().take(f, { ...i, op: id() }, yes), isFenced, 'the old process may not write');

  const drop = { op: id(), npc: MOTT, body: grave(MOTT) };
  await failing(() => on().drop(f2, drop)); assert.deepEqual(await places(g[0]), ['npc:' + MOTT]); assert.equal(await bodyRow(drop.body.id), undefined, 'no body without it');
  const fell = await new NpcCustody(db as any).drop(f2, drop); assert.ok(fell.ok, 'a held item comes back even with the feature off');
  assert.deepEqual(await on().drop(f2, drop), { ...fell, replayed: true }); assert.deepEqual(await places(g[0]), [drop.body.id]); assert.deepEqual((await bodyRow(drop.body.id)).it, [g]);
  /* both are moves: nothing made, nothing destroyed */
  for (const [op, from, to] of [[i.op, b.id, 'npc:' + MOTT], [drop.op, 'npc:' + MOTT, drop.body.id]]) { const [e] = await receipts(op); assert.deepEqual([e.category, e.gold, e.moves, e.items], [null, 0, {}, [{ sid: g[0], def: 'dagger', qty: 1, from, to }]]); }
});

test('refused, with nothing changed: a reused operation id, a body that has changed, an item that is gone, gold, a pile, an item held twice', async () => {
  const f = await claim(), C = on(), g = dagger(), h = dagger(), gold: GroundItem = [id(), 'gold', 40], b = body([g, h, gold]), pile = body([dagger()], { id: 'pile:' + ++seq, k: 'p', o: undefined }); await lay(b, pile);
  const i = intent(b, g[0], 'adv_r'), no = async (x: typeof i, why: RegExp) => { const was = await stored('ground'), r = await C.take(f, x, yes); assert.ok(!r.ok); assert.match(r.why, why); assert.deepEqual(await stored('ground'), was); };
  await no(intent(b, gold[0]), /gold/); await no(intent(pile, pile.it[0][0]), /not a body/); await no(intent(b, id()), /item is gone/); await no(intent(body([g]), g[0]), /body is gone/);
  assert.ok((await C.take(f, i, yes)).ok);
  await no({ ...i, sid: h[0] }, /used for something else/); await no({ ...i, op: id() }, /item is gone/); await no({ ...i, op: id(), sid: h[0] }, /body has changed/);
  const copy = body([g]); await lay(copy); await no(intent(copy, g[0]), /held twice/);
});

test('a death with one item held twice: the others lie on the body, that one stays held, and the next death says so', async () => {
  const f = await claim(), C = on(), good = dagger(), bad = dagger(), b = body([good, bad]); await lay(b);
  for (const g of [good, bad]) assert.ok((await C.take(f, { op: id(), npc: 'adv_t', body: b.id, sid: g[0], seen: null }, yes)).ok);
  const copy = body([bad]), end = body([], { o: 'adv_t' }), op = id(); await lay(copy);
  const r = await C.drop(f, { op, npc: 'adv_t', body: end }); assert.ok(r.ok); assert.deepEqual(r.items, [good]);
  const row = (await stored('ground')).data.rows.find((x: any) => x.id === end.id); assert.deepEqual(row.it, [good]); assert.deepEqual(row.kp, [good[0]]);
  assert.deepEqual((await C.held(f.realmId)).holds.adv_t, [bad]);
  const again = await C.drop(f, { op, npc: 'adv_t', body: end }); assert.ok(again.ok && again.replayed); assert.deepEqual(again.items, [good]);
  const next = await C.drop(f, { op: id(), npc: 'adv_t', body: body([], { o: 'adv_t' }) }); assert.ok(!next.ok); assert.match(next.why, /held twice/);
});

test('the body\'s protections, asked at the commit; a crime only for the outlaw whose take went through', async () => {
  const b = body([dagger()]), at = (o: Partial<RightsAt> = {}, npc: Partial<RightsAt['npc']> = {}): RightsAt => ({ now: 100, diedAt: 90, reach: 1.6, guarded: false, ...o, npc: { id: MOTT, outlaw: true, x: b.x + 1, y: b.y, ...npc } });
  const R = (o?: Partial<RightsAt>, npc?: Partial<RightsAt['npc']>, row = b) => npcRights(SF, row, at(o, npc)), why = (r: ReturnType<typeof npcRights>) => r.ok ? '' : r.why;
  assert.deepEqual(R(), { ok: true, crime: true }, 'an innocent\'s fresh body: a crime');
  assert.match(why(R({}, { outlaw: false })), /loot rights/); assert.match(why(R({ guarded: true })), /guard/);
  assert.deepEqual(R({ now: 90 + SF.LOOT_RIGHTS }, { outlaw: false }), { ok: true, crime: false }, 'open to all');
  assert.deepEqual(R({ noto: 'murderer' }, { outlaw: false }), { ok: true, crime: false });
  assert.match(why(R({ ownerGreenhand: true, now: 1e6 })), /Greenhand/);
  assert.match(why(R({}, { x: b.x + 9 })), /reach/, 'an approach cut short, or never walked with nobody near'); assert.match(why(R({}, { x: NaN })), /reach/);
  const beast = body([dagger()], { k: 'c', m: 'wolf', o: undefined });
  assert.match(why(R({ killer: 'x', killerGreenhand: true }, {}, beast)), /Greenhand/); assert.deepEqual(R({ killer: MOTT }, {}, beast), { ok: true, crime: false });

  await lay(b); const f = await claim(), was = await stored('ground'), i = intent(b, b.it[0][0], 'adv_p');
  assert.deepEqual(await on().take(f, i, row => npcRights(SF, row, at({ guarded: true }))), { ok: false, why: "under a guard's eyes" });
  assert.deepEqual(await stored('ground'), was); assert.equal((await receipts(i.op)).length, 0);
  const ok = await on().take(f, i, row => npcRights(SF, row, at())); assert.ok(ok.ok && ok.crime && !ok.replayed);
});

test('a ground row captured before a take and written after it: the boot check leaves the one the take gave; a character\'s copy is only reported', async () => {
  const f = await claim(), g = dagger(), b = body([g]); await lay(b); const stale = await stored('ground');
  assert.ok((await on().take(f, intent(b, g[0], 'adv_s'), yes)).ok);
  await db.query(`update game.world_state set data = $2::jsonb where realm_id = $1 and key = 'ground'`, [REALM, JSON.stringify(stale.data)]);
  assert.deepEqual((await places(g[0])).sort(), [b.id, 'npc:adv_s'].sort(), 'both rows show it');
  const r = await on().audit(f); assert.ok(r.ground.includes(g[0])); assert.deepEqual(r.character, []); assert.deepEqual(await places(g[0]), ['npc:adv_s']);
  const who = (await db.query('select id::text from game.characters limit 1')).rows[0].id;
  await db.query(`insert into game.items (id, character_id, container, position, item_def, qty, props) values ($1, $2, 'pack', 200, 'dagger', 1, '{}')`, [g[0], who]);
  assert.deepEqual((await on().audit(f)).character, [g[0]]); assert.equal((await places(g[0])).length, 2, 'left for a person to decide');
});

test('a custody row this server cannot read is refused and never written over', async () => {
  const f = await claim(), g = dagger(), b = body([g]); await lay(b);
  await db.query('update game.world_state set version = 2 where realm_id = $1 and key = $2', [REALM, CUSTODY.key]); const was = await stored(CUSTODY.key);
  await assert.rejects(on().take(f, intent(b, g[0]), yes), /not readable/); await assert.rejects(on().drop(f, { op: id(), npc: MOTT, body: grave(MOTT) }), /not readable/);
  assert.deepEqual(await stored(CUSTODY.key), was); assert.deepEqual(await places(g[0]), [b.id]);
});
