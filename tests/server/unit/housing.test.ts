/* Player housing, MP-08h-01 (docs/design/HOUSING.md): the shared rules (node tests/housing.test.js, run here so the server's unit
   job checks them too) and the server's housing mask (server/data/housing.bin.gz) against the terrain it was exported with. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import cp = require('node:child_process');
import H = require('../../../shared/housing');
import COL = require('../../../shared/collision');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, housingReasonAt } from '../../../server/src/world/housing';

const ROOT = path.join(__dirname, '..', '..', '..');

test('the shared housing rules: plans, placement, roles, upkeep and decay (tests/housing.test.js)', () => {
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tests', 'housing.test.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n') || r.stderr);
  assert.match(r.stdout, /ALL PASS/);
});

test('the housing mask loads for the exported terrain and agrees with it', () => {
  const T = loadTerrain(ROOT), M = loadHousingMask(ROOT, T.hash);
  assert.equal(M.W, T.world.W); assert.equal(M.H, T.world.H);
  assert.throws(() => loadHousingMask(ROOT, 'not-this-world'), /exported for world/);
  const ab = T.spawns.abeerdoom; assert.notEqual(housingReasonAt(M, Math.floor(ab.x), Math.floor(ab.y)), 'ok', 'no house in Abeerdoom');
  assert.equal(housingReasonAt(M, -1, 5), 'edge'); assert.equal(housingReasonAt(M, 1.5, 5), 'edge');
  let open = 0; const bad: [number, number][] = [];
  for (let i = 0; i < M.mask.length; i += 37) if (M.mask[i] === 0) { open++; const x = i % M.W, y = (i - x) / M.W; if (!COL.canStand(T.world, x + .5, y + .5)) bad.push([x, y]); }
  assert.ok(open > 1000, 'open land for houses'); assert.deepEqual(bad.slice(0, 5), [], 'every open tile is ground a character can stand on (server collision)');
  let placed = 0; for (let y = 800; y < M.H - 20 && placed < 3; y += 11) for (let x = 900; x < M.W - 20 && placed < 3; x += 13) if (H.canPlace({ W: M.W, H: M.H, mask: M.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) placed++;
  assert.equal(placed, 3, 'cottages fit in the wilds');
});

/* ---------- MP-08h-02: placing houses on the server, the architect's deeds, the walls in the walkable view ---------- */
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadEconomy, stockOf, sellPrice } from '../../../server/src/world/economy';
import { Ledger } from '../../../server/src/world/ledger';
import { MemoryHouseStore, HouseTaken, isHouseTaken } from '../../../server/src/world/housing';
import { World, type Actor } from '../../../server/src/world/world';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';

const TT = loadTerrain(ROOT), MASK = loadHousingMask(ROOT, TT.hash), ECO = loadEconomy(ROOT, TT.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const DATA = loadPopulation(ROOT, TT); const SIM = adapter.loadSim();
let nId = 0; const uid = () => '00000000-0000-4000-8000-' + String(++nId).padStart(12, '0');
function builder() {
  const v = R.validateCreation({ name: 'Mason', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
function hworld(store = new MemoryHouseStore()) {
  const w = new World(TT, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(); w.ledger = L;
  w.attachHousing(MASK, store);
  return { w, out, L, store };
}
function hjoin(w: World, name: string, x: number, y: number, account = 'acc-' + name, ch = builder()) {
  const a = w.add({ characterId: name, accountId: account, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; w.setHouseAway(name, 0); return a;
}
const giveDeed = (a: Actor, plan = 'cottage_timber') => { const it = SF.newItem('deed_' + plan, 1, null); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
/* an open spot for a cottage (door south) and a standing place 3 m south of its door */
function spot(skip = 0) {
  let n = 0;
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11) {
    if (!H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const st = { x: x + 2.5, y: y + 6 + 3.5 }; if (!COL.canStand(TT.world, st.x, st.y)) continue;
    if (n++ === skip) return { x, y, st };
  }
  throw new Error('no open land found');
}
const lastHouse = (out: [Actor, string, any][], a: Actor, op?: string) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'house' && (!op || m[2].op === op))?.[2];

test('MP-08h-02 protocol: house survey and place are validated; nothing else is accepted', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok({ op: 'place', deed: id, x: 10, y: 20, side: 'S' })); assert.ok(ok({ op: 'survey', plan: 'cottage_timber', x: 10, y: 20, side: 'E' }));
  for (const p of [{ op: 'place', deed: 'x', x: 1, y: 1, side: 'S' }, { op: 'place', deed: id, x: 1.5, y: 1, side: 'S' }, { op: 'place', deed: id, x: 1, y: 1, side: 'Q' }, { op: 'place', deed: id, x: -1, y: 1, side: 'S' },
    { op: 'place', deed: id, x: 1, y: 1, side: 'S', plan: 'cottage_timber' }, { op: 'survey', deed: id, x: 1, y: 1, side: 'S' }, { op: 'survey', plan: 'COTTAGE!', x: 1, y: 1, side: 'S' }, { op: 'demolish' }, { op: 'place', deed: id, x: 1, y: 1, side: 'S', price: 0 }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-02: deeds and the surveyor\'s rod are items; only the architect sells them; no shop buys a deed', () => {
  for (const pid of Object.keys(H.PLANS)) { const d = SF.ITEMS['deed_' + pid]; if (H.PLANS[pid].later) assert.equal(d, undefined, pid + ' is not sold yet'); else { assert.ok(d && d.deed === pid, pid); assert.equal(SF.PRICES['deed_' + pid], H.PLANS[pid].price); assert.ok(!d.stack, 'deeds never stack'); } }
  assert.ok(SF.ITEMS[H.SURVEY_ROD] && SF.ITEMS[H.SURVEY_ROD].survey); assert.equal(SF.PRICES[H.SURVEY_ROD], H.SURVEY_PRICE);
  const arch = ECO.posts.find((p: any) => p.role === 'architect'); assert.ok(arch, 'an architect keeps a counter online'); assert.equal(arch.kind, 'shop');
  const stock = stockOf(SF, ECO, arch).map((r: any) => r.itemDef); assert.ok(stock.includes(H.SURVEY_ROD)); assert.ok(stock.includes('deed_cottage_timber')); assert.ok(!stock.includes('deed_tower_stone'));
  for (const p of ECO.posts) if (p.role !== 'architect') assert.ok(!stockOf(SF, ECO, p).some((r: any) => /^deed_/.test(r.itemDef)), p.key + ' sells no deed');
  assert.equal(sellPrice(SF, ECO, { id: 'deed_cottage_timber', qty: 1 }), null, 'no shop buys a deed back (the architect does in MP-08h-06)');
});

test('MP-08h-02: buying a deed at the architect takes the plan\'s price from the pack and journals it as a housing sink', () => {
  const { w, L } = hworld(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(k => k.post.role === 'architect')!; assert.ok(k, 'the architect stands at his counter');
  const p = COL.nearestStand(TT.world, k.s.x, k.s.y + 1.2, 6)!; const a = hjoin(w, 'Buyer', p.x, p.y);
  const g0 = SF.count(a.ch.pack, 'gold'); SF.addItem(a.ch.pack, Object.assign(SF.newItem('gold', 40000, null), { sid: uid() }));
  assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'deed_cottage_timber', qty: 2 }), 'Buy that one at a time.');
  assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'deed_tower_stone' }) !== null, true, 'a later plan is not sold');
  assert.equal(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'deed_cottage_timber' }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 40000 - 30000); assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber'), 1);
  assert.notEqual(w.counter('Buyer', { op: 'buy', at: k.nid, itemDef: 'deed_cottage_timber' }), null, 'not enough gold for a second');
  const j = L.takeCharacter('Buyer').filter(e => e.category === 'housing'); assert.equal(j.length, 1); assert.equal(j[0].gold, -30000);
});

test('MP-08h-02: placing a house takes the deed once, stands it in the realm and its walls in the walkable view', () => {
  const { w, out, L } = hworld(); const s = spot(); const a = hjoin(w, 'Owner', s.st.x, s.st.y); const deed = giveDeed(a);
  // the survey answers at once and changes nothing
  w.houseSurvey('Owner', { plan: 'cottage_timber', x: s.x, y: s.y, side: 'S' }); assert.equal(lastHouse(out, a, 'survey').ok, true);
  w.houseSurvey('Owner', { plan: 'cottage_timber', x: 5, y: 5, side: 'S' }); assert.equal(lastHouse(out, a, 'survey').ok, false);
  // refusals before the ground: a wrong deed id, a bad side, too far
  assert.match(w.house('Owner', { op: 'place', deed: uid(), x: s.x, y: s.y, side: 'S' })!, /not in your backpack/);
  assert.ok(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'Q' }));
  assert.match(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x + 60, y: s.y, side: 'S' })!, /closer/);
  w.setWar('Owner', true); assert.match(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' })!, /weapons/); w.setWar('Owner', false);
  assert.match(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' })!, /weapons/, 'ten seconds of peace first');
  a.peaceAt = w.now - 11;
  assert.equal(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber'), 0, 'the deed is used');
  const h = [...w.housesOf('realm').values()][0]; assert.ok(h && h.pending && h.pending.deed === deed);
  assert.deepEqual(w.houseWrites('Owner').map(x => x.id), [h.id], 'the next write of the owner carries the row');
  assert.equal(lastHouse(out, a, 'add').h.id, h.id); assert.ok(w.housesStanding('realm').some((v: any) => v.id === h.id && v.owner === 'Owner' && !('account' in v)));
  const view = w.worldOf('realm'); assert.ok(COL.houseAt(view, s.x + 2.5, s.y + 3), 'the floor is the house');
  assert.equal(COL.canStand(view, s.x + .05, s.y + 3), false, 'the west wall stands'); assert.ok(COL.canStand(TT.world, s.x + .05, s.y + 3), 'the bare ground had no wall');
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!; assert.equal(COL.canStand(view, door.x + .5, door.y), false, 'the door stands shut (MP-08h-03)');
  assert.ok(L.takeCharacter('Owner').some(e => e.op === 'house.place' && e.items.some(i => i.sid === deed.sid && i.to === 'house:' + h.id)), 'the journal records the deed going into the house');
  // the same deed cannot be used twice; a second house for the account is refused; another account cannot build over it
  assert.ok(w.house('Owner', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }));
  const d2 = giveDeed(a); const s2 = spot(3); a.s.x = s2.st.x; a.s.y = s2.st.y;
  assert.match(w.house('Owner', { op: 'place', deed: d2.sid, x: s2.x, y: s2.y, side: 'S' })!, /already owns a house/);
  const b = hjoin(w, 'Rival', s.st.x + 1, s.st.y); const d3 = giveDeed(b);
  assert.ok(w.house('Rival', { op: 'place', deed: d3.sid, x: s.x + 2, y: s.y, side: 'S' }), 'too near the first house');
  assert.equal(SF.count(b.ch.pack, 'deed_cottage_timber'), 1, 'a refused place keeps the deed');
  // the write committed
  w.housesWritten(w.houseWrites('Owner')); assert.equal(w.houseWrites('Owner').length, 0);
});

test('MP-08h-02: the database refuses the row (a house elsewhere): the house comes down and the deed comes back, once', async () => {
  const store = new MemoryHouseStore(); store.rows.push({ id: uid(), realm_id: 'other', account_id: 'acc-Twin', owner_id: 'x', plan: 'cottage_timber', x: 1000, y: 1000, side: 'S', name: 'Old', lists: {}, upkeep: {} });
  const { w, out } = hworld(store); const s = spot(1); const a = hjoin(w, 'Twin', s.st.x, s.st.y); const deed = giveDeed(a);
  assert.equal(w.house('Twin', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null, 'the other realm is not known yet (houseAway 0 here)');
  const h = w.houseWrites('Twin')[0];
  await assert.rejects(store.insertIn(null as any, h), (e: any) => isHouseTaken(e) && e instanceof HouseTaken && e.houseId === h.id);
  assert.equal(w.houseRefused(h.id, a), true); assert.equal(w.houseRefused(h.id, a), false, 'only once');
  assert.equal(w.housesOf('realm').size, 0); assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber'), 1, 'the deed is back, one of it');
  assert.equal(lastHouse(out, a, 'remove').id, h.id); assert.equal(COL.houseAt(w.worldOf('realm'), s.x + 2.5, s.y + 3), false);
});

test('MP-08h-02: houses load at boot from their rows; a row that no longer fits is skipped', async () => {
  const store = new MemoryHouseStore(); const s = spot(2);
  store.rows.push({ id: uid(), realm_id: 'realm', account_id: uid(), owner_id: uid(), owner_name: 'A', plan: 'cottage_stone', x: s.x, y: s.y, side: 'E', name: 'A\'s cottage', lists: { coowners: [], friends: [], bans: [] }, upkeep: H.fresh('cottage_stone', 1000), created_at: new Date().toISOString() });
  store.rows.push({ id: uid(), realm_id: 'realm', account_id: uid(), owner_id: uid(), plan: 'no_such_plan', x: 1, y: 1, side: 'S', name: 'x', lists: {}, upkeep: {} });
  const { w } = hworld(store); const r = await w.loadHouses('realm');
  assert.equal(r.loaded, 1); assert.equal(r.skipped.length, 1); assert.match(r.skipped[0].why, /unknown plan/);
  assert.ok(COL.houseAt(w.worldOf('realm'), s.x + 1, s.y + 1));
});

test('MP-08h-02 review fixes: walls stop sight (not the doorway); the survey does not see the hidden; a refused house blocks a second try', () => {
  const { w, out } = hworld(); const s = spot(4); const a = hjoin(w, 'Seer', s.st.x, s.st.y); const deed = giveDeed(a); a.peaceAt = w.now - 20;
  // a hidden character on the footprint: the survey answers ok, placing reveals them and is refused
  const hid = hjoin(w, 'Lurker', s.x + 2.5, s.y + 3); hid.hidden = true; (w as any).place(hid);
  w.houseSurvey('Seer', { plan: 'cottage_timber', x: s.x, y: s.y, side: 'S' }); assert.equal(lastHouse(out, a, 'survey').ok, true, 'the survey does not see the hidden');
  assert.match(w.house('Seer', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' })!, /./); assert.equal(hid.hidden, false, 'placing finds them');
  w.remove('Lurker');
  assert.equal(w.house('Seer', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const view = w.worldOf('realm'), mid = { x: s.x + 2.5, y: s.y + 3 }, door = H.doorOf('cottage_timber', s.x, s.y, 'S')!;
  assert.equal(COL.houseSight(view, mid.x, mid.y, s.x - 3, mid.y), true, 'no sight through the west wall');
  assert.equal(COL.houseSight(view, mid.x, mid.y, door.x + .5, door.y + 3), true, 'the shut door stops sight (MP-08h-03)');
  const hh = w.houseWrites('Seer')[0]; hh.doorOpen = true; (w as any).rehouse('realm');
  assert.equal(COL.houseSight(view, mid.x, mid.y, door.x + .5, door.y + 3), false, 'sight through the open doorway'); hh.doorOpen = false; (w as any).rehouse('realm');
  assert.equal(COL.houseSight(TT.world, mid.x, mid.y, s.x - 3, mid.y), false, 'the bare ground has no walls');
  assert.ok(!lastHouse(out, a, 'add').by, 'the realm is not told who placed it');
  // the database refused it: no second try until a hello reads the account again
  const h = w.houseWrites('Seer')[0]; w.houseRefused(h.id, a); const d2 = SF.count(a.ch.pack, 'deed_cottage_timber'); assert.equal(d2, 1);
  const again = a.ch.pack.items.find((i: any) => i.id === 'deed_cottage_timber');
  assert.match(w.house('Seer', { op: 'place', deed: again.sid, x: s.x, y: s.y, side: 'S' })!, /already owns a house/);
});

/* ---------- MP-08h-03: doors, keys, the sign, lists, eject, rekey, travel, the safe rest, deletion ---------- */
import LOCKS = require('../../../shared/locks');
import { safeRest } from '../../../server/src/world/logout';
import { listRef } from '../../../server/src/world/housing';
/* a placed and saved cottage, its owner standing by the door outside */
function placed(skip: number, name = 'Lord') {
  const env = hworld(); const s = spot(skip); const a = hjoin(env.w, name, s.st.x, s.st.y); const pop = (env.w as any).populations.get('realm'); if (pop) for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 14) pop.banish(c);   // no wandering creature on the plot
  const deed = giveDeed(a); a.peaceAt = env.w.now - 20;
  assert.equal(env.w.house(name, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  const h = [...env.w.housesOf('realm').values()][0]; env.w.housesWritten(env.w.houseWrites(name));
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!, q = H.outside(door); a.s.x = q.x; a.s.y = q.y + .4; (env.w as any).place(a);
  return Object.assign(env, { s, a, h, door, q });
}
const keysOf = (ch: any, h: any) => [...ch.pack.items, ...ch.bank.items].filter((i: any) => i.id === LOCKS.KEY && i.keyId === h.flags.keyId);
const hdoor = (w: World, ...r: Parameters<World['houseDoor']>) => { (w as any).tick += 20; return w.houseDoor(...r); };   // past the door's cooldown
const inside = (w: World, b: Actor, s: any) => { b.s.x = s.x + 2.5; b.s.y = s.y + 3; (w as any).place(b); };

test('MP-08h-03 protocol: the sign, door and list ops are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'sign', id }, { op: 'door', id, open: true }, { op: 'doors', id, open: false }, { op: 'name', id, name: 'Rest' }, { op: 'list', id, list: 'friends', nid: 4 },
    { op: 'unlist', id, list: 'bans', ref: '0123456789abcdef' }, { op: 'eject', id, nid: 9 }, { op: 'rekey', id }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'sign' }, { op: 'sign', id: 'x' }, { op: 'door', id, open: 1 }, { op: 'list', id, list: 'owners', nid: 4 }, { op: 'list', id, list: 'friends', id2: 1, nid: 4 },
    { op: 'unlist', id, list: 'friends', ref: 'not-a-ref' }, { op: 'eject', id, nid: -1 }, { op: 'rekey', id, keyId: 'kaaaaaaaaaa' }, { op: 'name', id, name: 'x'.repeat(65) }, { op: 'list', id, list: 'friends', who: 'x', nid: 2 }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-03: two keys come with the house; the door is shut and locked; who may open it', () => {
  const { w, out, a, h, door, q, s, L } = placed(5);
  const keys = keysOf(a.ch, h); assert.equal(keys.length, 2, 'two keys'); assert.ok(keys.some(k => a.ch.pack.items.includes(k)) && keys.some(k => a.ch.bank.items.includes(k)), 'one in the pack, one in the bank');
  assert.ok(LOCKS.validKeyId(h.flags.keyId) && h.flags.open === false && h.doorOpen === false);
  assert.ok(L.takeCharacter('Lord').some(e => e.op === 'house.place' && e.items.filter(i => i.def === LOCKS.KEY && i.to === 'Lord').length === 2), 'the keys are journaled');
  assert.equal(COL.canStand(w.worldOf('realm'), door.x + .5, door.y), false, 'the shut door walls the doorway');
  // a stranger is refused, the owner opens, everyone hears it and the doorway is open
  const b = hjoin(w, 'Stranger', q.x + .6, q.y + .4); assert.equal(hdoor(w, 'Stranger', h.id, true), 'This door is locked.');
  assert.equal(hdoor(w, 'Lord', h.id, true), null); assert.equal(h.doorOpen, true); assert.ok(COL.canStand(w.worldOf('realm'), door.x + .5, door.y));
  assert.ok(out.some(m => m[0] === b && m[2] && m[2].k === 'house' && m[2].op === 'door' && m[2].open === true), 'the realm hears the door');
  assert.equal(w.housesStanding('realm').find((v: any) => v.id === h.id)!.door, 1);
  // not shut on someone in the doorway; then shut; too far away is refused
  b.s.x = door.x + .5; b.s.y = door.y; (w as any).place(b); assert.match(hdoor(w, 'Lord', h.id, false)!, /doorway/);
  b.s.x = q.x + .6; b.s.y = q.y + .4; (w as any).place(b); assert.equal(hdoor(w, 'Lord', h.id, false), null); assert.equal(h.doorOpen, false);
  a.s.x = q.x + 6; a.s.y = q.y + 6; assert.match(hdoor(w, 'Lord', h.id, true)!, /Walk up/); a.s.x = q.x; a.s.y = q.y + .4;
  // a key in the stranger's pack opens it (a stolen key opens doors); a key of another lock does not
  const wrong = SF.newItem(LOCKS.KEY, 1, { keyId: 'kzzzzzzzzzz', lbl: 'x' }); b.ch.pack.items.push(wrong); assert.equal(hdoor(w, 'Stranger', h.id, true), 'This door is locked.');
  const stolen = keys.find(k => a.ch.pack.items.includes(k)); a.ch.pack.items.splice(a.ch.pack.items.indexOf(stolen), 1); b.ch.pack.items.push(stolen);
  assert.equal(hdoor(w, 'Stranger', h.id, true), null, 'the key opens it');
  // anyone inside may let themselves out
  h.doorOpen = false; (w as any).rehouse('realm'); b.ch.pack.items.splice(b.ch.pack.items.indexOf(stolen), 1);
  inside(w, b, s); b.s.y = door.y - .5; b.s.x = door.x + .5; (w as any).place(b); assert.equal(hdoor(w, 'Stranger', h.id, true), null, 'nobody is shut in');
  // a ghost cannot; it swings shut by itself after DOOR_OPEN_S
  a.ghost = true; assert.match(hdoor(w, 'Lord', h.id, false)!, /ghost/); a.ghost = false;
  b.s.x = q.x + 1.5; b.s.y = q.y + 1; (w as any).place(b);
  (w as any).tick += Math.ceil((H.DOOR_OPEN_S + 1) / MV.STEP); (w as any).houseDoorStep(); assert.equal(h.doorOpen, false, 'shut by itself');
  // the lock cannot be picked
  assert.equal(LOCKS.pickRefusal(H.lockOf(h)), 'This lock cannot be picked.');
});

test('MP-08h-03: the sign, the lists, bans, eject, the saved revision and the journal', async () => {
  const { w, out, a, h, s, q, store, L } = placed(6); L.takeCharacter('Lord');
  await store.insertIn(null as any, h);   // the row as placing wrote it
  const f = hjoin(w, 'Pal', q.x + .8, q.y + .6), c = hjoin(w, 'Coo', q.x - .8, q.y + .6), x = hjoin(w, 'Pest', q.x + 1.2, q.y + .2);
  // the sign: a stranger sees name and owner, no lists
  w.houseSign('Pest', h.id); const sv = lastHouse(out, x, 'sign').s; assert.equal(sv.owner, 'Lord'); assert.equal(sv.role, 'anyone'); assert.equal(sv.lists, undefined);
  x.s.x = q.x + 9; w.houseSign('Pest', h.id); assert.ok(out.some(m => m[0] === x && m[2].k === 'refused' && /sign/.test(m[2].reason))); x.s.x = q.x + 1.2;
  // only the owner adds co-owners; a co-owner adds friends; nobody adds the owner
  assert.match(w.house('Pest', { op: 'list', id: h.id, list: 'friends', nid: x.nid })!, /owner/);
  assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'coowners', nid: c.nid }), null);
  assert.equal(w.house('Coo', { op: 'list', id: h.id, list: 'friends', nid: f.nid }), null);
  assert.match(w.house('Coo', { op: 'list', id: h.id, list: 'coowners', nid: x.nid })!, /owner/);
  assert.match(w.house('Coo', { op: 'list', id: h.id, list: 'bans', nid: a.nid })!, /owner is always/);
  assert.match(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: f.nid })!, /already/);
  assert.match(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: 999999 })!, /in view/);
  x.hidden = true; assert.match(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: x.nid })!, /in view/, 'nobody chooses the hidden'); x.hidden = false;
  assert.deepEqual(h.lists.coowners, ['Coo']); assert.deepEqual(h.lists.friends, ['Pal']); assert.equal(h.lists.names!.Pal, 'Pal');
  // the owner's sign shows refs, never ids
  w.houseSign('Lord', h.id); const ls = lastHouse(out, a, 'sign').s.lists; assert.equal(ls.friends[0].ref, listRef(h.id, 'Pal')); assert.ok(!JSON.stringify(ls).includes('"Pal"') || ls.friends[0].name === 'Pal');
  assert.ok(!('id' in ls.friends[0]));
  // the friend opens the locked door; the change is written with the editor's next item write, newer revisions only
  assert.equal(hdoor(w, 'Pal', h.id, true), null); h.doorOpen = false; (w as any).rehouse('realm');
  const w1 = w.houseWrites('Coo'); assert.equal(w1.length, 1, 'the co-owner\'s write carries the house');
  await store.updateIn(null as any, w1[0]); w.housesWritten(w1.map(z => ({ id: z.id, realmId: z.realmId, rev: z.rev })));
  assert.deepEqual(store.rows[0].lists.friends, ['Pal']); assert.equal(store.rows[0].rev, h.rev); assert.equal(w.houseWrites('Coo').length, 0);
  const stale = Object.assign({}, h, { rev: 1, lists: { coowners: [], friends: [], bans: [] } }); await store.updateIn(null as any, stale as any); assert.deepEqual(store.rows[0].lists.friends, ['Pal'], 'an older snapshot never overwrites');
  assert.ok(L.takeCharacter('Coo').some(e => e.op === 'house.list' && e.gold === 0 && !e.category));
  // ban: only someone in the house or at its door; it puts them out; a banned one walking in is put out again
  x.s.x = q.x + 5; x.s.y = q.y + 5; (w as any).place(x); assert.match(w.house('Coo', { op: 'list', id: h.id, list: 'bans', nid: x.nid })!, /door/);
  inside(w, x, s); assert.equal(w.house('Coo', { op: 'list', id: h.id, list: 'bans', nid: x.nid }), null);
  assert.equal(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(x.s.x), Math.floor(x.s.y)), false, 'put out at once');
  assert.ok(lastHouse(out, x, 'ejected')); assert.equal(hdoor(w, 'Pest', h.id, true), 'You are banned from this house.');
  x.s.x = s.x + 2.5; x.s.y = s.y + 3; (w as any).houseWalk(x, w.worldOf('realm')); assert.equal(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(x.s.x), Math.floor(x.s.y)), false, 'walking in, put out again');
  // a co-owner cannot be banned or put out; a co-owner cannot ban another co-owner
  inside(w, c, s); assert.match(w.house('Lord', { op: 'eject', id: h.id, nid: c.nid })!, /cannot be put out/); assert.match(w.house('Lord', { op: 'list', id: h.id, list: 'bans', nid: c.nid })!, /co-owner cannot be banned/);
  // eject a friend standing inside (not saved: no revision change)
  inside(w, f, s); const r0 = h.rev; assert.equal(w.house('Coo', { op: 'eject', id: h.id, nid: f.nid }), null); assert.equal(h.rev, r0);
  assert.equal(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(f.s.x), Math.floor(f.s.y)), false);
  // unlist: the co-owner takes the ban off; the friend leaves on their own; the co-owner cannot take a co-owner off, the owner can
  assert.equal(w.house('Coo', { op: 'unlist', id: h.id, list: 'bans', ref: listRef(h.id, 'Pest') }), null); assert.deepEqual(h.lists.bans, []);
  f.s.x = q.x + .8; f.s.y = q.y + .6; (w as any).place(f);
  assert.equal(w.house('Pal', { op: 'unlist', id: h.id, list: 'friends', ref: listRef(h.id, 'Pal') }), null, 'a friend may leave'); assert.deepEqual(h.lists.friends, []);
  c.s.x = q.x - .8; c.s.y = q.y + .6; (w as any).place(c);
  assert.match(w.house('Pest', { op: 'unlist', id: h.id, list: 'coowners', ref: listRef(h.id, 'Coo') })!, /owner/);
  assert.match(w.house('Lord', { op: 'unlist', id: h.id, list: 'coowners', ref: 'ffffffffffffffff' })!, /not on that list/);
  // rename: owner only, cleaned, the realm hears the new name
  assert.match(w.house('Coo', { op: 'name', id: h.id, name: 'Mine' })!, /owner/);
  assert.equal(w.house('Lord', { op: 'name', id: h.id, name: '  The <b>Rest</b>\u0007 ' }), null); assert.equal(h.name, 'The bRest/b');
  assert.equal(lastHouse(out, x, 'add').h.name, 'The bRest/b');
  // doors open to all: anyone opens
  assert.match(w.house('Coo', { op: 'doors', id: h.id, open: true })!, /owner/);
  assert.equal(w.house('Lord', { op: 'doors', id: h.id, open: true }), null); x.s.x = q.x + .6; x.s.y = q.y + .4; (w as any).place(x); assert.equal(hdoor(w, 'Pest', h.id, true), null);
  // a change while the house is not yet in the database is refused
  h.pending = { by: 'Lord', deed: null }; assert.match(w.house('Lord', { op: 'name', id: h.id, name: 'x' })!, /still being saved/); h.pending = null;
});

test('MP-08h-03: rekey costs 500 gold (pack, then bank), makes old keys useless and gives two new ones', () => {
  const { w, a, h, q, L } = placed(7); L.takeCharacter('Lord');
  const old = keysOf(a.ch, h); assert.equal(old.length, 2); const oldId = h.flags.keyId;
  SF.removeQty(a.ch.pack, 'gold', SF.count(a.ch.pack, 'gold')); SF.removeQty(a.ch.bank, 'gold', SF.count(a.ch.bank, 'gold'));
  SF.addItem(a.ch.pack, Object.assign(SF.newItem('gold', 200, null), { sid: uid() })); SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', 200, null), { sid: uid() }));
  assert.match(w.house('Lord', { op: 'rekey', id: h.id })!, /500 gold/); assert.equal(SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold'), 400, 'nothing taken');
  SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', 1000, null), { sid: uid() }));
  const b = hjoin(w, 'Thief', q.x + .6, q.y + .4); b.ch.pack.items.push(old[0]);
  assert.equal(hdoor(w, 'Thief', h.id, true), null, 'the old key worked'); h.doorOpen = false; (w as any).rehouse('realm');
  assert.match(w.house('Thief', { op: 'rekey', id: h.id })!, /owner/);
  assert.equal(w.house('Lord', { op: 'rekey', id: h.id }), null);
  assert.notEqual(h.flags.keyId, oldId); assert.equal(SF.count(a.ch.pack, 'gold'), 0); assert.equal(SF.count(a.ch.bank, 'gold'), 900, '200 from the pack, 300 from the bank');
  assert.equal(keysOf(a.ch, h).length, 2, 'two new keys'); assert.equal(hdoor(w, 'Thief', h.id, true), 'This door is locked.', 'old keys are useless');
  const j = L.takeCharacter('Lord').find(e => e.op === 'house.rekey')!; assert.equal(j.category, 'housing'); assert.equal(j.gold, -500); assert.equal(j.items.filter(i => i.def === LOCKS.KEY).length, 2);
  assert.deepEqual(w.houseWrites('Lord').map(z => z.id), [h.id], 'the new lock is written with the fee');
});

test('MP-08h-03: travel never ends in another\'s house; the house is a safe rest for its people', () => {
  const { w, a, h, s, q } = placed(8); const x = hjoin(w, 'Wiz', q.x + 2, q.y + 1); const fr = hjoin(w, 'Kin', q.x - 1, q.y + 1);
  const ix = s.x + 2.5, iy = s.y + 3;
  assert.match(w.houseTravelRefusal(x, ix, iy)!, /someone else/); assert.equal(w.houseTravelRefusal(a, ix, iy), null); assert.equal(w.houseTravelRefusal(x, q.x + 4, q.y + 4), null);
  assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: fr.nid }), null); assert.equal(w.houseTravelRefusal(fr, ix, iy), null, 'a friend may');
  // the safe rest: the owner or a friend inside, out of combat two minutes; a stranger inside is not safe
  inside(w, a, s); a.lastCombat = -99; assert.equal((w as any).houseRest(a), true);
  inside(w, x, s); assert.equal((w as any).houseRest(x), false);
  assert.equal(safeRest({ inns: [], x: 0, y: 0, now: 500, lastCombat: 450, camp: false, house: true }), null, 'not right after a fight');
  assert.equal(safeRest({ inns: [], x: 0, y: 0, now: 500, lastCombat: 300, camp: false, house: true }), 'house');
});

test('MP-08h-03 review fixes: joining inside, a lingering body, two editors, rollback, the doorway, door cost, pets and summons', () => {
  const { w, out, a, h, s, q, door } = placed(9); const W = w as any;   // hjoin sets the place after add, so World.add's own houseArrive is called again here
  // H1: a stranger saved inside comes into the world outside the door; a friend saved inside stays
  const st = hjoin(w, 'Squat', s.x + 2.5, s.y + 3); W.houseArrive(st); assert.equal(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(st.s.x), Math.floor(st.s.y)), false, 'a stranger arrives outside');
  const fr = hjoin(w, 'Mate', q.x + .8, q.y + .6); assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: fr.nid }), null);
  w.remove('Mate'); const fr2 = hjoin(w, 'Mate', s.x + 2.5, s.y + 3); W.houseArrive(fr2); assert.ok(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(fr2.s.x), Math.floor(fr2.s.y)), 'a friend arrives inside');
  // a lingering (disconnected) body inside can still be put out
  inside(w, st, s); st.viewing = false; assert.equal(w.house('Lord', { op: 'eject', id: h.id, nid: st.nid }), null); st.viewing = true;
  // M2: two editors: the first editor's write still carries the house after a second edit
  const c = hjoin(w, 'Co2', q.x - .8, q.y + .6); assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'coowners', nid: c.nid }), null);
  w.housesWritten(w.houseWrites('Lord').map(z => ({ id: z.id, realmId: z.realmId, rev: z.rev })));
  assert.equal(w.house('Lord', { op: 'name', id: h.id, name: 'One' }), null); assert.equal(w.house('Co2', { op: 'list', id: h.id, list: 'bans', nid: st.nid }) !== undefined, true);
  assert.deepEqual(w.houseWrites('Lord').map(z => z.id), [h.id], 'the owner\'s write still carries the house');
  // M3: a throw inside an edit puts the house back
  SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', 1000, null), { sid: uid() })); a.s.x = q.x; a.s.y = q.y + .4; W.place(a);
  const L0 = W.ledger; W.ledger = { character: () => { throw new Error('boom'); } }; const k0 = h.flags.keyId, r0 = h.rev, n0 = h.name;
  assert.throws(() => w.house('Lord', { op: 'rekey', id: h.id }), /boom/); W.ledger = L0;
  assert.deepEqual([h.flags.keyId, h.rev, h.name], [k0, r0, n0], 'lock, revision and name unchanged');
  // M4: a ghost in the outer doorway does not prop the door open; eject reaches the doorway
  a.s.x = q.x; a.s.y = q.y + .4; W.place(a); W.tick += Math.ceil(1 / MV.STEP); assert.equal(w.houseDoor('Lord', h.id, true), null);
  const g = hjoin(w, 'Shade', door.x + .5, door.y + .2); g.ghost = true; W.place(g);
  W.tick += Math.ceil((H.DOOR_OPEN_S + 1) / MV.STEP); W.houseDoorStep(); assert.equal(h.doorOpen, false, 'the door shut; the ghost was moved out of the doorway');
  assert.equal(H.inDoorway(door, g.s.x, g.s.y), false);
  // M1: a toggle changes only this door's leaf (the other walls untouched) and has a cooldown
  const view = w.worldOf('realm'), walls0 = [...view.hcol!.values()].reduce((n, l) => n + l.length, 0);
  W.tick += 20; assert.equal(w.houseDoor('Lord', h.id, true), null); assert.equal(w.houseDoor('Lord', h.id, false), null, 'within the cooldown: swallowed'); assert.equal(h.doorOpen, true);
  assert.ok([...view.hcol!.values()].reduce((n, l) => n + l.length, 0) < walls0, 'the leaf left the walls'); assert.ok(COL.canStand(view, door.x + .5, door.y));
  W.tick += 20; assert.equal(w.houseDoor('Lord', h.id, false), null); assert.equal([...view.hcol!.values()].reduce((n, l) => n + l.length, 0), walls0, 'and came back');
  // M6: a summon inside another's house is refused (pets never stand on a house floor)
  assert.match(w.houseTravelRefusal(st, s.x + 2.5, s.y + 3)!, /someone else/);
  assert.ok(out.length > 0);
});
