/* The clothing bless deed on the real server and PostgreSQL (docs/design/BLESS_DEED.md): the deed and the piece change together or not at all.
     · a use that was confirmed outlives a crash; one whose write never committed leaves the deed whole and the piece as it was;
     · a player whose line drops while the deed is used, and who sends the same request again, before or after a restart, uses one deed;
     · blessed clothes, worn and carried, are still their owner's after a death and a crash, and no item is in two places;
     · the deed and a blessed piece change hands in a trade; the piece stays blessed for its new owner.
   A crash is the in-process stand-in for kill -9 (tests/server/craft-crash.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import P = require('../../shared/protocol');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer, answered, offerSettled } from './helpers';

const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = []; const dbs = new Set<string>();
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); for (const d of dbs) await a.query(`drop database if exists ${d} with (force)`); await a.end();
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbs.add(s.dbUrl.replace(/^.*\//, '')); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
/* open ground off every protected road */
function wild(s: TestServer) {
  const pop = s.app.world.populations.get(REALM)!;
  for (let r = 4; r < 400; r += 2) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, 1000 + Math.cos(a) * r, 1000 + Math.sin(a) * r, 2); if (q && !pop.prot(q.x, q.y)) return q; }
  throw new Error('no open ground');
}
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'bd-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Bless'))); assert.equal(made.status, 201, made.text);
  await srv.db.query('update game.characters set position = $2 where id = $1', [made.json.character.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, id: made.json.character.id as string };
}
async function join(srv: TestServer, c: Client, id: string) {
  const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); const wel = await w!.wait(m => m.type === 'welcome', 8000);
  const a = (srv.app.world as any).actors.get(id); a.gh = { s: 0, end: 'veteran' }; a.peaceAt = srv.app.world.now - 30;
  return Object.assign(w!, { nid: wel.p.you.nid as number });
}
/* the character with exactly these things in the pack, a plain cloak on, written to the database */
async function kit(srv: TestServer, id: string, defs: string[]) {
  const W = srv.app.world as any, SF = W.SF, a = W.actors.get(id); for (const s of Object.keys(a.ch.equip)) a.ch.equip[s] = null;
  a.ch.pack.items = defs.map(d => SF.newItem(d, 1)); a.ch.equip.cloak = SF.newItem('cloak', 1); W.inventoryChanged(a, true, true); await settle(srv); await sleep(150); await settle(srv);
  return { a, of: (d: string, n = 0) => a.ch.pack.items.filter((i: any) => i.id === d)[n], cloak: a.ch.equip.cloak };
}
type Row = { sid: string; def: string; container: string; props: any };
const rows = async (s: TestServer, id: string): Promise<Row[]> => (await s.db.query('select id::text as sid, item_def as def, container, props from game.items where character_id = $1', [id])).rows;
const uses = async (s: TestServer, id: string) => (await s.db.query(`select items, detail from game.econ_log where actor = $1 and op = 'item.bless'`, [id])).rows;
const n = (r: Row[], def: string) => r.filter(x => x.def === def).length;
const blessed = (r: Row[]) => r.filter(x => x.props && x.props.blessed === true).map(x => x.sid).sort();
async function ground(s: TestServer): Promise<string[]> { const r = (await s.db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? r.data.rows.flatMap((x: any) => x.it.map((i: any) => i[0])) : []; }
const sendAs = (w: WsClient, p: object, id: string) => w.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'item', id, p }));

test('a confirmed blessing outlives a crash; one that never committed leaves the deed and the piece as they were', async () => {
  const a = await boot(), Q = await player(a, wild(a)), w = await join(a, Q.c, Q.id), k = await kit(a, Q.id, ['bless_deed', 'bless_deed', 'robe']), robe = k.of('robe').sid, cloak = k.cloak.sid;
  assert.equal(await answered(w, 'item', { op: 'bless', item: k.of('bless_deed').sid, into: cloak }), null);
  const chars = (a.app.gateway as any).chars, real = chars.saveInventory; let held = 0; const drop: (() => void)[] = [];
  chars.saveInventory = () => { held++; return new Promise((_r, no) => drop.push(() => no(new Error('killed before the commit')))); };
  const id = w.send('item', { op: 'bless', item: k.of('bless_deed').sid, into: robe }); await w.wait(m => m.type === 'combat' && m.p.k === 'bless' && /Robe/.test(m.p.msg)); await sleep(200);
  assert.equal(held, 1, 'the write is under way'); assert.ok(!w.msgs.some(m => m.id === id && m.p.k === 'saved'), 'and not confirmed');
  crash(a); chars.saveInventory = real; drop.forEach(f => f()); w.close(); await sleep(200);
  const b = await boot(a.dbUrl), w2 = await join(b, Q.c, Q.id), r = await rows(b, Q.id);
  assert.deepEqual([n(r, 'bless_deed'), blessed(r)], [1, [cloak]], 'the first use holds, the second never happened');
  const ch = (b.app.world as any).actors.get(Q.id).ch; assert.equal(ch.equip.cloak.blessed, true, 'played, not quarantined'); assert.equal((await uses(b, Q.id)).length, 1);
  assert.equal(await answered(w2, 'item', { op: 'bless', item: ch.pack.items.find((i: any) => i.id === 'bless_deed').sid, into: robe }), null, 'and the deed still works');
  const r2 = await rows(b, Q.id); assert.deepEqual([n(r2, 'bless_deed'), blessed(r2)], [0, [cloak, robe].sort()]); assert.deepEqual((await uses(b, Q.id)).map(x => x.detail.blessed).sort(), [cloak, robe].sort());
  w2.close(); crash(b);
});

test('the line drops while the deed is used: the same request again, at once and after a restart, uses one deed', async () => {
  const a = await boot(), Q = await player(a, wild(a)), w = await join(a, Q.c, Q.id), k = await kit(a, Q.id, ['bless_deed', 'bless_deed', 'robe']), key = crypto.randomUUID(), robe = k.of('robe').sid;
  const p = { op: 'bless', item: k.of('bless_deed').sid, into: robe }; sendAs(w, p, key); w.close(); await sleep(500); await settle(a);
  const saved = (x: WsClient) => x.wait(m => m.id === key && m.type === 'combat' && ['saved', 'refused'].includes(m.p.k), 15000);
  const w1 = await join(a, Q.c, Q.id); sendAs(w1, p, key); const one = await saved(w1); assert.equal(one.p.k, 'saved', JSON.stringify(one.p)); await settle(a);
  let r = await rows(a, Q.id); assert.deepEqual([n(r, 'bless_deed'), blessed(r)], [1, [robe]]);
  crash(a); w1.close(); await sleep(100); const b = await boot(a.dbUrl), w2 = await join(b, Q.c, Q.id); await sleep(200); sendAs(w2, p, key); const two = await saved(w2); assert.equal(two.p.k, 'saved', JSON.stringify(two.p)); assert.equal(two.p.replay, true);
  r = await rows(b, Q.id); assert.deepEqual([n(r, 'bless_deed'), blessed(r), (await uses(b, Q.id)).length], [1, [robe], 1]); w2.close(); crash(b);
});

test('death: blessed clothes stay worn and carried through a crash, the rest lies on the body, nothing is in two places', async () => {
  const a = await boot(), Q = await player(a, wild(a)), w = await join(a, Q.c, Q.id), k = await kit(a, Q.id, ['bless_deed', 'bless_deed', 'bless_deed', 'robe', 'dagger']), robe = k.of('robe').sid, cloak = k.cloak.sid;
  for (const into of [robe, cloak]) assert.equal(await answered(w, 'item', { op: 'bless', item: k.of('bless_deed').sid, into }), null);
  const left = [k.of('bless_deed').sid, k.of('dagger').sid].sort(); (a.app.world as any).die(k.a, 'a test'); await settle(a); await a.app.living!.save(); crash(a); w.close();
  const b = await boot(a.dbUrl), w2 = await join(b, Q.c, Q.id), ch = (b.app.world as any).actors.get(Q.id).ch, r = await rows(b, Q.id), g = await ground(b);
  assert.deepEqual(blessed(r), [cloak, robe].sort()); assert.equal(ch.equip.cloak.sid, cloak, 'still worn'); assert.ok(ch.pack.items.some((i: any) => i.sid === robe), 'still carried');
  assert.deepEqual(g.filter(x => left.includes(x)).sort(), left, 'the unused deed and the dagger lie on the body'); assert.ok(!r.some(x => g.includes(x.sid)), 'no item in two places'); assert.equal(new Set(g).size, g.length);
  w2.close(); crash(b);
});

test('a trade: the deed and a blessed piece change hands, and the piece stays blessed for its new owner', async () => {
  const s = await boot(), at = wild(s), A = await player(s, at), B = await player(s, at), wa = await join(s, A.c, A.id), wb = await join(s, B.c, B.id);
  const k = await kit(s, A.id, ['bless_deed', 'bless_deed', 'robe']), kb = await kit(s, B.id, ['shirt']), robe = k.of('robe').sid;
  assert.equal(await answered(wa, 'item', { op: 'bless', item: k.of('bless_deed').sid, into: robe }), null); const deed = k.of('bless_deed').sid;
  wa.send('trade', { op: 'open', nid: wb.nid }); const id = (await wa.wait(m => m.type === 'trade' && m.p.k === 'open', 8000)).p.id;
  for (const item of [deed, robe]) wa.send('trade', { op: 'add', id, item, qty: 1 }); const rev = await offerSettled(s, wa, wb, id, t => t.a.items.length === 2);
  wa.send('trade', { op: 'accept', id, rev }); await wb.wait(m => m.type === 'trade' && m.p.k === 'state' && m.p.theirs.ok === true, 8000); wb.send('trade', { op: 'accept', id, rev });
  await wb.wait(m => m.type === 'combat' && m.p.k === 'saved' && m.p.what === 'trade', 15000);
  const ra = await rows(s, A.id), rb = await rows(s, B.id); assert.ok(!ra.some(x => [deed, robe].includes(x.sid))); assert.deepEqual([n(rb, 'bless_deed'), blessed(rb)], [1, [robe]]);
  assert.equal(await answered(wb, 'item', { op: 'bless', item: deed, into: kb.of('shirt').sid }), null, 'and the new owner uses the deed'); assert.equal(blessed(await rows(s, B.id)).length, 2);
  wa.close(); wb.close(); crash(s);
});
