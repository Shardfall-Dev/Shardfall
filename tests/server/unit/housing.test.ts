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
import { loadResources } from '../../../server/src/world/gather';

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

test('owner call 2026-12-13: a deed is paid from the backpack, then the bank; the journal row splits the two', () => {
  const { w, L } = hworld(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(k => k.post.role === 'architect')!;
  const p = COL.nearestStand(TT.world, k.s.x, k.s.y + 1.2, 6)!; const a = hjoin(w, 'Saver', p.x, p.y);
  SF.removeQty(a.ch.pack, 'gold', SF.count(a.ch.pack, 'gold')); SF.removeQty(a.ch.bank, 'gold', SF.count(a.ch.bank, 'gold'));
  SF.addItem(a.ch.pack, Object.assign(SF.newItem('gold', 5000, null), { sid: uid() })); SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', 24000, null), { sid: uid() }));
  assert.match(w.counter('Saver', { op: 'buy', at: k.nid, itemDef: 'deed_cottage_timber' })!, /then your bank/, '29,000 between them is not enough');
  assert.equal(SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold'), 29000, 'nothing taken on a refusal');
  SF.addItem(a.ch.bank, Object.assign(SF.newItem('gold', 2000, null), { sid: uid() }));
  assert.equal(w.counter('Saver', { op: 'buy', at: k.nid, itemDef: 'deed_cottage_timber' }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), 0, 'the backpack first'); assert.equal(SF.count(a.ch.bank, 'gold'), 1000, 'then the bank');
  assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber'), 1);
  const j = L.takeCharacter('Saver').filter(e => e.category === 'housing'); assert.equal(j.length, 1); assert.equal(j[0].gold, -30000); assert.deepEqual([j[0].detail.pack, j[0].detail.bank], [-5000, -25000]);
});

test('owner call 2026-12-13: a name someone chose stays when the house changes hands', async () => {
  const env = await kept(57); const { w, h, q } = env;
  const pal = hjoin(w, 'Pal', q.x + .8, q.y + .6);
  assert.equal(w.house('Lord', { op: 'name', id: h.id, name: 'The Old Mill' }), null); w.housesWritten(w.houseWrites('Lord'));
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid }), null); assert.equal(w.house('Pal', { op: 'accept', id: h.id }), null);
  assert.equal(h.owner, 'Pal'); assert.equal(h.name, 'The Old Mill');
  assert.equal(H.nameAfter("Lord's timber cottage", 'Lord', 'Pal', 'cottage_timber'), "Pal's timber cottage");
  assert.equal(H.nameAfter("Lord's stone cottage", 'Lord', 'Pal', 'cottage_timber'), "Lord's stone cottage", 'only the exact default changes');
  for (const id of Object.keys(H.PLANS)) { const n = H.defaultName('Wilhelminabethan', id)!;   // 16 letters: no word of the sign is cut in half
    assert.ok(Array.from(n).length <= H.NAME_MAX && H.PLANS[id].n.toLowerCase().endsWith(n.slice("Wilhelminabethan's ".length)), n); }
  assert.equal(H.nameAfter("Wilhelminabethan's timber cottag", 'Wilhelminabethan', 'Pal', 'cottage_timber'), "Pal's timber cottage", 'a sign cut short earlier counts as a default name');
});

test('the rod only looks: a guest and someone who has a house may survey, and only the deed asks who may own one', () => {
  const { w, out } = hworld(); const s = spot(); const a = hjoin(w, 'Guest', s.st.x, s.st.y); a.guest = true;
  SF.addItem(a.ch.pack, Object.assign(SF.newItem('survey_rod', 1, null), { sid: uid() }));
  const ask = (x: number, y: number) => { w.houseSurvey('Guest', { plan: 'cottage_timber', x, y, side: 'S' }); return lastHouse(out, a, 'survey'); };
  assert.equal(ask(s.x, s.y).ok, true, 'a guest may look (the errand HS1 asks it of everybody)');
  a.guest = false; a.houseAway = 9; assert.equal(ask(s.x, s.y).ok, true, 'and so may someone with a house');
  giveDeed(a); assert.equal(ask(s.x, s.y).ok, false, 'with the deed the answer is about placing it');
  a.houseAway = 0; assert.equal(ask(s.x, s.y).ok, true); a.guest = true; assert.equal(ask(s.x, s.y).ok, false, 'a guest may not');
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
  assert.ok(out.some(m => m[0] === b && m[2] && m[2].k === 'house' && m[2].op === 'door' && m[2].open === true && m[2].by === a.nid), 'those near hear the door');
  // PL-05-06: one far off is told when it comes near, how the door stands then; a hidden character's door does not say who
  const far = hjoin(w, 'Far', q.x + 200, q.y + 200); w.step(); out.length = 0; const heard = () => out.filter(m => m[0] === far && m[2] && m[2].k === 'house' && m[2].op === 'door').map(m => m[2]);
  assert.equal(hdoor(w, 'Lord', h.id, false), null); a.hidden = true; assert.equal(hdoor(w, 'Lord', h.id, true), null); a.hidden = false;
  assert.equal(out.filter(m => m[0] === b && m[2] && m[2].op === 'door').at(-1)![2].by, undefined); assert.deepEqual(heard(), []);
  far.s.x = q.x + 8; far.s.y = q.y + 8; w.step(); assert.deepEqual(heard(), [{ k: 'house', op: 'door', id: h.id, open: true, late: true }]); w.remove('Far');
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

/* ---------- MP-08h-04: lock downs and secure containers ---------- */
const giveItem = (a: Actor, id: string, qty = 1) => { const it = SF.newItem(id, qty, null); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
/* placed, and its row in the store (the placing write committed) */
async function stored(skip: number) { const env = placed(skip); await env.store.insertIn(null as any, env.h); return env; }
const inPack = (a: Actor, sid: string) => a.ch.pack.items.some((i: any) => i.sid === sid);
/* everything a write of this character carries, then its commit (as the gateway does) */
async function commit(env: { w: World; store: MemoryHouseStore }, name: string) { const l = env.w.houseItemWrites(name); await env.store.itemsIn(null as any, l); env.w.houseItemsWritten(l); return l; }

test('MP-08h-04 protocol: the contents ops are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111', it = '22222222-2222-4222-8222-222222222222';
  for (const p of [{ op: 'storage', id }, { op: 'down', id, item: it }, { op: 'release', id, item: it }, { op: 'take', id, item: it }, { op: 'secure', id, item: it }, { op: 'secure', id, item: it, access: 'friend' },
    { op: 'access', id, box: it, access: 'anyone' }, { op: 'put', id, box: it, item: it }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'down', id }, { op: 'down', id, item: 'x' }, { op: 'secure', id, item: it, access: 'king' }, { op: 'access', id, box: it }, { op: 'put', id, item: it }, { op: 'take', id, item: it, qty: 2 }, { op: 'storage', id, item: it }, { op: 'down', item: it }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-04: the shared rules for lock downs and secures', () => {
  const def = (id: string) => SF.ITEMS[id], it = (id: string) => ({ id, qty: 1 });
  const base = { role: 'owner' as const, inside: true, plan: 'cottage_timber', used: { down: 0, secure: 0 } };
  assert.equal(H.downRefusal({ ...base, it: it('dagger'), def: def('dagger') }), null);
  assert.match(H.downRefusal({ ...base, role: 'friend', it: it('dagger'), def: def('dagger') })!, /owner or a co-owner/);
  assert.match(H.downRefusal({ ...base, inside: false, it: it('dagger'), def: def('dagger') })!, /inside/);
  assert.match(H.downRefusal({ ...base, it: it('gold'), def: def('gold') })!, /bank/);
  assert.match(H.downRefusal({ ...base, used: { down: 40, secure: 0 }, it: it('dagger'), def: def('dagger') })!, /40 lock downs/);
  assert.match(H.downRefusal({ ...base, neglected: true, it: it('dagger'), def: def('dagger') })!, /upkeep/);
  assert.match(H.downRefusal({ ...base, secure: true, it: it('dagger'), def: def('dagger') })!, /container/);
  assert.equal(H.downRefusal({ ...base, secure: true, it: it('lockbox'), def: def('lockbox') }), null);
  assert.match(H.downRefusal({ ...base, secure: true, used: { down: 0, secure: 1 }, it: it('lockbox'), def: def('lockbox') })!, /1 secure container\b/);
  assert.equal(H.putRefusal({ role: 'friend', access: 'friend', inside: true, n: 0, it: it('dagger'), def: def('dagger') }), null);
  assert.match(H.putRefusal({ role: 'friend', access: 'coowner', inside: true, n: 0, it: it('dagger'), def: def('dagger') })!, /locked to you/);
  assert.match(H.putRefusal({ role: 'anyone', access: 'anyone', inside: true, n: H.STORE.BOX, it: it('dagger'), def: def('dagger') })!, /full/);
  assert.match(H.putRefusal({ role: 'banned', access: 'anyone', inside: true, n: 0, it: it('dagger'), def: def('dagger') })!, /locked to you/);
  assert.match(H.putRefusal({ role: 'owner', access: 'owner', inside: true, n: 0, it: it('lockbox'), def: def('lockbox') })!, /container/);
  assert.deepEqual(H.storeUsed([{ st: 'down' }, { st: 'secure' }, { st: 'in' }, { st: 'down' }]), { down: 2, secure: 1 });
});

test('MP-08h-04: lock down and release move the item between the backpack and the house, once; others see where it stands', async () => {
  const env = await stored(20); const { w, a, h, s, store, out } = env;
  const dagger = giveItem(a, 'dagger'), gold = giveItem(a, 'gold', 50);
  assert.match(w.house('Lord', { op: 'down', id: h.id, item: dagger.sid })!, /inside/, 'from outside the door');
  inside(w, a, s);
  assert.match(w.house('Lord', { op: 'down', id: h.id, item: gold.sid })!, /bank/);
  assert.match(w.house('Lord', { op: 'down', id: h.id, item: uid() })!, /not in your backpack/);
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dagger.sid }), null);
  assert.equal(inPack(a, dagger.sid), false); assert.equal(h.store.get(dagger.sid)!.st, 'down');
  assert.equal((w.housesStanding('realm')[0] as any).t, undefined, 'never in the realm-wide view (review M1)');
  const th = lastHouse(out, a, 'things'); assert.deepEqual(th.t, [{ d: 'dagger', x: Math.round(a.s.x * 100) / 100, y: Math.round(a.s.y * 100) / 100 }], 'those inside see what stands where (no ids)');
  assert.ok(w.houseItemsDue('Lord'));
  const l = await commit(env, 'Lord'); assert.equal(l.length, 1); assert.equal(l[0].row!.st, 'down');
  assert.equal(w.houseItemsDue('Lord'), false); assert.equal(store.items.length, 1); assert.equal(store.items[0].state, 'down');
  const rows = env.L.takeCharacter('Lord'); assert.ok(rows.some(r => r.op === 'house.down' && r.items.some((m: any) => m.sid === dagger.sid && m.to === 'house:' + h.id)), 'journaled');
  // release: back into the pack, the row deleted
  assert.equal(w.house('Lord', { op: 'release', id: h.id, item: dagger.sid }), null);
  assert.ok(inPack(a, dagger.sid)); assert.equal(h.store.size, 0);
  const l2 = await commit(env, 'Lord'); assert.equal(l2[0].row, null); assert.equal(store.items.length, 0);
  assert.match(w.house('Lord', { op: 'release', id: h.id, item: dagger.sid })!, /not locked down/, 'never twice');
});

test('MP-08h-04: only the owner and co-owners lock down and release; the plan caps lock downs; the dead and the far cannot', async () => {
  const env = await stored(21); const { w, a, h, s } = env;
  const f = hjoin(w, 'Pal', s.st.x, s.st.y), c = hjoin(w, 'Coo', s.st.x, s.st.y);
  h.lists.friends.push('Pal'); h.lists.coowners.push('Coo'); inside(w, a, s); inside(w, f, s); inside(w, c, s);
  const fd = giveItem(f, 'dagger'); assert.match(w.house('Pal', { op: 'down', id: h.id, item: fd.sid })!, /owner or a co-owner/);
  const cd = giveItem(c, 'dagger'); assert.equal(w.house('Coo', { op: 'down', id: h.id, item: cd.sid }), null);
  assert.match(w.house('Lord', { op: 'release', id: h.id, item: cd.sid })!, /still being saved/, 'the co-owner\'s change is theirs until written');
  await commit(env, 'Coo');
  assert.match(w.house('Pal', { op: 'release', id: h.id, item: cd.sid })!, /owner or a co-owner/);
  a.s.x = s.x + .5; a.s.y = s.y + .5; (w as any).place(a); const far = h.store.get(cd.sid)!; far.x = s.x + 4.5; far.y = s.y + 5.5;
  assert.match(w.house('Lord', { op: 'release', id: h.id, item: cd.sid })!, /Walk up/);
  inside(w, a, s); far.x = a.s.x; far.y = a.s.y;
  assert.equal(w.house('Lord', { op: 'release', id: h.id, item: cd.sid }), null, 'the owner may release a co-owner\'s lock down'); assert.ok(inPack(a, cd.sid));
  for (let n = 0; n < 40; n++) { const it = giveItem(a, 'bandage'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: it.sid }), null); }
  const more = giveItem(a, 'bandage'); assert.match(w.house('Lord', { op: 'down', id: h.id, item: more.sid })!, /40 lock downs/);
  a.ghost = true; assert.match(w.house('Lord', { op: 'release', id: h.id, item: [...h.store.keys()][0] })!, /dead/); a.ghost = false;
});

test('MP-08h-04: a secure container opens by its access level; contents in and out; it must be empty to release', async () => {
  const env = await stored(22); const { w, a, h, s, store } = env;
  const f = hjoin(w, 'Pal', s.st.x, s.st.y), x = hjoin(w, 'Stranger', s.st.x, s.st.y); h.lists.friends.push('Pal');
  inside(w, a, s); inside(w, f, s); inside(w, x, s);
  const b0 = SF.count(a.ch.pack, 'bandage'), box = giveItem(a, 'lockbox'), ring = giveItem(a, 'dagger', 1), fpot = giveItem(f, 'bandage', 5);
  assert.match(w.house('Lord', { op: 'secure', id: h.id, item: ring.sid })!, /container/);
  assert.equal(w.house('Lord', { op: 'secure', id: h.id, item: box.sid }), null);
  assert.equal(h.store.get(box.sid)!.acc, 'coowner', 'co-owners by default');
  const box2 = giveItem(a, 'lockbox'); assert.match(w.house('Lord', { op: 'secure', id: h.id, item: box2.sid })!, /1 secure container/);
  assert.equal(w.house('Lord', { op: 'put', id: h.id, box: box.sid, item: ring.sid }), null); assert.equal(inPack(a, ring.sid), false);
  assert.match(w.house('Pal', { op: 'put', id: h.id, box: box.sid, item: fpot.sid })!, /locked to you/);
  assert.match(w.house('Pal', { op: 'take', id: h.id, item: ring.sid })!, /locked to you/);
  w.houseStorage('Pal', h.id); let sv = lastHouse(env.out, f, 'storage').s; assert.equal(sv.boxes.length, 0, 'a friend does not even see a co-owners\' box');
  w.houseStorage('Lord', h.id); sv = lastHouse(env.out, a, 'storage').s; assert.equal(sv.boxes[0].in.length, 1); assert.equal(sv.items.length, 0); assert.equal(sv.secure, 1);
  await commit(env, 'Lord');
  assert.equal(w.house('Lord', { op: 'access', id: h.id, box: box.sid, access: 'friend' }), null); await commit(env, 'Lord');
  assert.equal(w.house('Pal', { op: 'put', id: h.id, box: box.sid, item: fpot.sid }), null);
  assert.equal(w.house('Pal', { op: 'take', id: h.id, item: ring.sid }), null, 'a friend takes what the owner left'); assert.ok(inPack(f, ring.sid));
  assert.match(w.house('Stranger', { op: 'take', id: h.id, item: fpot.sid })!, /locked to you|still being saved/);
  await commit(env, 'Pal');
  assert.match(w.house('Stranger', { op: 'take', id: h.id, item: fpot.sid })!, /locked to you/);
  assert.match(w.house('Pal', { op: 'access', id: h.id, box: box.sid, access: 'anyone' })!, /owner or a co-owner/);
  assert.match(w.house('Lord', { op: 'release', id: h.id, item: box.sid })!, /Empty it/);
  assert.equal(w.house('Lord', { op: 'take', id: h.id, item: fpot.sid }), null); assert.equal(w.house('Lord', { op: 'release', id: h.id, item: box.sid }), null);
  await commit(env, 'Lord'); assert.equal(store.items.length, 0, 'nothing left in the house rows');
  assert.ok(inPack(a, box.sid)); assert.equal(SF.count(a.ch.pack, 'bandage'), b0 + 5, 'the bandages are back (joined to a stack in the pack)');
});

test('MP-08h-04: what a house holds comes back after a restart; a row a character also holds is the character\'s', async () => {
  const env = await stored(23); const { w, a, h, s, store } = env; inside(w, a, s);
  const dag = giveItem(a, 'dagger'), box = giveItem(a, 'lockbox'), bd = giveItem(a, 'bandage', 7);
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dag.sid }), null);
  assert.equal(w.house('Lord', { op: 'secure', id: h.id, item: box.sid, access: 'owner' }), null);
  assert.equal(w.house('Lord', { op: 'put', id: h.id, box: box.sid, item: bd.sid }), null);
  await commit(env, 'Lord'); assert.equal(store.items.length, 3);
  for (const r of store.rows) { r.owner_id = uid(); r.account_id = uid(); }   // the loader wants real ids (the test's characters are named)
  const { w: w2 } = hworld(store); await w2.loadHouses('realm');
  const h2 = w2.housesOf('realm').get(h.id)!; assert.equal(h2.store.size, 3);
  assert.equal(h2.store.get(bd.sid)!.box, box.sid); assert.equal(h2.store.get(bd.sid)!.it.qty, 7); assert.equal(h2.store.get(box.sid)!.acc, 'owner');
  store.held.add(dag.sid); store.items.push({ id: uid(), house_id: h.id, item_def: 'bandage', qty: 1, props: {}, state: 'secure', container: uid(), access: null, x: null, y: null });
  const { w: w3 } = hworld(store); const r = await w3.loadHouses('realm');
  const h3 = w3.housesOf('realm').get(h.id)!; assert.equal(h3.store.has(dag.sid), false, 'held by a character'); assert.equal(h3.store.size, 2);
  assert.ok(r.skipped.some(x => /container that is not there/.test(x.why)));
});

test('MP-08h-04: a failed write keeps the change for the retry; a store refusing an unknown house rolls back', async () => {
  const env = await stored(24); const { w, a, h, s, store } = env; inside(w, a, s);
  const dag = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dag.sid }), null);
  store.fail = true; const l = w.houseItemWrites('Lord'); await assert.rejects(store.itemsIn(null as any, l)); store.fail = false;
  assert.ok(w.houseItemsDue('Lord'), 'still owed after a failure'); await commit(env, 'Lord'); assert.equal(w.houseItemsDue('Lord'), false);
  await assert.rejects(store.itemsIn(null as any, [{ house: uid(), realmId: 'realm', sid: uid(), rev: 1, row: { def: 'dagger', qty: 1, props: {}, st: 'down', x: 1, y: 1 } }]), /not in this realm/);
  await assert.rejects(store.itemsIn(null as any, [{ house: h.id, realmId: 'other', sid: uid(), rev: 1, row: { def: 'dagger', qty: 1, props: {}, st: 'down', x: 1, y: 1 } }]), /not in this realm/);
  // a newer change while the first is in flight: the first's commit leaves the newer one owed
  const dag2 = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dag2.sid }), null);
  const first = w.houseItemWrites('Lord'); assert.equal(w.house('Lord', { op: 'release', id: h.id, item: dag2.sid }), null);
  await store.itemsIn(null as any, first); w.houseItemsWritten(first); assert.ok(w.houseItemsDue('Lord'), 'the release is still owed');
  await commit(env, 'Lord'); assert.equal(store.items.some(r => r.id === dag2.sid), false);
});

test('MP-08h-04 review fixes: lock downs shown only inside; a co-owner cannot make an owner-only box; no release over another\'s unsaved take', async () => {
  const env = await stored(25); const { w, a, h, s, out } = env;
  const c = hjoin(w, 'Coo', s.st.x, s.st.y), far = hjoin(w, 'Far', s.st.x + 30, s.st.y + 30); h.lists.coowners.push('Coo');
  inside(w, a, s); inside(w, c, s); w.houseSeeThings(c);
  const box = giveItem(c, 'lockbox'); assert.match(w.house('Coo', { op: 'secure', id: h.id, item: box.sid, access: 'owner' })!, /owner alone/);
  assert.equal(w.house('Coo', { op: 'secure', id: h.id, item: box.sid, access: 'coowner' }), null);
  assert.ok(lastHouse(out, c, 'things'), 'the co-owner inside sees it'); assert.equal(lastHouse(out, far, 'things'), undefined, 'someone far away is never told');
  const bd = giveItem(c, 'dagger'); assert.equal(w.house('Coo', { op: 'put', id: h.id, box: box.sid, item: bd.sid }), null);
  out.length = 0; w.sendHouseThings('Coo'); assert.ok(lastHouse(out, c, 'things'), 'a page reloaded inside is shown the furniture again'); w.sendHouseThings('Far'); assert.equal(lastHouse(out, far, 'things'), undefined);
  await commit(env, 'Coo');
  assert.equal(w.house('Coo', { op: 'take', id: h.id, item: bd.sid }), null);   // the take is not written yet
  assert.match(w.house('Lord', { op: 'release', id: h.id, item: box.sid })!, /still being saved/, 'the box waits for the co-owner\'s take to be written');
  await commit(env, 'Coo'); assert.equal(w.house('Lord', { op: 'release', id: h.id, item: box.sid }), null);
});

/* ---------- MP-08h-05: upkeep, the visit clock and the fall (docs/design/HOUSING.md section 7) ---------- */
import { houseClockSystem, houseFromRow } from '../../../server/src/world/housing';
const FEE = H.upkeep('cottage_timber');
const bankGold = (a: Actor) => SF.count(a.ch.bank, 'gold');
const setBank = (a: Actor, n: number) => { const g = bankGold(a); if (g) SF.removeQty(a.ch.bank, 'gold', g); if (n) { const it = SF.newItem('gold', n, null); it.sid = uid(); a.ch.bank.items.push(it); } };
const setPack = (a: Actor, n: number) => { const g = SF.count(a.ch.pack, 'gold'); if (g) SF.removeQty(a.ch.pack, 'gold', g); if (n) giveItem(a, 'gold', n); };
/* a placed house on a clock the test moves (t, realm seconds), its row in the memory store and the pass allowed to run */
async function kept(skip: number) {
  const env = await stored(skip); const clock = { t: env.h.up.placed }; env.w.houseWall = () => clock.t * 1000; (env.w as any).housesLoaded.add('realm'); env.L.takeCharacter('Lord');
  return Object.assign(env, { clock });
}

test('Rune Recall and a Rune Gate into a house show its furniture at once, without a step; leaving by spell forgets it', async () => {
  const env = await stored(26); const { w, a, h, s, out } = env, ww = w as any; ww.populations.get('realm')?.clear();
  inside(w, a, s); const dagger = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dagger.sid }), null); await commit(env, 'Lord');
  const home = { x: a.s.x, y: a.s.y }, away = { x: s.st.x, y: s.st.y };
  a.ch.skills.magery.v = 1000; const rune = giveItem(a, 'rune'), out1 = giveItem(a, 'rune'); rune.mark = { x: home.x, y: home.y, name: 'Home' }; out1.mark = { x: away.x, y: away.y, name: 'Away' };
  const cast = (id: string, cmd: any) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; out.length = 0; assert.equal(w.cast('Lord', { op: 'release', ...cmd }), null); };
  cast('magery.32', { rune: out1.sid }); assert.equal(a.houseIn, undefined, 'outside again'); assert.equal(lastHouse(out, a, 'things'), undefined);
  cast('magery.32', { rune: rune.sid }); assert.ok(Math.hypot(a.s.x - home.x, a.s.y - home.y) < 1); assert.ok(lastHouse(out, a, 'things')?.t.some((o: any) => o.d === 'dagger'), 'recalled home: the dagger is there');
  cast('magery.32', { rune: out1.sid }); cast('magery.52', { rune: rune.sid });
  const gate = out.find(m => m[1] === 'combat' && m[2].k === 'gate')![2]; out.length = 0; assert.equal(w.gate('Lord', gate.id), null); assert.ok(lastHouse(out, a, 'things'), 'through a gate');
});

test('MP-08h-05 protocol: prepay and pay are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok, id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'pay', id }, { op: 'prepay', id }, { op: 'prepay', id, gold: 1400 }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'pay', id, gold: 5 }, { op: 'prepay', id, gold: 0 }, { op: 'prepay', id, gold: 1.5 }, { op: 'prepay', id, gold: -3 }, { op: 'prepay', id, gold: '9' }, { op: 'prepay', id: 'x' }, { op: 'pay' }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-05: the weekly fee comes from the purse, then the bank, all or nothing; one housing row; the house rides the owner\'s write', async () => {
  const env = await kept(40); const { w, a, h, L, clock, out } = env; const t0 = clock.t;
  setBank(a, 0); setPack(a, FEE + 100);
  assert.equal(w.house('Lord', { op: 'prepay', id: h.id, gold: FEE }), null);
  assert.equal(h.up.purse, FEE); assert.equal(SF.count(a.ch.pack, 'gold'), 100);
  let rows = L.takeCharacter('Lord'); const pre = rows.find(r => r.op === 'house.prepay')!; assert.ok(pre);
  assert.equal(pre.gold, 0, 'a move, not a sink'); assert.deepEqual(pre.moves, { Lord: -FEE, ['house:' + h.id]: FEE });
  assert.ok(w.houseWrites('Lord').includes(h), 'the purse rides the payer\'s write'); w.housesWritten(w.houseWrites('Lord'));
  assert.equal(w.house('Lord', { op: 'prepay', id: h.id, gold: 9 * FEE }), null); assert.equal(h.up.purse, FEE + 100, 'only what the pack holds'); L.takeCharacter('Lord'); w.housesWritten(w.houseWrites('Lord'));
  // week 1: the purse pays
  clock.t = t0 + H.WEEK + 5; let r = w.housePass('realm', new Map());
  assert.equal(h.up.purse, 100); assert.equal(h.up.unpaid, 0); assert.equal(r.write.length, 0); assert.equal(r.fell.length, 0);
  rows = L.takeCharacter('Lord'); assert.equal(rows.length, 1); assert.equal(rows[0].op, 'house.upkeep'); assert.equal(rows[0].category, 'housing');
  assert.equal(rows[0].gold, -FEE); assert.deepEqual(rows[0].moves, { ['house:' + h.id]: -FEE });
  assert.ok(w.houseWrites('Lord').includes(h)); w.housesWritten(w.houseWrites('Lord'));
  // week 2: the purse's 100 and the bank's rest
  setBank(a, FEE * 2); clock.t += H.WEEK; w.housePass('realm', new Map());
  assert.equal(h.up.purse, 0); assert.equal(bankGold(a), FEE * 2 - (FEE - 100));
  rows = L.takeCharacter('Lord'); assert.deepEqual(rows[0].moves, { Lord: -(FEE - 100), ['house:' + h.id]: -100 }); assert.equal(rows[0].gold, -FEE);
  assert.match(lastHouse(out, a, 'upkeep').msg, /purse and your bank/);
  w.housesWritten(w.houseWrites('Lord'));   // the owner's write carried it (a house still owed waits for the next pass)
  // week 3: not enough anywhere: nothing taken, the week is unpaid, the owner hears
  setBank(a, FEE - 1); clock.t += H.WEEK; w.housePass('realm', new Map());
  assert.equal(h.up.unpaid, 1); assert.equal(bankGold(a), FEE - 1, 'all or nothing'); assert.equal(L.takeCharacter('Lord').length, 0);
  assert.match(lastHouse(out, a, 'upkeep').msg, /owes 1 week of upkeep \(1,200 gold\)/);
  w.houseSign('Lord', h.id); const up = lastHouse(out, a, 'sign').s.up; assert.equal(up.unpaid, 1); assert.equal(up.owed, FEE); assert.equal(up.week, FEE);
  const x = hjoin(w, 'Passer', a.s.x, a.s.y); w.houseSign('Passer', h.id); assert.equal(lastHouse(out, x, 'sign').s.up, undefined, 'a stranger sees the condition, not the purse');
  assert.match(w.house('Passer', { op: 'pay', id: h.id })!, /owner or a co-owner/);
  // pay at the sign: backpack, then bank
  setPack(a, 1); assert.equal(w.house('Lord', { op: 'pay', id: h.id }), null);
  assert.equal(h.up.unpaid, 0); assert.equal(bankGold(a) + SF.count(a.ch.pack, 'gold'), 0);
  rows = L.takeCharacter('Lord'); assert.equal(rows[0].op, 'house.upkeep'); assert.equal(rows[0].gold, -FEE); assert.equal(rows[0].category, 'housing');
  assert.match(w.house('Lord', { op: 'pay', id: h.id })!, /Nothing is owed/);
});

test('MP-08h-05: an owner away pays by a promise on the bank the database holds; it leaves the bank when they come back', async () => {
  const env = await kept(41); const { w, a, h, L, clock, s } = env; const t0 = clock.t;
  setPack(a, 200); assert.equal(w.house('Lord', { op: 'prepay', id: h.id }), null); w.housesWritten(w.houseWrites('Lord')); L.takeCharacter('Lord');
  w.remove('Lord');
  clock.t = t0 + H.WEEK + 1;
  assert.deepEqual(w.houseBanksWanted('realm'), ['Lord']);
  let r = w.housePass('realm', new Map()); assert.equal(r.write.length, 0, 'the bank was not read: the house waits'); assert.equal(h.up.unpaid, 0); assert.equal(h.up.purse, 200);
  r = w.housePass('realm', new Map([['Lord', FEE * 3]]));
  assert.equal(h.up.purse, 0); assert.equal(h.up.debt, FEE - 200); assert.equal(h.up.unpaid, 0); assert.deepEqual(r.write, [h]);
  const sys = L.takeSys('realm', 'house:' + h.id); assert.equal(sys.length, 1); assert.equal(sys[0].gold, -200, 'only the purse leaves now'); assert.deepEqual(sys[0].moves, { ['house:' + h.id]: -200 });
  const snap = w.houseRealmSnap('realm', h.id)!; assert.equal(snap.h.up.debt, FEE - 200); w.houseRealmWritten([{ id: h.id, realmId: 'realm', rev: snap.h.rev, up: snap.up }], true);
  assert.equal(w.housePass('realm', new Map([['Lord', FEE * 3]])).write.length, 0, 'nothing new: no write');
  // another week: the promise counts against what the bank holds
  clock.t += H.WEEK; w.housePass('realm', new Map([['Lord', FEE + 10]])); assert.equal(h.up.unpaid, 1, 'the bank holds 10 more than the debt: not a week');
  // back: the debt leaves the bank, journaled on the character with the house
  const ch = builder(); const g = SF.newItem('gold', FEE * 3, null); g.sid = uid(); ch.bank.items = ch.bank.items.filter((i: any) => i.id !== 'gold'); ch.bank.items.push(g);
  const b = hjoin(w, 'Lord', s.st.x, s.st.y, 'acc-Lord', ch);
  assert.equal(bankGold(b), FEE * 3 - (FEE - 200)); assert.equal(h.up.debt, 0);
  const rows = L.takeCharacter('Lord'); assert.equal(rows[0].op, 'house.upkeep'); assert.equal(rows[0].gold, -(FEE - 200)); assert.deepEqual(rows[0].moves, { Lord: -(FEE - 200) });
  assert.ok(w.houseWrites('Lord').includes(h), 'the house row goes with that bank');
  assert.ok(env.out.some(m => m[0] === b && m[2].k === 'house' && m[2].op === 'upkeep' && m[2].warn && /owes 1 week/.test(m[2].msg)), 'the login warning');
});

test('MP-08h-05: four unpaid weeks: the house falls; what it held lies in ruins, in transit until the fall is written', async () => {
  const env = await kept(42); const { w, a, h, L, clock, s, store } = env; const t0 = clock.t; w.setTransitTracking(true);
  inside(w, a, s); const dag = giveItem(a, 'dagger'), box = giveItem(a, 'lockbox'), bd = giveItem(a, 'bandage', 3);
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dag.sid }), null); assert.equal(w.house('Lord', { op: 'secure', id: h.id, item: box.sid }), null);
  assert.equal(w.house('Lord', { op: 'put', id: h.id, box: box.sid, item: bd.sid }), null); await commit(env, 'Lord');
  setPack(a, 300); assert.equal(w.house('Lord', { op: 'prepay', id: h.id, gold: 300 }), null); w.housesWritten(w.houseWrites('Lord')); L.takeCharacter('Lord');
  w.remove('Lord'); const x = hjoin(w, 'Scav', s.x + 2.5, s.y + 3); const v = hjoin(w, 'Viewer', s.st.x + 6, s.st.y);
  clock.t = t0 + 3 * H.WEEK + 1; let r = w.housePass('realm', new Map([['Lord', 0]])); assert.equal(h.up.unpaid, 3); assert.equal(r.fell.length, 0);
  assert.equal(H.condition(h.up, clock.t).noNewLockdowns, true);
  clock.t = t0 + 4 * H.WEEK + 1; r = w.housePass('realm', new Map([['Lord', 0]]));
  assert.equal(r.fell.length, 1); const f = r.fell[0]; assert.equal(f.why, 'unpaid'); assert.equal(f.key, 'house:' + h.id);
  assert.equal(w.housesOf('realm').has(h.id), false, 'gone from the world');
  assert.ok(env.out.some(m => m[0] === v && m[2].k === 'house' && m[2].op === 'remove' && m[2].id === h.id), 'everyone sees it go');
  const piles = [...w.remains.values()].filter(r => f.piles.includes(r.id)); assert.equal(piles.length, 1);
  const got = piles[0].cont.items.map((i: any) => i.id).sort(); assert.deepEqual(got, ['bandage', 'dagger', 'gold', 'lockbox']);
  assert.equal(SF.count(piles[0].cont, 'gold'), 300, 'the purse falls with it');
  assert.ok(piles[0].expires - w.now >= H.RUINS_LIFE_S - 1, 'owner call 2026-12-13: the ruins lie an hour'); assert.ok(piles[0].name.startsWith(H.RUINS_PREFIX));
  const fall = L.takeSys('realm', f.key).find(e => e.op === 'house.fall')!; assert.ok(fall); assert.equal(fall.gold, 0, 'a move to the ground');
  assert.deepEqual(fall.moves, { [f.key]: -300, ground: 300 }); assert.ok(fall.items.some((m: any) => m.sid === dag.sid && m.from === f.key && m.to === piles[0].id));
  assert.equal(w.houseRealmSnap('realm', h.id), null, 'no write of its own any more: the fall write takes it');
  // in transit: nobody takes from the ruins until the fall is written
  x.s.x = piles[0].s.x; x.s.y = piles[0].s.y + .5; (w as any).place(x);
  assert.match(w.item('Scav', { op: 'take', from: piles[0].nid, item: dag.sid } as any)!, /only just put down/);
  await store.realmTx(null as any, [fall], c => store.fallIn(c, f.id, f.realmId)); w.houseFallWritten(f, w.mark());
  assert.equal(store.rows.length, 0); assert.equal(store.items.length, 0, 'its items go with the row'); assert.deepEqual(store.fellIds, [h.id]);
  assert.equal(w.item('Scav', { op: 'take', from: piles[0].nid, item: dag.sid } as any), null, 'anyone\'s now'); assert.ok(inPack(x, dag.sid)); assert.equal(x.noto || 'innocent', 'innocent', 'no crime');
  // the account may place again at once
  (w as any).populations.get('realm')?.clear();   // no wandering creature on the plot
  const s2 = spot(46), b = hjoin(w, 'Lord', s2.st.x, s2.st.y); const deed = giveDeed(b); b.peaceAt = w.now - 20;
  assert.equal(w.house('Lord', { op: 'place', deed: deed.sid, x: s2.x, y: s2.y, side: 'S' }), null);
});

test('MP-08h-05: 90 days with no visit by the owner or a co-owner: it falls even if paid; a co-owner\'s visit keeps it, a friend\'s does not', async () => {
  const env = await kept(43); const { w, a, h, clock, s } = env; const t0 = clock.t;
  h.lists.coowners.push('Coo'); h.lists.friends.push('Pal'); w.remove('Lord');
  const rich = new Map([['Lord', 10 ** 7]]);
  clock.t = t0 + 61 * H.DAY; w.housePass('realm', rich); assert.equal(H.condition(h.up, clock.t).id, 'abandoned');
  const walk = (b: Actor) => { inside(w, b, s); (w as any).houseWalk(b, (w as any).worldOf('realm')); };   // what a step onto the floor does
  const p = hjoin(w, 'Pal', s.st.x, s.st.y); walk(p); assert.equal(h.up.visited, t0, 'a friend does not count');
  clock.t = t0 + 89 * H.DAY; assert.equal(w.housePass('realm', rich).fell.length, 0); assert.equal(H.condition(h.up, clock.t).id, 'close');
  const c = hjoin(w, 'Coo', s.st.x, s.st.y); walk(c);
  assert.equal(h.up.visited, clock.t, 'a co-owner came by');
  clock.t = t0 + 150 * H.DAY; let r = w.housePass('realm', rich); assert.equal(r.fell.length, 0); assert.equal(h.up.unpaid, 0, 'paid throughout');
  clock.t = h.up.visited + 90 * H.DAY + 1; r = w.housePass('realm', rich); assert.equal(r.fell.length, 1); assert.equal(r.fell[0].why, 'visit');
  void a;
});

test('MP-08h-05: the upkeep clock leaves out the time the realm was down', () => {
  const offs = new Map<string, number>(); const host = { houseClockOff: (r: string) => offs.get(r) ?? 0, setHouseClockOff: (r: string, o: number) => { offs.set(r, o); } };
  const sys = houseClockSystem(host, 'realm');
  sys.restore(null, 0); assert.equal(offs.get('realm'), 0);
  sys.restore({ version: 1, data: { off: 100 } }, 86400.4); assert.equal(offs.get('realm'), 86500);
  assert.deepEqual(sys.snapshot(), { off: 86500 });
  assert.throws(() => sys.restore({ version: 1, data: { off: -1 } }, 0), /bad offset/);
  const env = hworld(); env.w.houseWall = () => 1_000_000_000; env.w.setHouseClockOff('realm', 86400); assert.equal(env.w.houseClock('realm'), 1_000_000 - 86400);
});

test('MP-08h-05: a pile on a standing house\'s floor keeps (up to the loose cap); outside it decays as ever', async () => {
  const env = await kept(44); const { w, a, h, s } = env;
  inside(w, a, s); const d1 = giveItem(a, 'dagger');
  assert.equal(w.item('Lord', { op: 'drop', item: d1.sid } as any), null);
  const pile = [...w.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.sid === d1.sid))!; assert.ok(pile);
  pile.expires = w.now - 1; (w as any).decayStep(); assert.ok(w.remains.has(pile.nid), 'kept on the floor'); assert.ok(pile.expires > w.now);
  const b = hjoin(w, 'Walker', s.st.x + 8, s.st.y + 8); const d2 = giveItem(b, 'dagger'); assert.equal(w.item('Walker', { op: 'drop', item: d2.sid } as any), null);
  const out = [...w.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.sid === d2.sid))!; out.expires = w.now - 1; (w as any).decayStep(); assert.equal(w.remains.has(out.nid), false, 'outside: gone');
  const many = Array.from({ length: H.looseCap + 1 }, () => { const it = SF.newItem('bandage', 1, null); it.sid = uid(); return it; });
  const big = (w as any).addRemains('realm', { name: 'dropped items', items: many, x: s.x + 1.5, y: s.y + 1.5, sect: 0, life: 1, pile: true }); big.expires = w.now - 1; (w as any).decayStep();
  assert.equal(w.remains.has(big.nid), false, 'over the loose cap: it decays'); assert.ok(w.remains.has(pile.nid));
  void h;
});

test('MP-08h-05 review fixes: a busy house waits for the next pass; a realm write never takes a character\'s change; a fallen house\'s promise is still owed', async () => {
  const env = await kept(47); const { w, a, h, L, clock, s } = env; const t0 = clock.t;
  // M1: a prepay not yet written: the pass leaves the house alone, and a realm write would not take it
  setPack(a, FEE); assert.equal(w.house('Lord', { op: 'prepay', id: h.id, gold: FEE }), null); L.takeCharacter('Lord');
  clock.t = t0 + H.WEEK + 1; let r = w.housePass('realm', new Map()); assert.equal(h.up.purse, FEE, 'busy: next pass'); assert.equal(r.write.length, 0);
  assert.equal(w.houseRealmSnap('realm', h.id), null, 'the payer\'s write carries it');
  w.housesWritten(w.houseWrites('Lord')); r = w.housePass('realm', new Map()); assert.equal(h.up.purse, 0, 'paid once written');
  w.housesWritten(w.houseWrites('Lord')); L.takeCharacter('Lord');
  // L1: an owner with an unsaved trade waits too
  w.charBusy = () => true; setBank(a, FEE); clock.t += H.WEEK; w.housePass('realm', new Map()); assert.equal(bankGold(a), FEE); w.charBusy = () => false;
  // M2: away, weeks paid by promise, then 90 days without a visit: the promise outlives the house
  w.remove('Lord'); clock.t = t0 + 91 * H.DAY; r = w.housePass('realm', new Map([['Lord', 100 * FEE]]));
  assert.equal(r.fell.length, 1); const owed = w.houseDebtsOf('realm').get('Lord')!; assert.ok(owed && owed.gold > 0, 'kept');
  assert.deepEqual((w.houseDebtsPack('realm') as any).d[0].slice(0, 2), ['Lord', owed.gold]);
  const ch = builder(); ch.bank.items = ch.bank.items.filter((i: any) => i.id !== 'gold'); const g = SF.newItem('gold', 100 * FEE, null); g.sid = uid(); ch.bank.items.push(g);
  const b = hjoin(w, 'Lord', s.st.x + 20, s.st.y + 20, 'acc-Lord', ch); assert.equal(bankGold(b), 100 * FEE - owed.gold, 'taken once');
  const rows = L.takeCharacter('Lord'); assert.ok(rows.some(x => x.op === 'house.upkeep' && x.gold === -owed.gold));
  assert.ok(w.houseDebtDue('Lord')); assert.equal((w.houseDebtsPack('realm') as any).d.length, 1, 'other writers still save it');
  assert.equal((w.houseDebtsPack('realm', 'Lord') as any).d.length, 0, 'the owner\'s own write drops it'); w.houseDebtWritten('Lord'); assert.equal(w.houseDebtsOf('realm').size, 0);
});

/* ---------- MP-08h-06: demolish to a deed, transfer, the architect's buy-back ---------- */
import { deedBack } from '../../../server/src/world/economy';

test('MP-08h-06 protocol: demolish, transfer, accept and decline are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok, id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'demolish', id }, { op: 'transfer', id, nid: 7 }, { op: 'accept', id }, { op: 'decline', id }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'demolish' }, { op: 'transfer', id }, { op: 'transfer', id, nid: 0 }, { op: 'accept', id, nid: 3 }, { op: 'decline', id: 'x' }, { op: 'demolish', id, deed: id }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-06: the shared rules for demolish and transfer', () => {
  const base = { role: 'owner' as const, inside: true, combatAgo: 999, stored: 0 };
  assert.equal(H.demolishRefusal(base), null);
  assert.match(H.demolishRefusal({ ...base, role: 'coowner' })!, /Only the owner/);
  assert.match(H.demolishRefusal({ ...base, inside: false })!, /inside/);
  assert.match(H.demolishRefusal({ ...base, combatAgo: 10 })!, /fighting/);
  assert.match(H.demolishRefusal({ ...base, stored: 2 })!, /Release every lock down/);
  assert.match(H.demolishRefusal({ ...base, unpaid: 1 })!, /owes upkeep/);
  assert.match(H.demolishRefusal({ ...base, vendors: 1 })!, /vendors/);
  assert.match(H.demolishRefusal({ ...base, busy: true })!, /still being saved/);
  const t = { role: 'owner' as const, target: true, dist: 1, targetHouses: 0, targetKnown: true };
  assert.equal(H.transferRefusal(t), null);
  assert.match(H.transferRefusal({ ...t, dist: 5 })!, /within 3 m/);
  assert.match(H.transferRefusal({ ...t, targetHouses: 1 })!, /cannot take a house/);
  assert.match(H.demolishRefusal({ ...base, held: true })!, /Game Master/);
  assert.equal(H.weekSoFar(H.fresh('cottage_timber', 0), 0), 0); assert.equal(H.weekSoFar(H.fresh('cottage_timber', 0), H.WEEK / 2), FEE / 2); assert.equal(H.weekSoFar(H.fresh('cottage_timber', 0), 2 * H.WEEK), FEE);
  assert.match(H.transferRefusal({ ...t, self: true })!, /already yours/);
  assert.match(H.transferRefusal({ ...t, targetKnown: false })!, /just now/);
  assert.match(H.transferRefusal({ ...t, role: 'coowner' })!, /Only the owner/);
  assert.equal(H.buyBack('cottage_timber'), Math.floor(H.PLANS.cottage_timber.price * 0.7)); assert.equal(H.buyBack('tower_stone'), null, 'a later plan has no deed');
});

test('MP-08h-06: demolish folds the house back into its deed with the purse; the owner\'s write deletes the row', async () => {
  const env = await kept(50); const { w, a, h, s, store, L, out } = env;
  assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /inside/);
  inside(w, a, s);
  setPack(a, FEE); assert.equal(w.house('Lord', { op: 'prepay', id: h.id, gold: FEE }), null);
  assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /still being saved/, 'the prepay is not written yet');
  const pw = w.houseWrites('Lord'); await store.updateIn(null as any, pw[0]); w.housesWritten(pw.map(x => ({ id: x.id, realmId: x.realmId, rev: x.rev }))); L.takeCharacter('Lord');
  const c = hjoin(w, 'Coo', s.st.x, s.st.y); assert.match(w.house('Coo', { op: 'demolish', id: h.id })!, /Only the owner/);
  a.lastCombat = w.now; assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /fighting/); a.lastCombat = w.now - 61;
  const box = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: box.sid }), null); await commit(env, 'Lord');
  assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /Release every lock down/);
  assert.equal(w.house('Lord', { op: 'release', id: h.id, item: box.sid }), null); await commit(env, 'Lord'); L.takeCharacter('Lord');
  h.up.unpaid = 1; assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /owes upkeep/); h.up.unpaid = 0;
  h.held = true; assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /Game Master/, 'rows the loader skipped would go with it'); h.held = false;
  env.clock.t += H.WEEK / 2;   // review M1: half a week lived: half a week's fee is settled from the purse first
  const g0 = SF.count(a.ch.pack, 'gold') + bankGold(a);
  assert.equal(w.house('Lord', { op: 'demolish', id: h.id }), null);
  assert.equal(w.housesOf('realm').size, 0, 'the house is gone'); assert.equal(COL.houseAt(w.worldOf('realm'), s.x + 2.5, s.y + 3), false, 'and its floor');
  assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber') + SF.count(a.ch.bank, 'deed_cottage_timber'), 1, 'the deed is back, once');
  assert.equal(SF.count(a.ch.pack, 'gold') + bankGold(a), g0 + FEE - FEE / 2, 'the purse comes back, less the half week');
  const up = L.takeCharacter('Lord'); const uj = up.find(e => e.op === 'house.upkeep')!; assert.equal(uj.category, 'housing'); assert.equal(uj.gold, -FEE / 2); L.putBackCharacter('Lord', up);
  assert.equal(lastHouse(out, c, 'remove').id, h.id, 'everyone hears it');
  const j = L.takeCharacter('Lord').find(e => e.op === 'house.demolish')!; assert.ok(j); assert.equal(j.gold, 0); assert.equal(j.moves['house:' + h.id], -FEE / 2); assert.equal(j.moves.Lord, FEE / 2);
  assert.ok(j.items.some(i => i.def === 'deed_cottage_timber' && i.from === 'house:' + h.id && i.to === 'Lord'));
  const gone = w.houseDeletes('Lord'); assert.deepEqual(gone.map(x => x.id), [h.id]);
  await store.demolishIn(null as any, gone[0].id, gone[0].realmId, gone[0].owner); assert.equal(store.rows.length, 0); w.houseDeletesWritten('Lord', gone); assert.equal(w.houseDeletes('Lord').length, 0);
  // the account may place again with the deed it got back
  const deed = [...a.ch.pack.items, ...a.ch.bank.items].find((i: any) => i.id === 'deed_cottage_timber'); if (!a.ch.pack.items.includes(deed)) { a.ch.bank.items.splice(a.ch.bank.items.indexOf(deed), 1); a.ch.pack.items.push(deed); }
  a.s.x = s.st.x; a.s.y = s.st.y; (w as any).place(a); a.peaceAt = w.now - 20;
  assert.equal(w.house('Lord', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null, 'one house per account: free again');
});

test('MP-08h-06: a house is given away: offer, decline, accept; new lock and keys, lists cleared, the new owner\'s write carries it', async () => {
  const env = await kept(53); const { w, a, h, q, store, L, out } = env;
  const pal = hjoin(w, 'Pal', q.x + .8, q.y + .6), far = hjoin(w, 'Far', q.x + 6, q.y + 6);
  assert.equal(w.house('Lord', { op: 'list', id: h.id, list: 'friends', nid: pal.nid }), null); const lw = w.houseWrites('Lord'); await store.updateIn(null as any, lw[0]); w.housesWritten(lw.map(x => ({ id: x.id, realmId: x.realmId, rev: x.rev }))); L.takeCharacter('Lord');
  const oldKeys = keysOf(a.ch, h); assert.equal(oldKeys.length, 2);
  assert.match(w.house('Lord', { op: 'transfer', id: h.id, nid: far.nid })!, /within 3 m/);
  assert.match(w.house('Pal', { op: 'transfer', id: h.id, nid: a.nid })!, /Only the owner/);
  assert.match(w.house('Pal', { op: 'accept', id: h.id })!, /offer is gone/, 'no offer yet');
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid }), null);
  assert.match(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid })!, /Wait for an answer/, 'one offer at a time');
  const off = lastHouse(out, pal, 'offer'); assert.equal(off.id, h.id); assert.equal(off.from, 'Lord'); assert.equal(off.s, H.TRANSFER.OFFER_S);
  assert.match(w.house('Far', { op: 'accept', id: h.id })!, /offer is gone/, 'only the one offered');
  assert.equal(w.house('Pal', { op: 'decline', id: h.id }), null); assert.match(w.house('Pal', { op: 'accept', id: h.id })!, /offer is gone/);
  assert.equal(h.owner, 'Lord');
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid }), null);
  const rev0 = h.rev, key0 = h.flags.keyId; assert.equal(h.name, H.defaultName('Lord', h.plan), 'placed under its default name');
  assert.equal(w.house('Pal', { op: 'accept', id: h.id }), null);
  assert.equal(h.name, H.defaultName('Pal', h.plan), 'owner call 2026-12-13: a default name follows the new owner');
  assert.equal(h.owner, 'Pal'); assert.equal(h.account, 'acc-Pal'); assert.equal(h.ownerName, 'Pal'); assert.deepEqual(h.lists.friends, []);
  assert.notEqual(h.flags.keyId, key0, 'a new lock'); assert.equal(keysOf(pal.ch, h).length, 2, 'two keys for the new owner'); assert.equal(keysOf(a.ch, h).length, 0, 'the old keys open nothing');
  assert.equal(h.rev, rev0 + 1); assert.deepEqual(w.houseWrites('Pal').map(x => x.id), [h.id]); assert.equal(w.houseWrites('Lord').length, 0);
  assert.equal(lastHouse(out, far, 'add').h.owner, 'Pal', 'the realm sees the new owner');
  const j = L.takeCharacter('Pal').find(e => e.op === 'house.transfer')!; assert.ok(j); assert.equal(j.detail.from, 'Lord'); assert.equal(j.items.length, 2);
  assert.match(w.house('Lord', { op: 'name', id: h.id, name: 'Back' })!, /owner/, 'the old owner has no say now');
  const pw = w.houseWrites('Pal'); await store.updateIn(null as any, pw[0]); w.housesWritten(pw.map(x => ({ id: x.id, realmId: x.realmId, rev: x.rev })));
  assert.equal(store.rows[0].owner_id, 'Pal'); assert.equal(store.rows[0].account_id, 'acc-Pal'); assert.equal(h.xfer, null);
  assert.equal(store.rows[0].name, H.defaultName('Pal', h.plan), 'the new name is written with the owner');
  // an account that owns a house cannot be offered another
  const s2 = spot(59), pop2 = (w as any).populations.get('realm'); if (pop2) for (const c of [...pop2.creatures]) if (Math.hypot(c.s.x - s2.x - 4, c.s.y - s2.y - 4) < 14) pop2.banish(c);   // no wandering creature on the second plot either
  const b = hjoin(w, 'Bea', s2.st.x, s2.st.y); b.peaceAt = w.now - 20; const d2 = giveDeed(b);
  assert.equal(w.house('Bea', { op: 'place', deed: d2.sid, x: s2.x, y: s2.y, side: 'S' }), null); w.housesWritten(w.houseWrites('Bea'));
  b.s.x = pal.s.x + .5; b.s.y = pal.s.y; (w as any).place(b);
  assert.match(w.house('Pal', { op: 'transfer', id: h.id, nid: b.nid })!, /cannot take a house/);
});

test('MP-08h-06: the database refuses a transfer (their account owns a house elsewhere): everything goes back', async () => {
  const env = await kept(56); const { w, a, h, q, store, L, out } = env;
  store.rows.push({ id: uid(), realm_id: 'other', account_id: 'acc-Twin', owner_id: 'tw', plan: 'cottage_timber', x: 1000, y: 1000, side: 'S', name: 'Old', lists: {}, upkeep: {}, flags: {}, rev: 1 });
  const t = hjoin(w, 'Twin', q.x + .8, q.y + .6); w.setHouseAway('Twin', 0);   // the hello did not see it (another process, the same moment)
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: t.nid }), null); assert.equal(w.house('Twin', { op: 'accept', id: h.id }), null);
  const key1 = h.flags.keyId; assert.equal(keysOf(t.ch, h).length, 2);
  const pw = w.houseWrites('Twin'); await assert.rejects(store.updateIn(null as any, pw[0]), (e: any) => isHouseTaken(e) && e.houseId === h.id);
  assert.equal(w.houseRefused(h.id, t), true);
  assert.equal(h.name, H.defaultName('Lord', h.plan), 'the name goes back too');
  assert.equal(h.owner, 'Lord'); assert.equal(h.account, 'acc-Lord'); assert.notEqual(h.flags.keyId, key1); assert.equal(keysOf(a.ch, h).length, 2, 'the old keys work again');
  assert.equal([...t.ch.pack.items, ...t.ch.bank.items].filter((i: any) => i.id === LOCKS.KEY && i.keyId === key1).length, 0, 'the new keys went back');
  assert.equal(L.takeCharacter('Twin').filter(e => e.op === 'house.transfer').length, 0, 'and the journal row');
  assert.equal(w.houseWrites('Twin').length, 0); assert.ok(lastHouse(out, t, 'refused'));
  assert.equal(store.rows.find(r => r.id === h.id)!.owner_id, 'Lord');
});

test('MP-08h-06: the architect buys a deed back at 70 %; no other shop does', () => {
  const { w, L } = hworld(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(k => k.post.role === 'architect')!; const p = COL.nearestStand(TT.world, k.s.x, k.s.y + 1.2, 6)!; const a = hjoin(w, 'Seller', p.x, p.y);
  const d = giveDeed(a); const g0 = SF.count(a.ch.pack, 'gold');
  assert.equal(deedBack(SF, k.post, d), H.buyBack('cottage_timber'));
  const other = ECO.posts.find((x: any) => x.kind === 'shop' && x.role !== 'architect'); assert.equal(deedBack(SF, other!, d), null);
  assert.equal(w.counter('Seller', { op: 'sell', at: k.nid, item: d.sid }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + H.buyBack('cottage_timber')!); assert.equal(SF.count(a.ch.pack, 'deed_cottage_timber'), 0);
  const j = L.takeCharacter('Seller').find(e => e.op === 'counter.sell')!; assert.equal(j.category, 'shop_sell'); assert.equal(j.gold, H.buyBack('cottage_timber'));
});

/* bug 2026-12-14 (offline v0.307 paid 1 gold a deed): every placeable deed, sold at the counter online, pays exactly 70 % of its plan's
   price (whole percent, so a granite hall is 58,800, not 58,799 from 84,000 × 0.7), one journal row each, and buying then selling loses
   the other 30 % (no gold source). The offline game pays the same number (tests/housing-smoke/deed-buyback.py). */
test('deed buy-back: all six deeds pay 70 % of the price online, journalled, never more than they cost', () => {
  const { w, L } = hworld(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(k => k.post.role === 'architect')!; const p = COL.nearestStand(TT.world, k.s.x, k.s.y + 1.2, 6)!; const a = hjoin(w, 'Estate', p.x, p.y);
  const plans = Object.keys(H.PLANS).filter(id => !H.PLANS[id].later); assert.equal(plans.length, 6);
  for (const pid of plans) {
    const both = () => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold'), d = giveDeed(a, pid), g0 = both(), want = H.PLANS[pid].price * 7 / 10;
    assert.ok(Number.isSafeInteger(want)); assert.equal(H.buyBack(pid), want, pid); assert.equal(deedBack(SF, k.post, d), want, pid);
    assert.equal(w.counter('Estate', { op: 'sell', at: k.nid, item: d.sid }), null, pid);
    assert.equal(both() - g0, want, pid + ' paid in full (QA 12-17 F3: what the backpack cannot carry goes to the bank)'); assert.ok(SF.EQ.capFor(a.ch).kg - SF.containerKg(a.ch.pack) >= -1e-9, pid + ': never past the limit'); assert.equal(SF.count(a.ch.pack, 'deed_' + pid), 0);
    assert.ok(H.PLANS[pid].price - want > 0, pid + ': buying then selling loses gold');
    const j = L.takeCharacter('Estate').filter(e => e.op === 'counter.sell'); assert.equal(j.length, 1); assert.equal(j[0].category, 'shop_sell'); assert.equal(j[0].gold, want);
  }
  assert.equal(H.buyBack('longhouse_l'), 98000); assert.equal(H.buyBack('hall_granite'), 58800);
});

/* ---------- MP-08h-06 (UOR-3g): a furnished house sold through the secure trade window with its title deed ---------- */
import { TRADE, HOUSE_TRADE_LINES } from '../../../server/src/world/trade';
const lastTrade = (out: [Actor, string, any][], a: Actor) => [...out].reverse().find(m => m[0] === a && m[1] === 'trade')?.[2];
/* Lord's saved cottage with a lock down in it, and a buyer beside him with gold; a trade open between them */
async function sale(skip: number, buyer = 'Pal', account?: string) {
  TRADE.settle = 0;
  const env = await kept(skip); const { w, a, h, s, q, L, store } = env; const pairs: [string, string][] = []; w.onPair = (x, y) => pairs.push([x.characterId, y.characterId]);
  const race = { hide: false };   // hide: the read of the buyer's houses elsewhere misses one placed a moment later (the race the database settles)
  w.houseAwayCheck = id => { const o = w.actors.get(id)!; w.setHouseAway(id, race.hide ? 0 : store.rows.filter(r => r.account_id === o.accountId && r.realm_id !== 'realm').length); };
  inside(w, a, s); const vase = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: vase.sid }), null); await commit(env, 'Lord'); L.takeCharacter('Lord');
  a.s.x = q.x; a.s.y = q.y + .4; (w as any).place(a);
  const b = hjoin(w, buyer, q.x + .8, q.y + .6, account); setPack(b, 50000); a.viewing = true; b.viewing = true; w.step();
  assert.equal(w.trade('Lord', { op: 'open', nid: b.nid }), null); const id = lastTrade(env.out, a).id;
  return Object.assign(env, { b, id, pairs, vase, race });
}

test('MP-08h-06 protocol: house and unhouse name an open trade and a house id', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'trade', p })).ok, hid = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok({ op: 'house', id: 1, house: hid })); assert.ok(ok({ op: 'unhouse', id: 1 })); assert.ok(ok({ op: 'unhouse', id: 1, house: hid }));
  for (const p of [{ op: 'house', id: 1 }, { op: 'house', house: hid }, { op: 'house', id: 1, house: 'mine' }, { op: 'house', id: 1, house: hid, gold: 5 }, { op: 'gold', id: 1, gold: 5, house: hid }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('MP-08h-06: a furnished house sold for gold: the deed on the seller\'s side, both accept, the house passes with its contents in the trade\'s one write', async () => {
  const env = await sale(62); const { w, a, b, h, id, out, L, store, pairs } = env;
  const things0 = h.store.size; assert.equal(things0, 1);
  assert.equal(lastTrade(out, a).myHouse.id, h.id, 'the owner is told which house it could offer'); assert.equal(lastTrade(out, b).myHouse, undefined);
  assert.equal(w.trade('Pal', { op: 'house', id, house: h.id }), HOUSE_TRADE_LINES.notMine);
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), null);
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), HOUSE_TRADE_LINES.already);
  const shown = lastTrade(out, b).theirs.house; assert.equal(shown.id, h.id); assert.equal(shown.name, h.name); assert.equal(shown.things, 1); assert.equal(shown.fee, FEE);
  assert.match(w.house('Lord', { op: 'demolish', id: h.id })!, /.+/, 'no demolish meanwhile');
  assert.match(w.house('Lord', { op: 'transfer', id: h.id, nid: b.nid })!, /trade/, 'no giving it away at the sign meanwhile');
  assert.equal(w.trade('Pal', { op: 'gold', id, gold: 40000 }), null);
  const g0 = SF.count(a.ch.pack, 'gold'), key0 = h.flags.keyId; L.takeCharacter('Lord'); L.takeCharacter('Pal');
  assert.equal(w.trade('Lord', { op: 'accept', id, rev: lastTrade(out, a).rev }), null);
  assert.equal(w.trade('Pal', { op: 'accept', id, rev: lastTrade(out, b).rev }), null);
  const done = lastTrade(out, b); assert.equal(done.k, 'done'); assert.deepEqual(done.houses, { got: [{ id: h.id, name: h.name }], gave: [] });
  assert.equal(h.owner, 'Pal'); assert.equal(h.account, 'acc-Pal'); assert.deepEqual(h.lists.coowners, []); assert.notEqual(h.flags.keyId, key0);
  assert.equal(h.store.size, things0, 'furnished: the lock down stays in the house');
  assert.equal(h.name, H.defaultName('Pal', h.plan), 'a default name follows the buyer');
  assert.equal(keysOf(b.ch, h).length, 2); assert.equal(keysOf(a.ch, h).length, 0);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + 40000); assert.equal(SF.count(b.ch.pack, 'gold'), 10000);
  assert.deepEqual(pairs, [['Lord', 'Pal']], 'one pair write');
  assert.deepEqual(w.houseWrites('Pal').map(x => x.id), [h.id], 'the pair write carries the row'); assert.equal(w.houseWrites('Lord').length, 0);
  assert.ok(w.houseTradeOwed('Lord') && w.houseTradeOwed('Pal'), 'no value command until it is written');
  const row = L.takeCharacter('Lord').find(e => e.op === 'trade')!; assert.ok(row);
  assert.deepEqual(row.detail.houses, [{ house: h.id, plan: 'cottage_timber', from: 'Lord', to: 'Pal' }]); assert.equal(row.items.filter(i => i.def === LOCKS.KEY && i.to === 'Pal').length, 2);
  assert.equal(row.moves.Lord, 40000); assert.equal(row.moves.Pal, -40000);
  assert.equal(lastHouse(out, a, 'add').h.owner, 'Pal', 'the realm sees the sign\'s new owner');
  const pw = w.houseWrites('Pal'); await store.updateIn(null as any, pw[0]); w.housesWritten(pw.map(x => ({ id: x.id, realmId: x.realmId, rev: x.rev })));
  assert.equal(store.rows[0].owner_id, 'Pal'); assert.equal(h.xfer, null); assert.ok(!w.houseTradeOwed('Lord') && !w.houseTradeOwed('Pal'));
  assert.equal(w.stats.housesTraded, 1);
});

test('MP-08h-06: a house in the window: a buyer who owns a house is refused; a change in the house is a new revision; one that owes upkeep leaves the offer', async () => {
  const env = await sale(65); const { w, a, b, h, id, out, s } = env;
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), null);
  const rev1 = lastTrade(out, a).rev;
  const more = giveItem(a, 'dagger'); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: more.sid }), 'Finish or cancel your trade first.', 'the owner cannot change the contents mid-trade'); void s;
  const th = [...h.store.values()][0]; th.it.qty = 1; h.store.set('extra-' + uid(), { it: Object.assign({}, th.it, { sid: uid() }), st: 'down', x: th.x, y: th.y });   // a co-owner's lock down
  for (let i = 0; i < 12; i++) w.step();
  assert.ok(lastTrade(out, b).rev > rev1, 'the buyer is shown the house again'); assert.equal(lastTrade(out, b).theirs.house.things, 2);
  assert.match(w.trade('Lord', { op: 'accept', id, rev: rev1 })!, /changed/);
  h.up.unpaid = 1; for (let i = 0; i < 12; i++) w.step();
  assert.equal(lastTrade(out, b).theirs.house, undefined, 'a house owing upkeep leaves the offer'); h.up.unpaid = 0;
  // a buyer whose account owns a house in another realm (as the hello saw it) is refused at the offer
  b.houseAway = 1; assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), 'They cannot take a house right now.', 'never says whether their account owns one'); b.houseAway = 0;
  env.store.rows.push({ id: uid(), realm_id: 'other', account_id: 'acc-Pal', owner_id: 'pal2', plan: 'cottage_timber', x: 1000, y: 1000, side: 'S', name: 'Elsewhere', lists: {}, upkeep: {}, flags: {}, rev: 1 });   // placed in another realm after Pal's hello
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), null, 'memory does not know yet');
  assert.equal(w.trade('Pal', { op: 'gold', id, gold: 10 }), null);
  w.trade('Lord', { op: 'accept', id, rev: lastTrade(out, a).rev }); assert.equal(w.trade('Pal', { op: 'accept', id, rev: lastTrade(out, b).rev }), 'They cannot take a house right now.', 'the read at the offer sees it; refused at the accept');
  assert.equal(h.owner, 'Lord'); assert.equal(SF.count(b.ch.pack, 'gold'), 50000);
});

test('MP-08h-06: the database refuses the traded house (the buyer\'s account placed one elsewhere): the whole trade goes back', async () => {
  const env = await sale(68, 'Twin'); const { w, a, b, h, id, out, store, L } = env; env.race.hide = true;
  store.rows.push({ id: uid(), realm_id: 'other', account_id: 'acc-Twin', owner_id: 'tw', plan: 'cottage_timber', x: 1000, y: 1000, side: 'S', name: 'Old', lists: {}, upkeep: {}, flags: {}, rev: 1 });
  const ga = SF.count(a.ch.pack, 'gold'), key0 = h.flags.keyId, packB = b.ch.pack.items.length;
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), null); assert.equal(w.trade('Twin', { op: 'gold', id, gold: 30000 }), null);
  L.takeCharacter('Lord');
  w.trade('Lord', { op: 'accept', id, rev: lastTrade(out, a).rev }); assert.equal(w.trade('Twin', { op: 'accept', id, rev: lastTrade(out, b).rev }), null);
  assert.equal(h.owner, 'Twin');
  const pw = w.houseWrites('Twin'); await assert.rejects(store.updateIn(null as any, pw[0]), (e: any) => isHouseTaken(e));
  assert.equal(w.houseRefused(h.id, a), true, 'whichever trader\'s write found it');
  assert.equal(h.owner, 'Lord'); assert.equal(h.flags.keyId, key0); assert.equal(keysOf(a.ch, h).length, 2, 'the old keys work again');
  assert.equal(SF.count(a.ch.pack, 'gold'), ga); assert.equal(SF.count(b.ch.pack, 'gold'), 50000); assert.equal(b.ch.pack.items.length, packB, 'the new keys are gone');
  assert.equal(L.takeCharacter('Lord').filter(e => e.op === 'trade').length, 0, 'no journal row for a trade that did not happen');
  assert.equal(w.houseWrites('Twin').length, 0); assert.ok(!w.houseTradeOwed('Lord') && !w.houseTradeOwed('Twin')); assert.equal(b.houseAway, 1);
  assert.match(lastHouse(out, b, 'refused').msg, /already owns a house/);
});

test('MP-08h-06 review H1: a refused house trade whose traders\' belongings changed since the commit is not put back: memory is not trusted', async () => {
  const env = await sale(71, 'Tam'); const { w, a, b, h, id, out, store } = env; env.race.hide = true;
  store.rows.push({ id: uid(), realm_id: 'other', account_id: 'acc-Tam', owner_id: 'tm', plan: 'cottage_timber', x: 1000, y: 1000, side: 'S', name: 'Old', lists: {}, upkeep: {}, flags: {}, rev: 1 });
  let fenced = ''; w.onUndoFailed = (cid: string) => { fenced = cid; };
  assert.equal(w.trade('Lord', { op: 'house', id, house: h.id }), null); assert.equal(w.trade('Tam', { op: 'gold', id, gold: 100 }), null);
  w.trade('Lord', { op: 'accept', id, rev: lastTrade(out, a).rev }); assert.equal(w.trade('Tam', { op: 'accept', id, rev: lastTrade(out, b).rev }), null);
  giveItem(b, 'dagger');   // something reached the buyer after the commit (a death, a thief...)
  assert.equal(w.houseRefused(h.id, b), true); assert.equal(fenced, 'Lord', 'the process stops serving rather than copy anything');
});

/* ---------- SBX-1a: furniture (src/furniture.js SF.FURN) ---------- */
test('SBX-1a protocol: turn and nudge are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111', it = '22222222-2222-4222-8222-222222222222';
  for (const p of [{ op: 'turn', id, item: it }, ...['xm', 'xp', 'ym', 'yp'].map(dir => ({ op: 'nudge', id, item: it, dir }))]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'turn', id }, { op: 'turn', id, item: it, dir: 'xm' }, { op: 'nudge', id, item: it }, { op: 'nudge', id, item: it, dir: 'up' }, { op: 'nudge', id, item: 'x', dir: 'xm' }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('SBX-1a: furniture is crafted by Carpentry (and Tailoring, Tinkering), is tradeable, never sold to a merchant, and is a lock down', () => {
  const F = SF.FURN; assert.ok(F.LIST.length >= 20);
  for (const [id] of F.LIST) {
    const d = SF.ITEMS[id], r = SF.RECIPE[id]; assert.ok(d && d.trade && d.nosell && d.cat === 'furniture', id);
    assert.ok(r && r.out === id && (r.station === 'bench' || (F.stationOf(id) && r.station === 'anvil' && r.skill === 'blacksmithy')) && ['carpentry', 'tailoring', 'tinkering', 'blacksmithy'].includes(r.skill), id + ' recipe');   // SBX-1b: the smith makes the forge and anvil at an anvil
    for (const ln of SF.recipeLines(r)) assert.ok(ln.form === 'log' || SF.ITEMS[ln.item], id + ' input ' + (ln.item || ln.form));
    assert.equal(H.downRefusal({ role: 'owner', inside: true, plan: 'cottage_timber', used: { down: 0, secure: 0 }, it: { id, qty: 1 }, def: d }), null, id + ' locks down');
  }
  assert.ok(F.LIST.filter((r: any) => r[3] === 'carpentry').length >= 15, 'mostly Carpentry');
  const ch = { name: 'Joiner', skills: { carpentry: 900 }, pack: { items: [SF.newItem('pine', 20), SF.newItem('knife', 1)], ver: 0 } } as any;
  const plan = SF.craftPlan(ch, ch.pack, SF.RECIPE.fn_chair, null, null); assert.ok(plan.ok, plan.reason);
  const res = SF.craftAttempt(ch, ch.pack, plan, () => 0, null, {}); assert.ok(res.success); assert.equal(SF.count(ch.pack, 'fn_chair'), 1); assert.equal(SF.count(ch.pack, 'pine'), 16);   // CRAFT-07: the chair is wood-primary, pine by default
  // turning cycles through the facings; nudging keeps clear of the walls
  const chair = { id: 'fn_chair', qty: 1 } as any; assert.equal(F.facing(chair), 0); assert.equal(F.turned(chair), 1); chair.fr = 3; assert.equal(F.turned(chair), 0);
  assert.equal(F.turned({ id: 'fn_stool', qty: 1 }), 0, 'a stool looks the same every way');
  const floor = (x: number, y: number) => x >= 10 && x < 15 && y >= 20 && y < 26;
  assert.equal(JSON.stringify(F.nudged(floor, 12.5, 22.5, 'xp')), '{"x":12.75,"y":22.5}'); assert.equal(JSON.stringify(F.nudged(floor, 12.5, 22.5, 'ym')), '{"x":12.5,"y":22.25}');
  assert.equal(F.nudged(floor, 10.3, 22.5, 'xm'), null, 'not into the wall'); assert.equal(F.nudged(floor, 12.5, 22.5, 'up'), null);
  assert.match(F.arrangeRefusal({ role: 'friend', inside: true, near: true, it: chair })!, /owner or a co-owner/);
  assert.equal(F.arrangeRefusal({ role: 'owner', inside: true, near: true, it: { id: 'dagger', qty: 1 } }), null, 'SBX-1c: any lock down is arranged');
});

test('SBX-1a: the owner turns and nudges a locked-down piece; those inside see its facing; it is saved and comes back after a restart', async () => {
  const env = await stored(60); const { w, a, h, s, store, out } = env; inside(w, a, s);
  const f = hjoin(w, 'Pal', s.st.x, s.st.y); h.lists.friends.push('Pal'); inside(w, f, s);
  const chair = giveItem(a, 'fn_chair'), dagger = giveItem(a, 'dagger');
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: chair.sid }), null); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dagger.sid }), null);
  await commit(env, 'Lord');
  assert.equal(w.house('Lord', { op: 'turn', id: h.id, item: dagger.sid }), null, 'SBX-1c: a dagger turns too (mirrored)'); await commit(env, 'Lord');
  assert.match(w.house('Pal', { op: 'turn', id: h.id, item: chair.sid })!, /owner or a co-owner/);
  assert.equal(w.house('Lord', { op: 'turn', id: h.id, item: chair.sid }), null);
  assert.equal(h.store.get(chair.sid)!.it.fr, 1);
  const th = lastHouse(out, a, 'things'); assert.ok(th.t.some((o: any) => o.d === 'fn_chair' && o.r === 1), 'those inside see the new facing');
  const x0 = h.store.get(chair.sid)!.x;
  await commit(env, 'Lord');
  const p0 = { x: a.s.x, y: a.s.y }; a.s.x = s.x + .6; a.s.y = s.y + .6; (w as any).place(a);
  if (Math.hypot(x0 - a.s.x, h.store.get(chair.sid)!.y - a.s.y) > H.STORE.REACH) assert.match(w.house('Lord', { op: 'nudge', id: h.id, item: chair.sid, dir: 'xp' })!, /Walk up/);
  a.s.x = p0.x; a.s.y = p0.y; (w as any).place(a);
  assert.match(w.house('Pal', { op: 'turn', id: h.id, item: chair.sid })!, /owner or a co-owner/);
  assert.equal(w.house('Lord', { op: 'nudge', id: h.id, item: chair.sid, dir: 'xp' }), null); assert.equal(h.store.get(chair.sid)!.x, Math.round((x0 + .25) * 100) / 100);
  const l = await commit(env, 'Lord'); assert.equal(l[0].row!.x, h.store.get(chair.sid)!.x); assert.equal((l[0].row!.props as any).fr, 1);
  let n = 0; while (w.house('Lord', { op: 'nudge', id: h.id, item: chair.sid, dir: 'xm' }) === null && n < 40) { n++; await commit(env, 'Lord'); }
  assert.ok(n < 40, 'the wall stops it'); assert.match(w.house('Lord', { op: 'nudge', id: h.id, item: chair.sid, dir: 'xm' })!, /no further|not go any further|Walk up/);
  const t = h.store.get(chair.sid)!; assert.ok(H.inside(H.rects(h.plan, h.x, h.y, h.side), Math.floor(t.x - SF.FURN.WALL), Math.floor(t.y)), 'still clear of the wall');
  const rows = env.L.takeCharacter('Lord'); assert.ok(rows.some(r => r.op === 'house.turn') && rows.some(r => r.op === 'house.nudge'), 'journaled');
  for (const r of store.rows) { r.owner_id = uid(); r.account_id = uid(); }
  const { w: w2 } = hworld(store); await w2.loadHouses('realm');
  const t2 = w2.housesOf('realm').get(h.id)!.store.get(chair.sid)!; assert.equal(t2.it.fr, 1); assert.equal(t2.x, t.x);
});

/* ---------- SBX-1c: the house decorator (every lock down nudged finely, raised, lowered and turned) ---------- */
test('SBX-1c protocol: lift and fine nudges are validated', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111', item = '22222222-2222-4222-8222-222222222222';
  for (const p of [{ op: 'lift', id, item, dir: 'up' }, { op: 'lift', id, item, dir: 'down', fine: 1 }, { op: 'nudge', id, item, dir: 'xp', fine: 1 }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'lift', id, item, dir: 'sideways' }, { op: 'lift', id, item, dir: 'up', fine: 2 }, { op: 'nudge', id, item, dir: 'xp', fine: true }, { op: 'lift', id, item, dir: 'up', z: 9 }, { op: 'lift', id, item: 'x', dir: 'up' }])
    assert.equal(ok(p), false, JSON.stringify(p));
});
test('SBX-1c rules: heights step and stop at the floor and the top; fine steps; any item has two facings', () => {
  const F = SF.FURN; assert.equal(F.lifted(0, 'up', false), .1); assert.equal(F.lifted(0, 'up', true), .02); assert.equal(F.lifted(.1, 'down', false), 0);
  assert.equal(F.lifted(0, 'down', false), null, 'not through the floor'); assert.equal(F.lifted(F.Z.MAX, 'up', true), null, 'not through the ceiling');
  assert.equal(F.lifted(F.Z.MAX - .05, 'up', false), F.Z.MAX); assert.equal(F.lifted(1, 'sideways', false), null);
  assert.equal(F.height({ id: 'dagger', fz: 99 }), F.Z.MAX); assert.equal(F.height({ id: 'dagger', fz: 'x' }), 0); assert.equal(F.height({ id: 'dagger', fz: -1 }), 0);
  const floor = (x: number, y: number) => x >= 10 && x < 15 && y >= 20 && y < 26;
  assert.equal(JSON.stringify(F.nudged(floor, 12.5, 22.5, 'xp', true)), '{"x":12.55,"y":22.5}');
  assert.equal(F.facingsOf({ id: 'dagger' }), 2); assert.equal(F.turned({ id: 'dagger' }), 1); assert.equal(F.turned({ id: 'dagger', fr: 1 }), 0);
  const it = { id: 'dagger', fr: 1, fz: .8 }; F.unplace(it); assert.deepEqual(it, { id: 'dagger' }, 'released: no height, no mirroring');
  const ch = { id: 'fn_chair', fr: 2, fz: .3 }; F.unplace(ch); assert.deepEqual(ch, { id: 'fn_chair', fr: 2 }, 'furniture keeps its facing');
});
test('SBX-1c: the owner raises a lock down to table height and nudges it finely; those inside see its height; saved; a friend may not; released it has no height', async () => {
  const env = await stored(60); const { w, a, h, s, store, out } = env; inside(w, a, s);
  const f = hjoin(w, 'Pal', s.st.x, s.st.y); h.lists.friends.push('Pal'); inside(w, f, s);
  const table = giveItem(a, 'fn_table'), dagger = giveItem(a, 'dagger');
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: table.sid }), null); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: dagger.sid }), null);
  await commit(env, 'Lord');
  assert.match(w.house('Pal', { op: 'lift', id: h.id, item: dagger.sid, dir: 'up' })!, /owner or a co-owner/);
  assert.match(w.house('Lord', { op: 'lift', id: h.id, item: dagger.sid, dir: 'down' })!, /on the floor/);
  for (let i = 0; i < 8; i++) { assert.equal(w.house('Lord', { op: 'lift', id: h.id, item: dagger.sid, dir: 'up' }), null); await commit(env, 'Lord'); }
  assert.equal(w.house('Lord', { op: 'lift', id: h.id, item: dagger.sid, dir: 'down', fine: 1 }), null);
  assert.equal(h.store.get(dagger.sid)!.it.fz, .78);
  const th = lastHouse(out, a, 'things'); assert.ok(th.t.some((o: any) => o.d === 'dagger' && o.z === .78), 'those inside see the height');
  const x0 = h.store.get(dagger.sid)!.x; const l0 = await commit(env, 'Lord'); assert.equal((l0[0].row!.props as any).fz, .78, 'the height rides the item row');
  assert.equal(w.house('Lord', { op: 'nudge', id: h.id, item: dagger.sid, dir: 'xp', fine: 1 }), null); assert.equal(h.store.get(dagger.sid)!.x, Math.round((x0 + .05) * 100) / 100);
  await commit(env, 'Lord');
  const rows = env.L.takeCharacter('Lord'); assert.ok(rows.some(r => r.op === 'house.lift'), 'journaled');
  for (const r of store.rows) { r.owner_id = uid(); r.account_id = uid(); }
  const { w: w2 } = hworld(store); await w2.loadHouses('realm');
  assert.equal(w2.housesOf('realm').get(h.id)!.store.get(dagger.sid)!.it.fz, .78, 'after a restart');
  assert.equal(w.house('Lord', { op: 'release', id: h.id, item: dagger.sid }), null);
  const back = a.ch.pack.items.find((i: any) => i.sid === dagger.sid); assert.ok(back && back.fz === undefined, 'no height in the backpack');
});

/* ---------- SBX-1b: home crafting stations (src/furniture.js SF.FURN.stationOf) ---------- */
test('SBX-1b: the pieces that are home stations (CRAFT-06: and the spinning wheel and loom), sold by keepers, dearer to buy than their materials', () => {
  const F = SF.FURN; assert.equal(F.STATIONS.map((id: string) => F.stationOf(id)).join(), 'forge,anvil,bench,still,fire,spin,loom');
  for (const id of F.STATIONS) {
    const r = SF.RECIPE[id], mats = SF.recipeLines(r).reduce((t: number, l: any) => t + (SF.PRICES[l.item || 'pine'] || 0) * l.qty, 0);   // CRAFT-07: a log line is pine at the plain price
    assert.ok(SF.PRICES[id] > mats, id + ' costs more to buy than to make'); assert.ok(SF.ITEMS[id].nosell, id + ' is never sold to a merchant');
    assert.ok(Object.values(ECO.shops).some((l: any) => l.includes(id)), id + ' is sold online');
  }
  assert.ok(F.stationUser('owner') && F.stationUser('coowner') && F.stationUser('friend') && !F.stationUser('anyone') && !F.stationUser('banned'));
  assert.equal(F.stationOf('fn_chair'), null);
});

test('SBX-1b: a locked-down forge and anvil serve the owner and friends inside the house, never a visitor or anyone outside', async () => {
  const env = await stored(62); const { w, a, h, s, out } = env; inside(w, a, s);
  const fo = giveItem(a, 'fn_forge'); a.s.x = s.x + 1.5; (w as any).place(a); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: fo.sid }), null);
  const an = giveItem(a, 'fn_anvil'); a.s.x = s.x + 2.7; (w as any).place(a); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: an.sid }), null);
  await commit(env, 'Lord');
  const dagger = SF.RECIPE.dagger, ww = w as any;
  a.s.x = s.x + 2.2; a.s.y = s.y + 3.6; ww.place(a);
  const mine = w.homeStations(a); assert.equal(mine.ok.map(t => t[0]).sort().join(), 'anvil,forge'); assert.equal(mine.no.length, 0);
  const sn = ww.stationForA(a, w.stationsOf('realm', a), dagger); assert.ok(sn.st && sn.st[0] === 'anvil', 'the owner smiths at home: ' + sn.why);
  assert.equal(lastHouse(out, a, 'things').w, 1, 'the owner is told the stations are for them');
  const f = hjoin(w, 'Pal', s.st.x, s.st.y); h.lists.friends.push('Pal'); f.s.x = a.s.x; f.s.y = a.s.y; ww.place(f);
  assert.ok(ww.stationForA(f, w.stationsOf('realm', f), dagger).st, 'a friend may work there');
  const v = hjoin(w, 'Visitor', s.st.x, s.st.y); v.s.x = a.s.x; v.s.y = a.s.y + .2; ww.place(v);
  const nv = ww.stationForA(v, w.stationsOf('realm', v), dagger); assert.equal(nv.st, null); assert.equal(nv.why, SF.FURN.STATION_NO);
  assert.equal(w.homeStations(v).ok.length, 0); assert.equal(w.homeStations(v).no.length, 2);
  ww.houseSeeThings(v); assert.equal(lastHouse(out, v, 'things').w, undefined, 'a visitor is not told they may');
  a.s.x = s.x + 2.2; a.s.y = s.y - .4; ww.place(a); assert.equal(w.homeStations(a).ok.length, 0, 'never through the wall');
  assert.match(ww.stationForA(a, w.stationsOf('realm', a), dagger).why, /anvil/);
  assert.equal(w.stationsOf('realm').length, (ww.res ? ww.res.stations.length : 0), 'without a character, only the world\'s own stations');
});

/* ---------- CRAFT-06: the spinning wheel and the loom (src/textiles.js), home stations online ---------- */
test('CRAFT-06: at a locked-down spinning wheel and loom the owner spins wool and weaves cloth online; a visitor may not', async () => {
  const env = await stored(63); const { w, a, h, s, out } = env; inside(w, a, s); const ww = w as any;
  ww.res = loadResources(ROOT, TT.hash);   // crafting runs only with the game build's resources (World.craftOn); the house worlds here have none
  const wh = giveItem(a, 'fn_spinwheel'); a.s.x = s.x + 1.5; ww.place(a); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: wh.sid }), null);
  const lo = giveItem(a, 'fn_loom'); a.s.x = s.x + 2.7; ww.place(a); assert.equal(w.house('Lord', { op: 'down', id: h.id, item: lo.sid }), null);
  await commit(env, 'Lord');
  a.s.x = s.x + 2.2; a.s.y = s.y + 3.6; ww.place(a);
  assert.equal(w.homeStations(a).ok.map(t => t[0]).sort().join(), 'loom,spin');
  for (const rid of ['spin_yarn', 'spin_thread', 'weave_wool', 'weave_linen']) assert.ok(ww.stationForA(a, w.stationsOf('realm', a), SF.RECIPE[rid]).st, rid + ' at home');
  assert.match(ww.stationForA(a, w.stationsOf('realm', a), SF.RECIPE.dagger).why, /anvil/, 'a loom is no anvil');
  const v = hjoin(w, 'Visitor', s.st.x, s.st.y); v.s.x = a.s.x; v.s.y = a.s.y + .2; ww.place(v);
  assert.equal(ww.stationForA(v, w.stationsOf('realm', v), SF.RECIPE.spin_yarn).why, SF.FURN.STATION_NO);
  /* the whole chain, one attempt each, on the server's own crafting command */
  a.ch.skills.tailoring.v = 600; giveItem(a, 'wool', 2); ww.crng = () => .01;
  const step = (n: number) => { for (let i = 0; i < n; i++) w.step(); };
  const made = () => [...out].reverse().find(m => m[0] === a && m[1] === 'craft' && m[2].k === 'made')?.[2];
  assert.equal(w.craft('Lord', { op: 'make', rid: 'spin_yarn', n: 2 }), null);
  step(Math.ceil((SF.craftTime(SF.RECIPE.spin_yarn) * 2 + 1) / MV.STEP) + 4);
  assert.equal(SF.count(a.ch.pack, 'wool'), 0); assert.equal(SF.count(a.ch.pack, 'yarn'), 6); assert.ok(made() && made().success);
  assert.equal(w.craft('Lord', { op: 'make', rid: 'weave_wool' }), null);
  step(Math.ceil((SF.craftTime(SF.RECIPE.weave_wool) + .5) / MV.STEP) + 4);
  assert.equal(SF.count(a.ch.pack, 'yarn'), 2); assert.ok(SF.count(a.ch.pack, 'cloth') >= 6, 'six cloth woven');
  assert.equal(w.craft('Visitor', { op: 'make', rid: 'spin_yarn' }), SF.FURN.STATION_NO);
});

/* ---------- SBX-2: public houses and rune libraries (docs/design/HOUSING.md section 5.4) ---------- */
import RL = require('../../../shared/roadlife');
test('SBX-2 protocol and shared rules: bind, a library named on a cast, who may use a library, the crier\'s line', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  const id = '11111111-1111-4111-8111-111111111111', it = '22222222-2222-4222-8222-222222222222';
  assert.ok(ok('house', { op: 'bind', id, item: it })); assert.equal(ok('house', { op: 'bind', id }), false);
  assert.ok(ok('cast', { op: 'release', rune: it, entry: 0, house: id }));
  assert.ok(ok('cast', { op: 'prep', spell: 'magery.32', tome: it, entry: 0, house: id }));
  assert.equal(ok('cast', { op: 'release', rune: it, house: id }), false, 'a library names its entry');
  assert.equal(ok('cast', { op: 'prep', spell: 'magery.32', house: id, entry: 0 }), false, 'and its tome');
  assert.equal(ok('cast', { op: 'release', rune: it, entry: 0, house: 'x' }), false);
  const L = (o: any) => H.libraryRefusal({ inside: true, near: true, ...o });
  assert.equal(L({ role: 'anyone', open: true }), null, 'anyone in a public house');
  assert.match(L({ role: 'anyone', open: false })!, /own people/, 'a private house: its people only (a key lets you in, not into its library)');
  assert.equal(L({ role: 'friend', open: false }), null);
  assert.match(L({ role: 'banned', open: true })!, /banned/, 'the ban list always wins');
  assert.match(L({ role: 'owner', open: true, near: false })!, /Walk up/);
  assert.match(L({ role: 'owner', open: true, dead: true })!, /dead/);
  assert.equal(H.isPublic({ flags: { open: true } }), true); assert.equal(H.isPublic({ flags: { open: false } }), false);
  assert.equal(H.view({ id: 'x', plan: 'cottage_timber', x: 1, y: 1, side: 'S', name: 'N', ownerName: 'O', flags: { open: true } }, 0).pub, 1);
  assert.equal(H.view({ id: 'x', plan: 'cottage_timber', x: 1, y: 1, side: 'S', name: 'N', ownerName: 'O', flags: { open: false } }, 0).pub, undefined);
  assert.equal(RL.newsLine({ k: 'house', t: 0, name: 'The Gilded Quill', near: 'mynoc', lib: 1 }, t => t === 'mynoc' ? 'Mynoc' : t), 'Hear ye! The Gilded Quill near Mynoc stands open to all, with a rune library for travellers! Visitors welcome!');
});

test('SBX-2: a public house\'s rune library: visitors recall and gate from it, spend and bind its charges; private houses and bans refuse', async () => {
  const env = await stored(70); const { w, a, h, s, out, L: ledger } = env; const ww = w as any; ww.populations.get('realm')?.clear();
  const far = spot(90).st;   // a marked place well outside any house
  inside(w, a, s); const tome = giveItem(a, 'rune_tome'); tome.runes = [{ x: far.x, y: far.y, name: 'Far field' }]; tome.charges = 1;
  assert.equal(w.house('Lord', { op: 'down', id: h.id, item: tome.sid }), null); await commit(env, 'Lord');
  const tx = h.store.get(tome.sid)!.x, ty = h.store.get(tome.sid)!.y;
  const v = hjoin(w, 'Visitor', s.st.x, s.st.y); v.ch.skills.magery.v = 1000; v.s.x = tx; v.s.y = ty + .3; ww.place(v);
  const stand = () => { v.s.x = tx; v.s.y = ty + .3; ww.place(v); v.mg.readyAt = 0; v.mg.prep = null; v.mg.held = null; };
  const hold = (id: string) => { v.mg.held = { id, scroll: false, until: w.now + 30 }; v.mg.readyAt = 0; };
  /* private: a visitor (even one let in) may not use it, and is not shown it */
  w.houseStorage('Visitor', h.id); assert.equal(lastHouse(out, v, 'storage').s.lib, undefined);
  hold('magery.32'); assert.match(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /own people/);
  /* the owner opens it to the public: the sign says so for everyone */
  a.s.x = s.st.x; a.s.y = s.st.y; ww.place(a); out.length = 0;
  assert.equal(w.house('Lord', { op: 'doors', id: h.id, open: true }), null);
  assert.ok(out.some(m => m[0] === v && m[2].k === 'house' && m[2].op === 'add' && m[2].h.pub === 1), 'everyone hears the house is public');
  w.houseStorage('Visitor', h.id); const lib = lastHouse(out, v, 'storage').s.lib; assert.equal(lib.length, 1); assert.equal(lib[0].id, tome.sid); assert.equal(lib[0].props.runes[0].name, 'Far field');
  /* their own Recall, to the library's place */
  stand(); hold('magery.32'); assert.equal(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null);
  assert.ok(Math.hypot(v.s.x - far.x, v.s.y - far.y) < 1e-6, 'recalled to the library\'s place');
  assert.equal(h.store.get(tome.sid)!.st, 'down', 'the library stays in the house');
  /* a gate */
  stand(); hold('magery.52'); out.length = 0; assert.equal(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'gate'), 'a gate opens');
  /* too far from the tome */
  stand(); v.s.x = tx + H.LIBRARY.REACH + 1; ww.place(v); hold('magery.32');
  if (H.inside(H.rects(h.plan, h.x, h.y, h.side), Math.floor(v.s.x), Math.floor(v.s.y))) assert.match(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /Walk up/);
  /* a charge: no scroll, reagents, mana or Magery; spent on arrival; the library's new count rides the visitor's write */
  stand(); v.ch.skills.magery.v = 0; v.mana = 0; ledger.takeCharacter('Visitor');
  assert.equal(w.cast('Visitor', { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: h.id }), null);
  for (let i = 0; i < Math.ceil(SF.MAGERY.SPELL['magery.32'].prep / MV.STEP) + 2; i++) w.step();
  assert.ok(Math.hypot(v.s.x - far.x, v.s.y - far.y) < 1e-6, 'recalled on the library\'s charge');
  assert.equal(SF.MAGERY.tomeCharges(h.store.get(tome.sid)!.it), 0);
  assert.ok(ledger.takeCharacter('Visitor').some(r => r.op === 'spell.charge' && r.detail.house === h.id && r.detail.left === 0));
  const l = await commit(env, 'Visitor'); assert.equal(l.length, 1); assert.equal((l[0].row!.props as any).charges, 0, 'saved with the visitor\'s write');
  stand(); assert.match(w.cast('Visitor', { op: 'prep', spell: 'magery.32', tome: tome.sid, entry: 0, house: h.id })!, /no charges/);
  /* a visitor binds their own Recall scrolls into it: a gift to the house, journaled with the scrolls used up */
  const sc = SF.MAGERY.SPELL['magery.32'].scroll; giveItem(v, sc, 3); stand();
  assert.equal(w.house('Visitor', { op: 'bind', id: h.id, item: tome.sid }), null);
  assert.equal(SF.MAGERY.tomeCharges(h.store.get(tome.sid)!.it), 3); assert.equal(SF.count(v.ch.pack, sc), 0);
  assert.ok(ledger.takeCharacter('Visitor').some(r => r.op === 'house.bind' && r.items.some((m: any) => m.def === sc && m.qty === 3)));
  await commit(env, 'Visitor');
  /* taking runes out or releasing stays the owner's and co-owners' */
  assert.match(w.house('Visitor', { op: 'release', id: h.id, item: tome.sid })!, /owner or a co-owner/);
  /* the ban list wins */
  h.lists.bans.push('Visitor'); stand(); hold('magery.32');
  assert.match(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /banned/);
  assert.match(w.house('Visitor', { op: 'bind', id: h.id, item: tome.sid })!, /banned/);
  h.lists.bans.length = 0;
  /* back to private: the visitor is refused again; a friend is not */
  a.s.x = s.st.x; a.s.y = s.st.y; ww.place(a); assert.equal(w.house('Lord', { op: 'doors', id: h.id, open: false }), null);
  stand(); hold('magery.32'); v.ch.skills.magery.v = 1000; assert.match(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id })!, /own people/);
  h.lists.friends.push('Visitor'); assert.equal(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id }), null);
  /* Mark Rune never marks a library */
  h.lists.friends.length = 0; h.flags.open = true; stand(); hold('magery.45');
  assert.match(w.cast('Visitor', { op: 'release', rune: tome.sid, entry: 0, house: h.id, name: 'x' } as any)!, /Mark a rune/);
});

test('house looks: only the owner chooses, the realm hears it, it is written with the house, read back clean and kept by a new owner', async () => {
  const env = await kept(58); const { w, h, q, store, out } = env as any;
  const pal = hjoin(w, 'Pal', q.x + .8, q.y + .6), far = hjoin(w, 'Far', q.x + 6, q.y + 4), r0 = h.rev, lord = w.actors.get('Lord'), give = (...ids: string[]) => ids.map(id => { const it = Object.assign(SF.newItem(id, 1, null), { sid: uid() }); SF.addItem(lord.ch.pack, it); return it.sid; }), n = (id: string) => lord.ch.pack.items.filter((i: any) => i.id === id).length;
  const [roof] = give('look_roof_fine', 'look_roof', 'look_roof_fine'), gold0 = SF.count(lord.ch.pack, 'gold');
  assert.match(w.house('Lord', { op: 'look', id: h.id, look: { roof: 'moss', garden: 'cottage' } })!, /You need Plain garden deed in your backpack/);
  assert.deepEqual([h.flags.look, h.rev, n('look_roof_fine'), n('look_roof')], [undefined, r0, 2, 1], 'refused: nothing used, nothing changed');
  const [garden] = give('look_garden'); env.L.takeCharacter('Lord');
  assert.match(w.house('Pal', { op: 'look', id: h.id, look: { roof: 'moss' } })!, /Only the owner/); assert.equal(h.flags.look, undefined);
  assert.equal(w.house('Lord', { op: 'look', id: h.id, look: { roof: 'moss', garden: 'cottage', wash: 'rose', hat: 'x', floor: 'own' } }), null);
  assert.deepEqual(h.flags.look, { roof: 'moss', garden: 'cottage' }, 'a timber cottage takes no limewash; the unknown and the default are not kept');
  assert.equal(h.rev, r0 + 1); assert.deepEqual([n('look_roof_fine'), n('look_garden'), n('look_roof'), SF.count(lord.ch.pack, 'gold')], [1, 0, 1, gold0], 'one deed for each new choice, no gold');
  { const j = env.L.takeCharacter('Lord').find((e: any) => e.op === 'house.look')!; assert.deepEqual([j.gold, j.items.map((i: any) => [i.sid, i.from, i.to])], [0, [[roof, 'Lord', undefined], [garden, 'Lord', undefined]]], 'the journal names the deeds used up'); }
  if (out) assert.deepEqual(lastHouse(out, far, 'add').h.look, { roof: 'moss', garden: 'cottage' }, 'everyone sees it');
  assert.equal(w.house('Lord', { op: 'look', id: h.id, look: { garden: 'cottage', roof: 'moss' } }), null); assert.equal(h.rev, r0 + 1, 'the same look again writes nothing'); assert.equal(n('look_roof_fine'), 1, 'and uses nothing');
  /* the database row and back */
  const pw = w.houseWrites('Lord'); await store.updateIn(null as any, pw[0]); w.housesWritten(pw.map((x: any) => ({ id: x.id, realmId: x.realmId, rev: x.rev })));
  const row = { ...store.rows.find((r: any) => r.id === h.id), owner_id: uid(), account_id: uid() }, flags = row.flags;   // the helpers name people by name; a row holds ids
  assert.deepEqual(flags.look, { roof: 'moss', garden: 'cottage' });
  assert.deepEqual(houseFromRow({ ...row, flags }).house!.flags.look, { roof: 'moss', garden: 'cottage' });
  assert.equal(houseFromRow({ ...row, flags: { ...flags, look: { roof: 'lava' } } }).house!.flags.look, undefined, 'a row with nonsense reads as built');
  assert.equal('look' in houseFromRow({ ...row, flags: { keyId: flags.keyId, open: false } }).house!.flags, false, 'a row from before looks has none');
  /* the walls are the plan's, whatever the look */
  assert.equal(w.house('Lord', { op: 'transfer', id: h.id, nid: pal.nid }), null); assert.equal(w.house('Pal', { op: 'accept', id: h.id }), null);
  assert.deepEqual(h.flags.look, { roof: 'moss', garden: 'cottage' }, 'the house keeps its look');
  assert.match(w.house('Lord', { op: 'look', id: h.id, look: {} })!, /Only the owner/);
  assert.equal(w.house('Pal', { op: 'look', id: h.id, look: {} }), null); assert.equal(h.flags.look, undefined, 'all as built again, free');
});

test('house looks protocol: a short object of short words, nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'house', p })).ok, id = '11111111-1111-4111-8111-111111111111';
  for (const look of [{}, { roof: 'moss' }, { roof: 'moss', wash: 'rose', garden: 'none', windows: 'late', floor: 'flag', hearth: 'yes' }]) assert.ok(ok({ op: 'look', id, look }), JSON.stringify(look));
  for (const look of [undefined, null, 'moss', ['moss'], { roof: 1 }, { roof: 'MOSS' }, { roof: 'm'.repeat(13) }, { 'roof top': 'moss' }, Object.fromEntries('abcdefghi'.split('').map(k => [k, 'x']))]) assert.equal(ok({ op: 'look', id, look }), false, JSON.stringify(look));
  assert.equal(ok({ op: 'look', id, look: {}, gold: 1 }), false);
});

test('house look deeds: every deed has a recipe, plain ones for a practised crafter and fine ones for a master; no keeper sells or buys one', () => {
  const eco = loadEconomy(ROOT) as any, ids = [...new Set(Object.values(H.LOOK_DEEDS).flatMap(o => Object.values(o)))].sort();
  assert.deepEqual([...SF.LOOKDEED.IDS].sort(), ids, 'the deeds the house rules ask for are the deeds that can be made');
  for (const id of ids) { const r = SF.RECIPE[id], d = SF.ITEMS[id]; assert.ok(r && r.out === id && r.qty === 1 && d.trade && !d.stack, id);
    if (/_fine$|_hearth$/.test(id)) assert.ok(r.min >= 75 && r.min <= 85, id); else assert.ok(r.min >= 50 && r.min <= 60, id);
    for (const i of Object.keys(r.inputs)) assert.ok(SF.ITEMS[i], id + ' ' + i);
    assert.ok(SF.npcPlayerOnly(id)); assert.match(SF.npcSellRefusal(SF.newItem(id, 1, null)), /Another house owner/); assert.equal(JSON.stringify([eco.posts, eco.shops]).includes('"' + id + '"'), false, 'on no shelf');   // eco.prices is the list price of every good, sold by a keeper or not
    }
});

test('house looks: an error half-way puts the deed back and leaves the house as it was', async () => {
  const { w, h } = await kept(61) as any, lord = w.actors.get('Lord'), deed = Object.assign(SF.newItem('look_roof', 1, null), { sid: uid() }); SF.addItem(lord.ch.pack, deed);
  const rev = h.rev, real = w.inventoryChanged; w.fault = () => {}; w.inventoryChanged = () => { throw new Error('injected'); };
  const why = w.command('Lord', () => w.house('Lord', { op: 'look', id: h.id, look: { roof: 'char' } })); w.inventoryChanged = real;
  assert.ok(why); assert.deepEqual([h.flags.look, h.rev, lord.ch.pack.items.filter((i: any) => i.sid === deed.sid).length], [undefined, rev, 1]);
  assert.equal(w.house('Lord', { op: 'look', id: h.id, look: { roof: 'char' } }), null); assert.deepEqual([h.flags.look, lord.ch.pack.items.some((i: any) => i.id === 'look_roof')], [{ roof: 'char' }, false]);
});
