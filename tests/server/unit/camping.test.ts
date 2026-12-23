/* MP-05-04b / MP-05-05b — carving remains, kindling and campfires online (server/src/world/camping.ts, World.beginCarve /
   carveStep / campUse / lightKindling / campStep), by the offline game's rules (game.js skin / finishSkin, campUse / nearTree /
   lightKindling / makeCamp / campTick, TASKS.kindling). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { Ledger } from '../../../server/src/world/ledger';
import { packGround, unpackGround } from '../../../server/src/world/ground';
import { World, type Actor } from '../../../server/src/world/world';
import { CAMPING, carveBlade, rollSkin, carvable } from '../../../server/src/world/camping';
import WX = require('../../../shared/weather');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function camper(skills: [string, number][] = [['camping', 50], ['fencing', 30], ['tactics', 20]]) {
  const v = R.validateCreation({ name: 'Wren', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.equip.weapon = null; ch.pack.items = ch.pack.items.filter((i: any) => !['knife', 'dagger', 'kindling', 'bedroll'].includes(i.id) && !(SF.weaponOf(i) && ['swordsmanship', 'fencing'].includes(SF.weaponOf(i).skill)));
  return ch;
}
function world(ledger = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  w.wallNow = () => DRY;   // SBX-13: a dry sky over the Quay for the whole test (rain would put the fires out)
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const L = ledger ? new Ledger() : null; if (L) w.ledger = L;
  return { w, out, saved, L };
}
function join(w: World, name: string, x: number, y: number, ch = camper()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; w.inventoryChanged(a, false); return a;
}
const give = (w: World, a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const QUAY_TREE = [106, 281];
function besideTree() {
  for (const [dx, dy] of [[0, 1.4], [1.4, 0], [0, -1.4], [-1.4, 0], [1.2, 1.2], [-1.2, 1.2]]) { const x = QUAY_TREE[0] + .5 + dx, y = QUAY_TREE[1] + .5 + dy; if (COL.canStand(T.world, x, y)) return { x, y }; }
  throw new Error('nowhere to stand by the Quay tree');
}
/* open ground with no tree within 2 tiles and room around (for a fire, and for carving) */
function openGround() {
  for (let y = 290; y < 400; y += 3) for (let x = 120; x < 300; x += 3) {
    let ok = true; for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3 && ok; dx++) { const t = COL.tileAt(T.world, x + dx, y + dy); if (t === 1 || T.world.blk[t] || t === RES.water || !COL.canStand(T.world, x + dx + .5, y + dy + .5)) ok = false; }
    if (ok && !RES.stations.some(s => Math.abs(s[1] - x) < 5 && Math.abs(s[2] - y) < 5)) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open ground');
}
const deer = () => DATA.species.deer;
/* SBX-13: two wall-clock times found with shared/weather.js: DRY has no rain over the Quay and the ground south of it for three
   fronts running; WET is the middle of a heavy rain there (followed by a storm) */
const DRY = 1764004050000, WET = 1764702450000;
function remainsBy(w: World, a: Actor, type = 'deer') {
  (w as any).creatureRemains('realm', type, DATA.species[type], a.s.x + 1, a.s.y, 0, 'someone');
  const r = [...w.remains.values()].filter(o => o.mon === type).pop()!; w.step(); return r;
}

test('protocol: carve is an item op with the remains only; camp is a gather op without a tile', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  assert.ok(ok('item', { op: 'carve', from: 5 }));
  for (const p of [{ op: 'carve' }, { op: 'carve', from: 0 }, { op: 'carve', from: 5, item: '11111111-1111-4111-8111-111111111111' }, { op: 'carve', from: 5, qty: 3 }]) assert.equal(ok('item', p), false, JSON.stringify(p));
  assert.ok(ok('gather', { op: 'camp' })); assert.equal(ok('gather', { op: 'camp', x: 1, y: 2 }), false);
});

test('the species carry what carving gives (MON skin, exported); any blade carves and it takes no skill', () => {
  assert.deepEqual(deer().skin, { hide: [2, 3], meat: [3, 4], sinew: [1, 1] });
  assert.ok(carvable(deer())); assert.ok(Object.values(DATA.species).filter(s => carvable(s)).length >= 10, 'the game animals');
  assert.equal(carvable(DATA.species.skeleton), false, 'nothing to carve on a skeleton');
  const ch = camper(); assert.equal(carveBlade(SF, ch), false, 'no blade');
  ch.pack.items.push(SF.newItem('dagger', 1)); assert.ok(carveBlade(SF, ch), 'a dagger in the pack');
  const c2 = camper(); c2.equip.weapon = SF.newItem('katana', 1, { cond: 100, maxc: 100 }); assert.ok(carveBlade(SF, c2), 'an edged weapon in hand');
  const c3 = camper(); c3.equip.weapon = SF.newItem('mace', 1, { cond: 100, maxc: 100 }); assert.equal(carveBlade(SF, c3), false, 'a mace does not carve');
  let k = 0; const rng = () => (k++ % 2 ? .99 : 0); const parts = rollSkin(SF, deer().skin, rng);
  assert.deepEqual(parts, [['hide', 2], ['meat', 4], ['sinew', 1]], 'each part in its range');
});

test('carving: 1.4 s standing still, the parts into the pack as one journaled command, once per remains, everyone told', () => {
  const { w, out, saved, L } = world(true); const o = openGround(); const a = join(w, 'Wren', o.x, o.y), b = join(w, 'Moss', o.x + 2, o.y + 1);
  give(w, a, 'dagger'); const r = remainsBy(w, a);
  const hides = SF.count(a.ch.pack, 'hide'), meat = SF.count(a.ch.pack, 'meat');
  assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), null);
  const st = msgs(out, a, 'gather').find(m => m.k === 'start')!; assert.equal(st.op, 'carve'); assert.equal(st.dur, SF.GATHER_TIME.carve); assert.equal(st.from, r.nid);
  saved.length = 0; ticks(w, SF.GATHER_TIME.carve - .2); assert.ok(!msgs(out, a, 'gather').some(m => m.k === 'carved'), 'not before its time');
  ticks(w, .3);
  const c = msgs(out, a, 'gather').find(m => m.k === 'carved')!; assert.ok(c, 'carved');
  assert.equal(c.mon, 'deer'); assert.deepEqual(c.left, []);
  const got = Object.fromEntries(c.items); assert.ok(got.hide >= 2 && got.hide <= 3 && got.meat >= 3 && got.meat <= 4 && got.sinew === 1, JSON.stringify(c.items));
  assert.equal(SF.count(a.ch.pack, 'hide'), hides + got.hide); assert.equal(SF.count(a.ch.pack, 'meat'), meat + got.meat);
  assert.ok(r.carved); assert.ok(saved.includes('Wren'), 'saved at once');
  const row = L!.takeCharacter('Wren').find((x: any) => x.op === 'carve')!; assert.ok(row, 'journaled');
  assert.deepEqual(row.items.map((i: any) => [i.def, i.qty, i.to]).sort(), c.items.map(([d, q]: any) => [d, q, 'Wren']).sort());
  assert.ok(msgs(out, b, 'combat').some(m => m.k === 'carved' && m.t === r.nid), 'others see it carved');
  assert.equal(w.remainsPayload(r).carved, true, 'and anyone arriving later');
  assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), 'Already carved.');
  give(w, b, 'dagger'); assert.equal(w.item('Moss', { op: 'carve', from: r.nid }), 'Already carved.', 'by anyone');
});

test('carving refusals: no blade, too far, not a creature, moving ends it and nothing is given; the blade must still be there', () => {
  const { w, out } = world(); const o = openGround(); const a = join(w, 'Wren', o.x, o.y);
  const r = remainsBy(w, a);
  assert.match(w.item('Wren', { op: 'carve', from: r.nid })!, /need a blade/);
  const dg = give(w, a, 'dagger');
  assert.match(w.item('Wren', { op: 'carve', from: 999999 })!, /gone/);
  const sk = remainsBy(w, a, 'skeleton'); assert.equal(w.item('Wren', { op: 'carve', from: sk.nid }), 'There is nothing to carve there.');
  const pile = (w as any).addRemains('realm', { name: 'dropped items', items: [SF.newItem('meat', 1)], x: a.s.x + 1, y: a.s.y, sect: 0, life: 600, pile: true }); w.step();
  assert.equal(w.item('Wren', { op: 'carve', from: pile.nid }), 'There is nothing to carve there.');
  a.s.x -= 3; w.step(); assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), 'Move within 2 m.'); a.s.x += 3; w.step();
  assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), null); a.s.x += .7; ticks(w, .1);
  assert.ok(msgs(out, a, 'gather').some(m => m.k === 'stop'), 'moving ends it'); assert.ok(!r.carved);
  a.s.x -= .7; assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), null);
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(dg), 1); w.inventoryChanged(a, false); out.length = 0;
  ticks(w, SF.GATHER_TIME.carve + .1);
  assert.equal(msgs(out, a, 'gather').find(m => m.k === 'stop')!.reason, 'You no longer have a blade to carve with.'); assert.ok(!r.carved);
});

test('a full pack: what does not fit is left in a pile at the carver\'s feet, a recorded source', () => {
  const { w, out, L } = world(true); const o = openGround(); const a = join(w, 'Wren', o.x, o.y); give(w, a, 'dagger');
  const r = remainsBy(w, a, 'bear');
  const cap = SF.EQ.capFor(a.ch); while (SF.addItem(a.ch.pack, SF.newItem('ore', 1), cap).ok) { /* fill to the weight limit */ }
  w.inventoryChanged(a, false);
  assert.equal(w.item('Wren', { op: 'carve', from: r.nid }), null); ticks(w, SF.GATHER_TIME.carve + .1);
  const c = msgs(out, a, 'gather').find(m => m.k === 'carved')!; assert.ok(c.left.length > 0, 'something was left');
  const pile = [...w.remains.values()].find(p => p.pile)!; assert.ok(pile, 'a pile at the feet');
  assert.deepEqual(pile.cont.items.map((i: any) => [i.id, i.qty]).sort(), c.left.slice().sort());
  const g = L!.takeGround('realm').find((x: any) => x.op === 'loot' && x.detail.carve === r.id)!; assert.ok(g, 'journaled with the ground');
});

test('a carved remains stays carved through a restart (ground row sk)', () => {
  const A = world(); const o = openGround(); const a = join(A.w, 'Wren', o.x, o.y); const r = remainsBy(A.w, a); r.carved = true;
  const fresh = remainsBy(A.w, a, 'hare');
  const saved = packGround(A.w, 'realm', 1000);
  assert.equal(saved.rows.find(x => x.id === r.id)!.sk, 1); assert.equal(saved.rows.find(x => x.id === fresh.id)!.sk, undefined);
  const B = world(); unpackGround(B.w, 'realm', JSON.parse(JSON.stringify(saved)), 1000);
  const back = [...B.w.remains.values()]; assert.equal(back.find(x => x.id === r.id)!.carved, true); assert.ok(!back.find(x => x.id === fresh.id)!.carved);
});

test('kindling: a blade by a tree, 1.5 s standing still, one kindling, journaled; without a blade or kindling, told what is needed', () => {
  const { w, out, L } = world(true); const s = besideTree(); const a = join(w, 'Wren', s.x, s.y);
  assert.equal(w.gather('Wren', { op: 'camp' }), 'You need kindling: cut some from a tree with a blade, or buy it from a provisioner.');
  give(w, a, 'dagger');
  assert.equal(w.gather('Wren', { op: 'camp' }), null);
  const st = msgs(out, a, 'gather').find(m => m.k === 'start')!; assert.equal(st.op, 'kindling'); assert.equal(st.dur, CAMPING.kindlingTime);
  ticks(w, CAMPING.kindlingTime + .1);
  assert.ok(msgs(out, a, 'gather').some(m => m.k === 'kindling' && m.qty === 1)); assert.equal(SF.count(a.ch.pack, 'kindling'), 1);
  assert.ok(L!.takeCharacter('Wren').some((x: any) => x.op === 'kindling' && x.items[0].def === 'kindling'));
});

test('a campfire: kindling spent, a Camping check; the fire-pit tile for the realm, a cooking fire for anyone; secure by staying; a bedroll makes camp; it dies', () => {
  const { w, out, L } = world(true); const o = openGround(); const a = join(w, 'Wren', o.x, o.y, camper([['camping', 50], ['cooking', 30], ['tactics', 20]])), b = join(w, 'Moss', o.x + 3, o.y);
  a.ch.skills.camping.v = 1000;   // 100.0 in a 0-100 window: never fails
  give(w, a, 'kindling', 2);
  assert.equal(w.gather('Wren', { op: 'camp' }), null);
  const lit = msgs(out, a, 'gather').find(m => m.k === 'camp' && m.ph === 'lit')!; assert.ok(lit, 'lit');
  assert.equal(SF.count(a.ch.pack, 'kindling'), 1, 'one kindling spent');
  assert.ok(L!.takeCharacter('Wren').some((x: any) => x.op === 'camp.light' && x.items[0].def === 'kindling' && x.items[0].from === 'Wren'));
  const FP = RES.devices.FP!; assert.equal(COL.tileAt(w.worldOf('realm'), lit.x, lit.y), FP, 'the fire-pit tile in the realm');
  assert.equal(COL.tileAt(T.world, lit.x, lit.y) === FP, false, 'the ground itself is unchanged');
  assert.ok(msgs(out, b, 'tiles').some(m => m.set.some((t: number[]) => t[0] === lit.x && t[1] === lit.y && t[2] === FP)), 'everyone in the realm gets the tile');
  assert.ok(msgs(out, b, 'combat').some(m => m.k === 'campfire' && m.on));
  assert.ok(w.stationsOf('realm').some(s => s[0] === 'fire' && s[1] === lit.x && s[2] === lit.y), 'a cooking fire');
  assert.ok(Math.hypot(lit.x + .5 - a.s.x, lit.y + .5 - a.s.y) < 1.6, 'beside the lighter');
  out.length = 0; assert.equal(w.gather('Wren', { op: 'camp' }), null);
  const wait = msgs(out, a, 'gather').find(m => m.k === 'camp')!; assert.equal(wait.ph, 'wait'); assert.equal(wait.left, SF.SK.CAMP.secureAfter);
  /* walking off starts the wait again */
  ticks(w, 10); a.s.x += SF.SK.CAMP.range + 2; ticks(w, 1); a.s.x -= SF.SK.CAMP.range + 2;
  ticks(w, SF.SK.CAMP.secureAfter - 5); assert.ok(!msgs(out, a, 'gather').some(m => m.ph === 'secure'), 'the wait started again');
  ticks(w, 6); const sec = msgs(out, a, 'gather').find(m => m.ph === 'secure')!; assert.ok(sec, 'secure'); assert.equal(sec.bedroll, false);
  out.length = 0; assert.equal(w.gather('Wren', { op: 'camp' }), null); assert.equal(msgs(out, a, 'gather')[0].ph, 'secure', 'without a bedroll');
  give(w, a, 'bedroll'); out.length = 0; assert.equal(w.gather('Wren', { op: 'camp' }), null); assert.equal(msgs(out, a, 'gather')[0].ph, 'made');
  assert.equal(SF.count(a.ch.pack, 'bedroll'), 1, 'the bedroll is kept');
  /* someone else's fire is only a cooking fire to Moss: with kindling Moss lights one of their own */
  b.ch.skills.camping.v = 1000; give(w, b, 'kindling'); assert.equal(w.gather('Moss', { op: 'camp' }), null);
  assert.ok(msgs(out, b, 'gather').some(m => m.ph === 'lit')); assert.equal(w.fires.get('realm')!.length, 2);
  ticks(w, SF.SK.CAMP.life);
  assert.ok(msgs(out, a, 'gather').some(m => m.ph === 'out'), 'it dies down'); assert.equal(COL.tileAt(w.worldOf('realm'), lit.x, lit.y), COL.tileAt(T.world, lit.x, lit.y));
  assert.ok(!w.stationsOf('realm').some(s => s[1] === lit.x && s[2] === lit.y));
});

test('lighting fails at no skill (the kindling is spent) and never inside a dungeon level', () => {
  const { w, out } = world(); const o = openGround(); const a = join(w, 'Wren', o.x, o.y); a.ch.skills.camping.v = 0;
  give(w, a, 'kindling'); assert.equal(w.gather('Wren', { op: 'camp' }), null);
  assert.ok(msgs(out, a, 'gather').some(m => m.ph === 'fail')); assert.equal(SF.count(a.ch.pack, 'kindling'), 0); assert.ok(!(w.fires.get('realm') || []).length);
  const L = RES.pockets[0]; let at: { x: number; y: number } | null = null;
  for (let y = L[1] + 1; y < L[1] + L[2] - 1 && !at; y++) for (let x = L[0] + 1; x < L[0] + L[2] - 1 && !at; x++) if (COL.canStand(T.world, x + .5, y + .5)) at = { x: x + .5, y: y + .5 };
  const d = join(w, 'Delver', at!.x, at!.y); give(w, d, 'kindling');
  assert.equal(w.gather('Delver', { op: 'camp' }), 'You cannot light a fire here.'); assert.equal(SF.count(d.ch.pack, 'kindling'), 1);
});

test('Wendel\u2019s errand (CF1): until his fire is lit, the kindling catches even at no skill; without the errand it still fails', () => {
  const { w, out } = world(); const o = openGround(); const a = join(w, 'Wren', o.x, o.y); a.ch.skills.camping.v = 0;
  a.ch.quests = { CF1: { s: 'active', p: {} } }; give(w, a, 'kindling'); assert.equal(w.gather('Wren', { op: 'camp' }), null);
  assert.ok(!msgs(out, a, 'gather').some(m => m.ph === 'fail')); assert.equal((w.fires.get('realm') || []).length, 1, 'the beginner’s fire burns');
});
test('SBX-13: rain puts a campfire out after DOUSE_S seconds, and kindling will not catch in the rain (none spent)', () => {
  const { w, out } = world(); const o = openGround(); const a = join(w, 'Wren', o.x, o.y); a.ch.skills.camping.v = 1000;
  assert.ok(!WX.wet(WX.at(DRY, o.x, o.y)) && WX.wet(WX.at(WET, o.x, o.y)), 'the chosen times are dry and wet here');
  give(w, a, 'kindling', 2); assert.equal(w.gather('Wren', { op: 'camp' }), null);
  const lit = msgs(out, a, 'gather').find(m => m.ph === 'lit')!; assert.ok(lit, 'lit in the dry');
  /* a shower shorter than DOUSE_S spares it */
  w.wallNow = () => WET; ticks(w, WX.DOUSE_S - 6); w.wallNow = () => DRY; ticks(w, 2);
  assert.equal(w.fires.get('realm')!.length, 1, 'a short shower spares the fire'); assert.equal(w.fires.get('realm')![0].wetSince, null);
  /* steady rain puts it out: the fire-pit tile goes, the station goes, the lighter hears doused, the realm hears on: false */
  w.wallNow = () => WET; out.length = 0; ticks(w, WX.DOUSE_S + 1);
  assert.ok(!(w.fires.get('realm') || []).length, 'the rain put it out');
  assert.ok(msgs(out, a, 'gather').some(m => m.ph === 'doused'), 'the lighter is told the rain put it out');
  assert.ok(!msgs(out, a, 'gather').some(m => m.ph === 'out'));
  assert.equal(COL.tileAt(w.worldOf('realm'), lit.x, lit.y), COL.tileAt(T.world, lit.x, lit.y));
  assert.ok(!w.stationsOf('realm').some(s => s[1] === lit.x && s[2] === lit.y));
  /* in the rain the kindling will not catch, and is kept */
  assert.equal(w.gather('Wren', { op: 'camp' }), WX.TOO_WET); assert.equal(SF.count(a.ch.pack, 'kindling'), 1);
  w.wallNow = () => DRY; assert.equal(w.gather('Wren', { op: 'camp' }), null); assert.equal(SF.count(a.ch.pack, 'kindling'), 0, 'dry again: it catches');
});

test('SBX-13: the douse rule is pure and shared (shared/weather.js douseStep)', () => {
  const rain = { kind: 'rain' as const, i: 1 }, fog = { kind: 'fog' as const, i: 1 }, faint = { kind: 'rain' as const, i: .1 };
  assert.deepEqual(WX.douseStep(rain, null, 100), { wetSince: 100, out: false });
  assert.deepEqual(WX.douseStep(rain, 100, 100 + WX.DOUSE_S), { wetSince: 100, out: true });
  assert.deepEqual(WX.douseStep(fog, 100, 500), { wetSince: null, out: false }, 'fog does nothing to a fire');
  assert.deepEqual(WX.douseStep(faint, 100, 500), { wetSince: null, out: false }, 'a fading drizzle does nothing');
  assert.deepEqual(WX.douseStep(null, 100, 500), { wetSince: null, out: false }, 'no weather (a sealed pocket)');
});
