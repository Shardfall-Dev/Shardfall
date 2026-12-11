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
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!; assert.ok(COL.canStand(view, door.x + .5, door.y), 'the doorway is open');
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
  assert.equal(COL.houseSight(view, mid.x, mid.y, door.x + .5, door.y + 3), false, 'sight through the open doorway');
  assert.equal(COL.houseSight(TT.world, mid.x, mid.y, s.x - 3, mid.y), false, 'the bare ground has no walls');
  assert.ok(!lastHouse(out, a, 'add').by, 'the realm is not told who placed it');
  // the database refused it: no second try until a hello reads the account again
  const h = w.houseWrites('Seer')[0]; w.houseRefused(h.id, a); const d2 = SF.count(a.ch.pack, 'deed_cottage_timber'); assert.equal(d2, 1);
  const again = a.ch.pack.items.find((i: any) => i.id === 'deed_cottage_timber');
  assert.match(w.house('Seer', { op: 'place', deed: again.sid, x: s.x, y: s.y, side: 'S' })!, /already owns a house/);
});
