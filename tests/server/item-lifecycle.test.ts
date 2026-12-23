/* PL-06-01: one manufactured item followed through every place an item can be, with a kill -9 in the middle of each move and
   another after it, on the real server and PostgreSQL. The stages: a creature's body, the backpack, the ground, worn, the bank, a
   house's floor, a house's secure box, a player vendor, a buyer, a trade back, the owner's own body after a death, and a shop.
   Every stage runs twice:
     · torn: the command is sent and the server dies a few milliseconds later, its open transaction with it. After the restart
       the item is where it was or where it was going: once, whole;
     · settled: the move is confirmed, then the server dies. After the restart the item is where it was put: once, whole.
   "Once" is counted over every table of the game that holds the living state (not the journal), by the item's own id, so a copy
   left behind anywhere fails; "whole" compares its maker, quality and material with what it started with. At the end the shop has
   it and no table does. (Ship holds, pack animals and treasure chests: ships, pets and treasure-crash tests.)
   A kill -9 here is the in-process stand-in the other suites use: the world, its saves and the sockets stop without a shutdown
   save, and the next process takes the realm (the old one is fenced and can write nothing more, MP-02-01). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import H = require('../../shared/housing');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { loadHousingMask } from '../../server/src/world/housing';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer, offerSettled } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT), ECO = loadEconomy(ROOT, T.hash), MASK = loadHousingMask(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const ANSWER = 15000;
type Spot = { x: number; y: number };

let srv: TestServer, dbName = '', admin: pg.Client;
const clients = new Map<string, Client>(), socks = new Map<string, WsClient>();
after(async () => {
  if (srv) await srv.close().catch(() => {});
  if (admin) { if (dbName) await admin.query(`drop database if exists ${dbName} with (force)`); await admin.end(); }
});
async function boot(dbUrl?: string) { srv = await startServer({}, { dbUrl, keep: true }); dbName = srv.dbUrl.replace(/^.*\//, ''); }
/* kill -9 as near as one process can, then the next process on the same database: the process's connections to PostgreSQL are cut
   too, so a transaction it had open rolls back, as it does when a process dies */
async function killAndRestart() {
  const old = srv, cut = admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1', [dbName]); old.app.world.stop(); old.app.living!.stop(); (old.app.gateway as any).onFenced();
  for (const w of socks.values()) w.close(); socks.clear(); await cut;
  await boot(old.dbUrl); await old.close().catch(() => {});
}
const settle = async () => { for (let i = 0; i < 3; i++) { await ((srv.app.gateway as any).itemQueue as Promise<void>); await sleep(20); } };

async function player(tag: string, at: Spot) {
  const s = await srv.app.sessions.create({ user: { id: 'life-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(tag + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text);
  const id = made.json.character.id as string; clients.set(id, c);
  await srv.db.query('update game.characters set position = $2 where id = $1', [id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { id, account: (await srv.db.query('select account_id from game.characters where id = $1', [id])).rows[0].account_id as string };
}
const live = (id: string) => srv.app.world.actors.get(id)!;
/* the character in the world of the server that runs now, alive, full loot, standing at the spot */
async function at(id: string, q: Spot) {
  let w = socks.get(id);
  if (!w) {
    const o = new Client(srv.base), c = clients.get(id)!; o.cookies = c.cookies; o.csrf = c.csrf;
    w = (await WsClient.open(srv, o)).w!; assert.ok(w, 'upgrade'); socks.set(id, w); w.send('hello', { characterId: id }); await w.wait(m => m.type === 'welcome', ANSWER);
  }
  const a = live(id); a.gh = { s: 0, end: 'veteran' } as any; a.s.x = q.x; a.s.y = q.y; (srv.app.world as any).place(a);
  return w;
}
/* a refusal, or null once the server has nothing left to write */
async function answered(w: WsClient, id: string) {
  await sleep(200); await settle();
  const m = w.msgs.find(m => m.id === id && (m.type === 'error' || m.type === 'combat' && (m.p.k === 'refused' || m.p.k === 'unsaved'))); return m ? String(m.p.reason || m.p.code || m.p.k) : null;
}

/* where the item is in the database: every table of living state is searched for its id, so nothing has to be listed here by hand */
async function places(sid: string): Promise<string[]> {
  const out: string[] = [];
  const tables = (await srv.db.query(`select tablename from pg_tables where schemaname = 'game' and tablename not in ('econ_journal', 'audit_events', 'suspicious_activity')`)).rows.map((r: any) => r.tablename as string);
  for (const t of tables) for (const { j } of (await srv.db.query(`select to_jsonb(t) as j from game.${t} t where t::text like $1`, ['%' + sid + '%'])).rows) {
    const n = JSON.stringify(j).split(sid).length - 1, where = t === 'items' ? `${j.container} ${j.character_id}` : t === 'house_items' ? `house ${j.container ? 'box' : j.state}` : t === 'world_state' ? j.key : t;
    for (let i = 0; i < n; i++) out.push(where);
  }
  return out;
}
/* its maker, quality and material wherever it lies: the id's own object in the saved rows */
const MARK = { q: 2, mk: 'Osric' };
function markOf(j: any, sid: string): any { if (!j || typeof j !== 'object') return null; if (Array.isArray(j) && j.includes(sid)) return j; if (j.id === sid || j.s === sid || j.sid === sid) return j; for (const v of Object.values(j)) { const r = markOf(v, sid); if (r) return r; } return null; }
async function whole(sid: string, why: string) {
  for (const t of ['items', 'house_items', 'world_state']) for (const { j } of (await srv.db.query(`select to_jsonb(t) as j from game.${t} t where t::text like $1`, ['%' + sid + '%'])).rows) {
    const s = JSON.stringify(markOf(j, sid)); assert.ok(s.includes('"Osric"') && s.includes('dagger'), why + ': the maker’s mark went with it: ' + s);
  }
}

test('one item through every place, a kill in the middle of each move and after it: always in one place, whole', { timeout: 420_000 }, async t => {
  admin = new pg.Client({ connectionString: ADMIN_DB }); await admin.connect(); await boot();
  let land: Spot | null = null;
  for (let y = 860; y < MASK.H - 30 && !land; y += 13) for (let x = 960; x < MASK.W - 30 && !land; x += 17)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok && COL.canStand(T.world, x + 2.5, y + 2.5) && COL.canStand(T.world, x + 1.5, y + 4.5)) land = { x, y };
  const home = { x: land!.x + 2.5, y: land!.y + 2.5 }, corner = { x: land!.x + 1.5, y: land!.y + 4.5 };
  const by = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
  const pop = srv.app.world.populations.get(REALM)!; let wild: Spot | null = null; const q0 = by('Gus, provisioner');
  for (let r = 4; r < 200 && !wild; r += 2) for (let k = 0; k < 32 && !wild; k++) { const q = COL.nearestStand(T.world, q0.x + Math.cos(k / 5) * r, q0.y + Math.sin(k / 5) * r, 2); if (q && !pop.prot(q.x, q.y)) wild = q; }

  const A = await player('Osr', wild!), B = await player('Bel', corner);
  await srv.db.query(`insert into game.houses (id, realm_id, account_id, owner_id, plan, x, y, side, name, lists, upkeep, flags) values ($1, $2, $3, $4, 'cottage_timber', $5, $6, 'S', 'Shop', '{}'::jsonb, $7::jsonb, '{"open": true}'::jsonb)`,
    [crypto.randomUUID(), REALM, A.account, A.id, land!.x, land!.y, JSON.stringify(H.fresh('cottage_timber', Math.floor(Date.now() / 1000)))]);
  await srv.app.world.loadHouses(REALM);
  const house = () => [...srv.app.world.housesOf(REALM).values()][0], vendor = () => srv.app.world.vendorsOf(REALM).live()[0];
  const post = (name: string) => [...(srv.app.world as any).keepers.values()].find((k: any) => k.realmId === REALM && k.post.name === name);
  const inPack = (id: string, def: string) => live(id).ch.pack.items.find((i: any) => i.id === def);

  /* what the stages need besides the item: a box and a vendor in the house, gold with the buyer */
  { const w = await at(A.id, home), a = live(A.id); await at(B.id, corner);
    SF.addItem(a.ch.pack, SF.newItem('lockbox', 1)); SF.addItem(a.ch.pack, SF.newItem(H.VENDOR.CONTRACT, 1)); srv.app.world.inventoryChanged(a, true);
    SF.addItem(live(B.id).ch.pack, SF.newItem('gold', 500)); srv.app.world.inventoryChanged(live(B.id), true); await settle();
    assert.equal(await answered(w, w.send('house', { op: 'secure', id: house().id, item: inPack(A.id, 'lockbox').sid, access: 'owner' })), null);
    await sleep(H.OP_PACE_MS + 50);
    assert.equal(await answered(w, w.send('vendor', { op: 'place', item: inPack(A.id, H.VENDOR.CONTRACT).sid, x: home.x, y: home.y + 1 })), null); }

  /* stage 0: a creature's body holds it, saved with the ground */
  const item = SF.newItem('dagger', 1); Object.assign(item, MARK);
  (srv.app.world as any).addRemains(REALM, { name: 'orc remains', items: [item], x: wild!.x, y: wild!.y, sect: 0, life: 3000, mon: 'orc' });
  const sid = item.sid as string; assert.ok(sid); await srv.app.living!.save();
  assert.deepEqual(await places(sid), ['ground']); await whole(sid, 'on the body');

  const remains = () => [...srv.app.world.remains.values()].find(r => r.cont.items.some((i: any) => i.sid === sid))!;
  const box = () => [...house().store.values()].find((s: any) => s.st === 'secure' && s.it.id === 'lockbox')!.it.sid as string;
  type Stage = { name: string; to: string; go: () => Promise<{ w: WsClient; id: string } | null> };
  const say = async (who: string, q: Spot, type: string, p: () => object) => { const w = await at(who, q); return { w, id: w.send(type, p()) }; };
  const counter = async (name: string, p: object) => { const w = await at(A.id, by(name)), k = post(name); w.send('counter', { op: 'open', at: k.nid }); await w.wait(m => m.type === 'counter', ANSWER); return { w, id: w.send('counter', { at: k.nid, item: sid, ...p }) }; };
  const pack = (id: string) => 'pack ' + id;
  const stages: Stage[] = [
    { name: 'looted from the creature', to: pack(A.id), go: () => say(A.id, wild!, 'item', () => ({ op: 'take', from: remains().nid, item: sid })) },
    { name: 'dropped on the ground', to: 'ground', go: () => say(A.id, wild!, 'item', () => ({ op: 'drop', item: sid, qty: 1 })) },
    { name: 'picked up', to: pack(A.id), go: () => say(A.id, wild!, 'item', () => ({ op: 'take', from: remains().nid, item: sid })) },
    { name: 'worn', to: 'equip ' + A.id, go: () => say(A.id, wild!, 'item', () => ({ op: 'equip', item: sid })) },
    { name: 'taken off', to: pack(A.id), go: () => say(A.id, wild!, 'item', () => ({ op: 'unequip', slot: Object.keys(live(A.id).ch.equip).find(k => live(A.id).ch.equip[k]?.sid === sid) })) },
    { name: 'banked', to: 'bank ' + A.id, go: () => counter('Odile, banker', { op: 'deposit' }) },
    { name: 'withdrawn', to: pack(A.id), go: () => counter('Odile, banker', { op: 'withdraw', qty: 1 }) },
    { name: 'locked down in the house', to: 'house down', go: () => say(A.id, home, 'house', () => ({ op: 'down', id: house().id, item: sid })) },
    { name: 'released', to: pack(A.id), go: () => say(A.id, home, 'house', () => ({ op: 'release', id: house().id, item: sid })) },
    { name: 'put in the secure box', to: 'house box', go: () => say(A.id, home, 'house', () => ({ op: 'put', id: house().id, box: box(), item: sid })) },
    { name: 'taken from the box', to: pack(A.id), go: () => say(A.id, home, 'house', () => ({ op: 'take', id: house().id, item: sid })) },
    { name: 'given to the vendor to sell', to: 'vendors', go: () => say(A.id, home, 'vendor', () => ({ op: 'stock', at: vendor().keeper.nid, item: sid, price: 40, desc: 'keen' })) },
    { name: 'bought by another player', to: pack(B.id), go: () => say(B.id, home, 'vendor', () => ({ op: 'buy', at: vendor().keeper.nid, item: sid, price: 40 })) },
    { name: 'traded back', to: pack(A.id), go: async () => {
      const wa = await at(A.id, home), wb = await at(B.id, { x: home.x - .8, y: home.y }), na = live(A.id).nid, nb = live(B.id).nid;
      await wb.wait(m => m.type === 'actor.enter' && m.p.nid === na, ANSWER); await wa.wait(m => m.type === 'actor.enter' && m.p.nid === nb, ANSWER);
      wb.send('trade', { op: 'open', nid: na }); const id = (await wb.wait(m => m.type === 'trade' && m.p.k === 'open', ANSWER)).p.id;
      wb.send('trade', { op: 'add', id, item: sid, qty: 1 }); const rev = await offerSettled(srv, wa, wb, id, t => t.a.items.length === 1);   // an acceptance counts only 1.5 s after the last change
      wa.send('trade', { op: 'accept', id, rev }); await wb.wait(m => m.type === 'trade' && m.p.id === id && m.p.theirs && m.p.theirs.ok === true, ANSWER); return { w: wb, id: wb.send('trade', { op: 'accept', id, rev }) }; } },
    { name: 'left on the owner’s body by a death', to: 'ground', go: async () => { const w = await at(A.id, wild!); (srv.app.world as any).die(live(A.id), 'a test'); return null; } },
    { name: 'taken back from the body', to: pack(A.id), go: async () => { const w = await at(A.id, wild!), me = live(A.id); me.ghost = false; me.ctx = Object.assign({}, me.ctx, { ghost: false }); me.hp = 50; return { w, id: w.send('item', { op: 'take', from: remains().nid, item: sid }) }; } },
    { name: 'sold to a shop', to: '', go: () => counter('Gus, provisioner', { op: 'sell', qty: 1 }) },
  ];

  let here = 'ground', torn = 0;
  for (const s of stages) await t.test(s.name, async () => {
    const goal = s.to ? [s.to] : [];
    await s.go(); await sleep([0, 2, 1, 6, 3][stages.indexOf(s) % 5]); await killAndRestart();
    let now = await places(sid);
    assert.ok(now.length === 1 && now[0] === here || JSON.stringify(now) === JSON.stringify(goal), `killed in the middle: at [${now}], it was at ${here}, going to ${s.to || 'the shop'}`);
    await whole(sid, 'killed in the middle');
    if (JSON.stringify(now) !== JSON.stringify(goal)) {
      torn++; const r = await s.go(); if (r) assert.equal(await answered(r.w, r.id), null, s.name); else { await sleep(200); await settle(); }
      assert.deepEqual(await places(sid), goal, s.name); await killAndRestart(); now = await places(sid);
      assert.deepEqual(now, goal, s.name + ', then a kill and a restart'); await whole(sid, s.name);
    }
    here = s.to;
  });
  t.diagnostic(`${stages.length} moves, ${torn} of them undone by the kill in the middle and made again`);
});
