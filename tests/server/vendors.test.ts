/* UOR-4a: player vendors over the real gateway and PostgreSQL (docs/server/VENDORS.md).
     · placing, stocking and buying are value commands confirmed after commit; each lands in ONE transaction with the dealer's
       items and the realm's 'vendors' row: the contract, the good and the gold are never in two places or none;
     · the wage is journalled with the row by the world's own save; the supply audit balances per vendor ('vendor:<id>');
     · a crash and restart bring the vendor back as the database holds it, and its owner collects the takings. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import H = require('../../shared/housing');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask } from '../../server/src/world/housing';
import { auditSupply } from '../../server/src/world/ledger';
import { startServer, creation, WsClient, Client, sleep, untilDeletable, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const MASK = loadHousingMask(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [];
after(async () => { for (const s of open.reverse()) await s.close().catch(() => {}); });
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'vendor-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Vend'))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  const acc = (await srv.db.query('select account_id from game.characters where id = $1', [ch.id])).rows[0].account_id as string;
  return { c, ch, acc };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
async function units(db: pg.Pool, id: string, def: string) { return Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n); }
async function vendorRows(db: pg.Pool): Promise<any[]> { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'vendors'`, [REALM])).rows[0]; return r ? r.data.v : []; }
/* a vendor command, answered 'saved' after commit (or refused) */
async function vcmd(w: WsClient, p: any): Promise<string> {
  await new Promise(r => setTimeout(r, H.OP_PACE_MS + 30));   // the gateway paces vendor commands
  const id = w.send('vendor', p);
  const m = await w.wait(x => x.id === id && x.type === 'combat' && (x.p.k === 'saved' || x.p.k === 'refused' || x.p.k === 'unsaved'), 15000);
  return m.p.k === 'saved' ? 'saved' : String(m.p.reason || m.p.k);
}
/* open wild land for a cottage, away from the town */
function landSpot() {
  for (let y = 860; y < MASK.H - 30; y += 13) for (let x = 960; x < MASK.W - 30; x += 17)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok && COL.canStand(T.world, x + 2.5, y + 2.5) && COL.canStand(T.world, x + 1.5, y + 4.5)) return { x, y };
  throw new Error('no land');
}
/* the item id is in exactly one place: a character's items or the vendors row */
async function oneplace(db: pg.Pool, sid: string, why: string) {
  const inItems = (await db.query('select count(*)::int as n from game.items where id = $1', [sid])).rows[0].n;
  const inVendors = (await vendorRows(db)).flatMap(v => v.it.map((g: any) => g.s)).filter((s: string) => s === sid).length;
  assert.equal(inItems + inVendors, 1, why + `: ${inItems} in items, ${inVendors} with vendors`);
}

test('a vendor placed, stocked and bought from: each one transaction with the vendors row; the wage journalled; a crash and restart keep it; the audit balances', async () => {
  const a = await boot(); const land = landSpot();
  const o = await player(a, { x: land.x + 2.5, y: land.y + 2.5 }), b = await player(a, { x: land.x + 1.5, y: land.y + 4.5 });
  /* the owner's cottage, as housing writes it, its doors open to all (a shop) */
  await a.db.query(`insert into game.houses (id, realm_id, account_id, owner_id, plan, x, y, side, name, lists, upkeep, flags) values ($1, $2, $3, $4, 'cottage_timber', $5, $6, 'S', 'Shop', '{}'::jsonb, $7::jsonb, '{"open": true}'::jsonb)`,
    [crypto.randomUUID(), REALM, o.acc, o.ch.id, land.x, land.y, JSON.stringify(H.fresh('cottage_timber', Math.floor(Date.now() / 1000)))]);
  await a.app.world.loadHouses(REALM);
  const wo = await join(a, o.c, o.ch.id), wb = await join(a, b.c, b.ch.id);
  const lo = a.app.world.actors.get(o.ch.id)!, lb = a.app.world.actors.get(b.ch.id)!;
  const add = (x: any, id: string, qty = 1) => { const it = SF.newItem(id, qty); SF.addItem(x.ch.pack, it); a.app.world.inventoryChanged(x, true); return it; };
  add(lo, H.VENDOR.CONTRACT); add(lo, 'dagger'); add(lb, 'gold', 500); await settle(a);
  const contract = lo.ch.pack.items.find((i: any) => i.id === H.VENDOR.CONTRACT), dagger = lo.ch.pack.items.find((i: any) => i.id === 'dagger');
  const goldB0 = await units(a.db, b.ch.id, 'gold');

  // place
  assert.equal(await vcmd(wo, { op: 'place', item: contract.sid, x: land.x + 2.5, y: land.y + 3.5 }), 'saved');
  const v = a.app.world.vendorsOf(REALM).live()[0]; assert.ok(v);
  assert.equal(await units(a.db, o.ch.id, H.VENDOR.CONTRACT), 0, 'the contract is gone from the database');
  assert.deepEqual((await vendorRows(a.db)).map(r => r.id), [v.id], 'and the vendor is in it, in the same transaction');
  assert.equal(v.dirtyBy, null, 'clean once written');
  // stock
  assert.equal(await vcmd(wo, { op: 'stock', at: v.keeper.nid, item: dagger.sid, price: 40, desc: 'keen' }), 'saved');
  assert.equal(await units(a.db, o.ch.id, 'dagger') >= 0, true); await oneplace(a.db, dagger.sid, 'stocked');
  assert.equal((await vendorRows(a.db))[0].it[0].s, dagger.sid);
  /* a visitor joining inside a house that is not theirs is set down outside its door (housing step 3); they walk back in through the open door */
  lb.s.x = land.x + 1.5; lb.s.y = land.y + 4.5;
  // buy (a stale price first)
  assert.match(await vcmd(wb, { op: 'buy', at: v.keeper.nid, item: dagger.sid, price: 39 }), /price has changed/);
  assert.equal(await vcmd(wb, { op: 'buy', at: v.keeper.nid, item: dagger.sid, price: 40 }), 'saved');
  await oneplace(a.db, dagger.sid, 'bought');
  assert.equal(Number((await a.db.query('select count(*)::int as n from game.items where id = $1 and character_id = $2', [dagger.sid, b.ch.id])).rows[0].n), 1, 'the buyer holds the very dagger');
  assert.equal(await units(a.db, b.ch.id, 'gold'), goldB0 - 40);
  assert.equal((await vendorRows(a.db))[0].g, 40);
  const j = (await a.db.query(`select moves from game.econ_journal where op = 'vendor.buy' and actor = $1`, [b.ch.id])).rows; assert.equal(j.length, 1);
  assert.deepEqual(j[0].moves, { [b.ch.id]: -40, ['vendor:' + v.id]: 40 });
  /* the 500 gold the test put straight into the buyer's pack is the only unjournalled gold: everything the vendor moved balances */
  const offOnly = (au: any) => { const off = au.holdersOff.filter((h: any) => !(h.holder === b.ch.id && h.held - h.journal === 500)); assert.equal(off.length, 0, JSON.stringify(au.holdersOff)); };
  let audit = await auditSupply(a.app.db, REALM); offOnly(audit);
  // the wage: the world's own save carries it and its journal row
  v.worked = H.VENDOR.DAY; (a.app.world as any).vendorClock.set(REALM, Date.now() - 5000); a.app.world.vendorPulse(REALM);
  assert.equal(v.gold, 40 - H.vendorWage([])); await a.app.living!.save();
  assert.equal((await vendorRows(a.db))[0].g, 20);
  const wj = (await a.db.query(`select gold, category from game.econ_journal where op = 'vendor.wage'`)).rows; assert.equal(wj.length, 1); assert.equal(Number(wj[0].gold), -20); assert.equal(wj[0].category, 'vendor_wage');
  audit = await auditSupply(a.app.db, REALM); offOnly(audit); assert.equal(audit.sinks.vendor_wage, 20);

  // crash, restart: the vendor stands again with its 20 gold; its owner collects
  await settle(a); wo.close(); wb.close(); await sleep(100); crash(a);
  const c = await boot(a.dbUrl);
  const v2 = c.app.world.vendorsOf(REALM).live()[0]; assert.ok(v2 && v2.id === v.id && v2.gold === 20, 'the vendor is back as the database holds it');
  const wo2 = await join(c, o.c, o.ch.id); const g0 = await units(c.db, o.ch.id, 'gold');
  assert.equal(await vcmd(wo2, { op: 'collect', at: v2.keeper.nid }), 'saved');
  assert.equal(await units(c.db, o.ch.id, 'gold'), g0 + 20); assert.equal((await vendorRows(c.db))[0].g, 0);
  // a character with a hired vendor cannot be deleted, even with no house left (the house row is taken away here only to reach that check)
  await c.db.query('delete from game.houses where owner_id = $1', [o.ch.id]);
  const inWorld = await o.c.post(`/api/characters/${o.ch.id}/delete`, { confirmName: o.ch.name }); assert.equal(inWorld.status, 409); assert.equal(inWorld.json.error?.code, 'in_world', 'PL-05-02: not while in the world');
  wo2.close(); await untilDeletable(c, o.ch.id);
  const del = await o.c.post(`/api/characters/${o.ch.id}/delete`, { confirmName: o.ch.name }); assert.equal(del.status, 409, del.text); assert.equal(del.json.error?.code ?? del.json.code, 'hires_vendor');
  // dismissal: the vendor leaves the row in the same transaction
  const wo3 = await join(c, o.c, o.ch.id);
  assert.equal(await vcmd(wo3, { op: 'dismiss', at: v2.keeper.nid }), 'saved');
  assert.deepEqual(await vendorRows(c.db), []);
  audit = await auditSupply(c.app.db, REALM); offOnly(audit);
  wo3.close(); await sleep(100);
});
