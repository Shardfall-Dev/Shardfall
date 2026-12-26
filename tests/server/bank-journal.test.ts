/* QA v0.311 P2 (docs/qa/2026-12-15-v0311, bank.cjs): the economy journal of a bank counter matches what was saved, over the real
   gateway and database. Before the fix World.counter read the moved stack AFTER the move: a part withdrawn was journaled as the
   remainder left behind, and a stack that merged away (the last unit out, one unit back onto a bank stack) was not journaled at all
   (6 of the probe's 16 operations wrong; the items themselves were always right).
     · the probe's 16 operations (bandages, then gold: deposit, part out, the rest out, deposit, one out, one back in, one out twice):
       every row records exactly the units the saved rows moved, under the source stack's id, with `into` the id of the saved stack
       that now holds them; net gold of every bank row is zero and the supply audit balances;
     · deposit all gold and deposit a worn item are journaled the same way;
     · a refused move (nothing, too many, too heavy) leaves no row and no change;
     · a move whose write fails is journaled once, by the retry; the same retry key sent again (also after a restart) is answered
       from the journal and never recorded twice. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import P = require('../../shared/protocol');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { auditSupply } from '../../server/src/world/ledger';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', ODILE = 'Odile, banker';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
const shut = async (s: TestServer) => { open.splice(open.indexOf(s), 1); await s.close(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'bank-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(ODILE);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const sendAs = (w: WsClient, type: string, p: object, id: string) => { w.send(type, p, JSON.stringify({ v: P.PROTOCOL_VERSION, type, id, p })); return id; };
const keeperOf = (w: WsClient, name: string) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === name, 5000);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
/* the saved rows of one item def: per container (pack, bank, worn) and per item id */
async function saved(db: pg.Pool, id: string, def: string) {
  const r = (await db.query(`select id::text as sid, container, qty from game.items where character_id = $1 and item_def = $2`, [id, def])).rows;
  const by: Record<string, number> = {}; const sids = new Map<string, { container: string; qty: number }>();
  for (const x of r) { by[x.container] = (by[x.container] || 0) + Number(x.qty); sids.set(x.sid, { container: x.container, qty: Number(x.qty) }); }
  return { by, sids };
}
const rowsOf = async (db: pg.Pool, actor: string) => (await db.query(`select * from game.econ_log where actor = $1 order by seq`, [actor])).rows;

let srv: TestServer;
before(async () => { srv = await boot(); });

test('the probe\'s 16 bank operations: each row records what the saved rows moved, from which stack and into which', async () => {
  const p = await player(srv, 'Meadow'); const w = await join(srv, p.c, p.ch.id); const at = (await keeperOf(w, ODILE)).p.nid;
  const ch = srv.app.world.actors.get(p.ch.id)!.ch;
  let checked = 0;
  for (const [def, part] of [['bandage', 9], ['gold', 90]] as [string, number][]) {
    for (const action of ['deposit', part, 'all', 'deposit', 1, 'deposit', 1, 1] as (string | number)[]) {
      const op = action === 'deposit' ? 'deposit' : 'withdraw', qty = typeof action === 'number' ? action : undefined;
      const from = op === 'deposit' ? 'pack' : 'bank', to = op === 'deposit' ? 'bank' : 'pack';
      const item = ch[from].items.find((i: any) => i.id === def); assert.ok(item, `${def}: a stack in the ${from}`);
      const amount = qty ?? item.qty, before = await saved(srv.db, p.ch.id, def), n0 = (await rowsOf(srv.db, p.ch.id)).length;
      const rid = w.send('counter', { op, at, item: item.sid, qty }); await answer(w, rid, 'saved'); await settle(srv);
      const now = await saved(srv.db, p.ch.id, def), rows = await rowsOf(srv.db, p.ch.id), row = rows[rows.length - 1];
      const tag = `${op} ${qty ?? 'all'} ${def}`;
      assert.equal(rows.length, n0 + 1, tag + ': one row');
      assert.equal(row.op, 'counter.' + op, tag);
      assert.equal((now.by[to] || 0) - (before.by[to] || 0), amount, tag + ': saved into ' + to);
      assert.equal((before.by[from] || 0) - (now.by[from] || 0), amount, tag + ': saved out of ' + from);
      const its = (row.items as any[]).filter(i => i.def === def);
      assert.equal(its.length, 1, tag + ': one journal item ' + JSON.stringify(row.items));
      const m = its[0];
      assert.equal(m.qty, amount, tag + ': the journal records what moved');
      assert.equal(m.sid, item.sid, tag + ': under the source stack\'s id');
      assert.equal(m.from, from, tag); assert.equal(m.to, to, tag);
      assert.ok(typeof m.into === 'string' && now.sids.get(m.into)?.container === to, tag + ': into names the saved stack that holds them ' + JSON.stringify(m));
      assert.equal(Number(row.gold), 0, tag + ': the bank moves gold within the character');
      checked++;
    }
  }
  assert.equal(checked, 16);
  await settle(srv); await srv.app.living!.save(); await settle(srv);
  const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  w.close(); await sleep(300);
});

test('restock (docs/design/GEAR_SETS.md): each kind taken is journaled with what moved, and a press that moves nothing leaves no row', async () => {
  const p = await player(srv, 'Stock'); const w = await join(srv, p.c, p.ch.id); const at = (await keeperOf(w, ODILE)).p.nid;
  const ch = srv.app.world.actors.get(p.ch.id)!.ch, item = ch.pack.items.find((i: any) => i.id === 'bandage'), all = item.qty; assert.ok(all > 4);
  await answer(w, w.send('counter', { op: 'deposit', at, item: item.sid }), 'saved'); await settle(srv);
  const before = await saved(srv.db, p.ch.id, 'bandage'), n0 = (await rowsOf(srv.db, p.ch.id)).length;
  await answer(w, w.send('counter', { op: 'restock', at, stock: [['bandage', 4], ['arrow', 10]] }), 'saved'); await settle(srv);
  const now = await saved(srv.db, p.ch.id, 'bandage'), rows = await rowsOf(srv.db, p.ch.id), row = rows[rows.length - 1];
  assert.deepEqual([before.by, now.by], [{ bank: all }, { bank: all - 4, pack: 4 }]); assert.equal(rows.length, n0 + 1); assert.equal(row.op, 'counter.restock');
  assert.deepEqual((row.items as any[]).map(i => [i.def, i.qty, i.from, i.to]), [['bandage', 4, 'bank', 'pack']]); assert.equal(now.sids.get(row.items[0].into)?.container, 'pack');
  await answer(w, w.send('counter', { op: 'restock', at, stock: [['bandage', 4]] }), 'saved'); await settle(srv);
  assert.equal((await rowsOf(srv.db, p.ch.id)).length, n0 + 1, 'already stocked: no row');
  await srv.app.living!.save(); await settle(srv); const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0); assert.equal(a.holdersOffCount, 0);
  w.close(); await sleep(300);
});

test('deposit all gold and deposit a worn item are journaled with what moved; refused moves leave no row and no change', async () => {
  const p = await player(srv, 'Wren'); const w = await join(srv, p.c, p.ch.id); const at = (await keeperOf(w, ODILE)).p.nid;
  const ch = srv.app.world.actors.get(p.ch.id)!.ch;
  const g0 = await saved(srv.db, p.ch.id, 'gold'), pack0 = g0.by.pack || 0; assert.ok(pack0 > 0, 'a new character carries gold');
  const dg = w.send('counter', { op: 'depositgold', at }); await answer(w, dg, 'saved'); await settle(srv);
  let rows = await rowsOf(srv.db, p.ch.id); let row = rows[rows.length - 1];
  const gm = (row.items as any[]).filter(i => i.def === 'gold');
  assert.equal(gm.reduce((z, i) => z + i.qty, 0), pack0, 'deposit all gold: the journal records every coin moved ' + JSON.stringify(row.items));
  const g1 = await saved(srv.db, p.ch.id, 'gold'); assert.equal(g1.by.bank || 0, (g0.by.bank || 0) + pack0); assert.equal(Number(row.gold), 0);
  assert.ok(gm.every(i => g1.sids.get(i.into)?.container === 'bank'), 'into names the saved bank stack');
  const slot = Object.keys(ch.equip).find(s => ch.equip[s] && ch.equip[s].sid);
  if (slot) {
    const worn = ch.equip[slot]; const dw = w.send('counter', { op: 'depositworn', at, slot }); await answer(w, dw, 'saved'); await settle(srv);
    rows = await rowsOf(srv.db, p.ch.id); row = rows[rows.length - 1];
    assert.deepEqual((row.items as any[]).map(i => [i.sid, i.def, i.qty, i.from, i.to, i.into]), [[worn.sid, worn.id, 1, 'worn', 'bank', worn.sid]], 'the worn item is journaled');
  }
  // refused: nothing to take, more than the stack, an amount that is not a whole number, too heavy to carry
  const n0 = (await rowsOf(srv.db, p.ch.id)).length, before = await saved(srv.db, p.ch.id, 'gold');
  const gold = ch.bank.items.find((i: any) => i.id === 'gold');
  for (const bad of [{ item: 'no-such-item' }, { item: gold.sid, qty: gold.qty + 1 }, { item: gold.sid, qty: 0 }]) {
    const rid = w.send('counter', Object.assign({ op: 'withdraw', at }, bad)); await w.wait(m => m.id === rid, 8000);
  }
  // too heavy: a bank stack of iron far beyond the character's strength
  const heavy = (srv.app.world as any).SF.newItem('ironbar', 5000); ch.bank.items.push(heavy); srv.app.world.inventoryChanged(srv.app.world.actors.get(p.ch.id)!, true); await settle(srv);
  const n1 = (await rowsOf(srv.db, p.ch.id)).length;
  const hv = w.send('counter', { op: 'withdraw', at, item: heavy.sid }); const ans = await w.wait(m => m.id === hv, 8000);
  assert.ok(ans.type === 'error' || /heavy/i.test(JSON.stringify(ans.p)), 'too heavy is refused ' + JSON.stringify(ans));
  await settle(srv);
  assert.equal((await rowsOf(srv.db, p.ch.id)).length, n1, 'a refused move leaves no row'); assert.ok(n1 >= n0);
  assert.deepEqual((await saved(srv.db, p.ch.id, 'gold')).by, before.by, 'and moves nothing');
  w.close(); await sleep(300);
});

test('a bank move whose write fails is journaled once by the retry; the same key again, also after a restart, is never recorded twice', async () => {
  const p = await player(srv, 'Retry'); let w = await join(srv, p.c, p.ch.id); let at = (await keeperOf(w, ODILE)).p.nid;
  const ch = () => srv.app.world.actors.get(p.ch.id)!.ch;
  const dep = w.send('counter', { op: 'depositgold', at }); await answer(w, dep, 'saved'); await settle(srv);
  const gold = ch().bank.items.find((i: any) => i.id === 'gold'), part = Math.max(1, Math.floor(gold.qty / 3));
  await srv.db.query(`create or replace function public.sf_fail_bank() returns trigger language plpgsql as $$ begin raise exception 'injected items write failure'; end $$`);
  await srv.db.query(`create trigger sf_fail_bank before insert or update on game.items for each row execute function public.sf_fail_bank()`);
  const key = 'wd-' + crypto.randomUUID(), n0 = (await rowsOf(srv.db, p.ch.id)).length;
  sendAs(w, 'counter', { op: 'withdraw', at, item: gold.sid, qty: part }, key); await answer(w, key, 'unsaved');
  assert.equal((await rowsOf(srv.db, p.ch.id)).length, n0, 'the failed write left no row');
  await srv.db.query(`drop trigger sf_fail_bank on game.items`);
  await answer(w, key, 'saved'); await settle(srv);
  let rows = await rowsOf(srv.db, p.ch.id); assert.equal(rows.length, n0 + 1, 'written once by the retry');
  const m = (rows[rows.length - 1].items as any[]).find(i => i.def === 'gold'); assert.equal(m.qty, part, 'the retried row records the part'); assert.equal(m.sid, gold.sid);
  const g1 = await saved(srv.db, p.ch.id, 'gold'); assert.equal(g1.sids.get(m.into)?.container, 'pack');
  w.msgs.length = 0;   // wait() reads every message kept: forget the first answer to this key
  sendAs(w, 'counter', { op: 'withdraw', at, item: gold.sid, qty: part }, key); const rep = await answer(w, key, 'saved'); assert.equal(rep.p.replay, true, 'the same key is answered, not applied');
  await sleep(300); await settle(srv);
  assert.equal((await rowsOf(srv.db, p.ch.id)).length, n0 + 1, 'not recorded twice'); assert.deepEqual((await saved(srv.db, p.ch.id, 'gold')).by, g1.by, 'not moved twice');
  w.close(); await sleep(200);
  const url = srv.dbUrl; await shut(srv); srv = await boot(url);
  w = await join(srv, p.c, p.ch.id); at = (await keeperOf(w, ODILE)).p.nid;
  sendAs(w, 'counter', { op: 'withdraw', at, item: gold.sid, qty: part }, key); const rep2 = await answer(w, key, 'saved'); assert.equal(rep2.p.replay, true, 'after a restart too');
  await sleep(300); await settle(srv);
  rows = await rowsOf(srv.db, p.ch.id); assert.equal(rows.length, n0 + 1, 'still one row after the restart'); assert.deepEqual((await saved(srv.db, p.ch.id, 'gold')).by, g1.by);
  await srv.app.living!.save(); await settle(srv);
  const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  w.close(); await sleep(300);
});
