/* Gear sets and restocking (docs/design/GEAR_SETS.md): the rules in shared/loadout.js and the server's item { op: 'dress' },
   counter { op: 'restock' } and kit { sets, stock }. The page only asks; nothing here may move, make or lose a unit it should not. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import LO = require('../../../shared/loadout');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { allItems } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(), SF = R.SF, CR = SF.CREATION;
let n = 0; const sid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
function fighter() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 60, dex: 10, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: 100, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: sid() }, i)));
  for (const s in ch.equip) ch.equip[s] = null; ch.pack.items.length = 0; ch.bank.items.length = 0; return ch;
}
function put(c: any, id: string, qty = 1) { const it = SF.newItem(id, qty); it.sid = sid(); c.items.push(it); return it; }
function setup() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = [], saved: string[] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.kind === 'bank')!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!, ch = fighter();
  const a = w.add({ characterId: 'Tess', accountId: 'acc', realmId: 'realm', info: { characterId: 'Tess', name: 'Tess', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
  a.s.x = p.x; a.s.y = p.y; for (let i = 0; i < 300; i++) w.step(); a.s.x = p.x; a.s.y = p.y; out.length = 0; saved.length = 0;
  const kit = () => [...out].reverse().find(m => m[1] === 'combat' && m[2].k === 'kit')?.[2];
  return { w, a, k, ch: a.ch, out, saved, kit };
}
const units = (ch: any) => { const m: Record<string, number> = {}; for (const it of allItems(ch).sort((a: any, b: any) => a.id < b.id ? -1 : 1)) m[it.id] = (m[it.id] || 0) + it.qty; return m; };
const dress = (w: World, items: string[]) => w.item('Tess', { op: 'dress', items } as any);

test('protocol: dress, restock and kit take well-formed lists only', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok, id = '11111111-1111-4111-8111-111111111111';
  assert.ok(ok('item', { op: 'dress', items: [id] }));
  for (const p of [{ op: 'dress' }, { op: 'dress', items: [] }, { op: 'dress', items: ['x'] }, { op: 'dress', items: [id, id] }, { op: 'dress', items: Array(40).fill(id) }, { op: 'dress', items: [id], item: id }]) assert.equal(ok('item', p), false, JSON.stringify(p));
  assert.ok(ok('counter', { op: 'restock', at: 3, stock: [['bandage', 100]] }));
  for (const p of [{ op: 'restock', at: 3 }, { op: 'restock', at: 3, stock: [['bandage', 0]] }, { op: 'restock', at: 3, stock: [['bandage', 1.5]] }, { op: 'restock', at: 3, stock: [['bandage', 1e9]] }, { op: 'restock', at: 3, stock: [['Bad!', 1]] }, { op: 'restock', at: 3, stock: Array(60).fill(['bandage', 1]) }, { op: 'restock', stock: [['bandage', 1]] }]) assert.equal(ok('counter', p), false, JSON.stringify(p));
  const sets = [{ n: 'Duel', it: { weapon: ['sword', id] } }, null, null, null, null];
  assert.ok(ok('kit', { sets, stock: [['bandage', 100]] })); assert.ok(ok('kit', LO.empty()));
  for (const p of [{}, { sets }, { sets: 'x', stock: [] }, { sets, stock: [['bandage', -1]] }, { sets: Array(50).fill(null), stock: [] }]) assert.equal(ok('kit', p), false, JSON.stringify(p));
});

test('dress: the whole set goes on by the rules of dressing by hand, once, and is saved', () => {
  const { w, ch, saved, kit } = setup(), a = put(ch.pack, 'sword'), b = put(ch.pack, 'ringmail_tunic'), c = put(ch.pack, 'buckler'), u = JSON.stringify(units(ch));
  assert.equal(dress(w, [a.sid, b.sid, c.sid]), null);
  assert.deepEqual([ch.equip.weapon, ch.equip.chest, ch.equip.shield], [a, b, c]); assert.equal(ch.pack.items.length, 0); assert.deepEqual(saved, ['Tess']);
  assert.deepEqual([kit().on.length, kit().worn, kit().gone, kit().refused.length], [3, 0, 0, 0]);
  saved.length = 0; assert.equal(dress(w, [a.sid]), null); assert.equal(kit().worn, 1); assert.deepEqual(saved, [], 'nothing changed: nothing written'); assert.equal(JSON.stringify(units(ch)), u);
});

test('dress: what is banked, gone, someone else’s, broken or too heavy is left out; the rest goes on', () => {
  const { w, ch, kit } = setup(), mine = put(ch.pack, 'sword'), bank = put(ch.bank, 'ringmail_tunic'), broken = put(ch.pack, 'buckler'); broken.cond = 0;
  assert.equal(dress(w, [mine.sid, bank.sid, broken.sid, sid()]), null);
  assert.equal(ch.equip.weapon, mine); assert.equal(ch.equip.chest, null); assert.equal(ch.equip.shield, null); assert.ok(ch.bank.items.includes(bank), 'a banked piece stays in the bank');
  assert.equal(kit().gone, 2); assert.match(kit().refused[0][1], /broken/);
  const weak = setup(), plate = put(weak.ch.pack, 'plate_chest'); weak.ch.str = 10; assert.equal(dress(weak.w, [plate.sid]), null); assert.equal(weak.ch.equip.chest, null); assert.equal(weak.kit().refused.length, 1); assert.ok(weak.ch.pack.items.includes(plate));
});

test('dress: not within ten seconds of a fight, and never by a ghost', () => {
  const { w, a, ch } = setup(), s = put(ch.pack, 'sword'); a.lastCombat = (w as any).now;
  assert.match(dress(w, [s.sid])!, /10 seconds/); assert.equal(ch.equip.weapon, null);
  a.lastCombat = (w as any).now - 11; a.ghost = true; assert.ok(dress(w, [s.sid])); assert.equal(ch.equip.weapon, null); a.ghost = false; assert.equal(dress(w, [s.sid]), null); assert.equal(ch.equip.weapon, s);
});

test('restock: tops the backpack up to the amounts from the bank; no unit is made or lost; an empty bank is said', () => {
  const { w, ch, k, saved, kit } = setup(); put(ch.pack, 'bandage', 12); put(ch.bank, 'bandage', 60); put(ch.bank, 'bandage', 60); put(ch.bank, 'ginseng', 20); const u = JSON.stringify(units(ch));
  const go = (stock: any) => w.counter('Tess', { op: 'restock', at: k.nid, stock } as any);
  assert.equal(go([['bandage', 100], ['ginseng', 50], ['arrow', 10]]), null);
  assert.equal(SF.count(ch.pack, 'bandage'), 100); assert.equal(SF.count(ch.pack, 'ginseng'), 20); assert.equal(JSON.stringify(units(ch)), u); assert.equal(saved.length, 1);
  assert.deepEqual(kit().got, [['bandage', 88], ['ginseng', 20]]); assert.deepEqual(kit().short, [['ginseng', 30, 'bank'], ['arrow', 10, 'bank']]);
  for (const it of allItems(ch)) assert.ok(typeof it.sid === 'string', 'every stack has its own id'); assert.equal(new Set(allItems(ch).map((i: any) => i.sid)).size, allItems(ch).length, 'no id twice');
  saved.length = 0; assert.equal(go([['bandage', 100]]), null); assert.equal(kit().full, true); assert.deepEqual(saved, [], 'already stocked: nothing written');
});

test('restock: the carrying limit holds; only at a bank and within reach; only things that stack and can be traded', () => {
  const { w, a, ch, k, kit } = setup(); ch.str = 10; put(ch.bank, 'ironbar', 5000); const go = (stock: any, at = k.nid) => w.counter('Tess', { op: 'restock', at, stock } as any);
  assert.ok(LO.canStock(SF, 'ironbar')); assert.equal(go([['ironbar', 5000]]), null); assert.ok(SF.containerKg(ch.pack) <= SF.EQ.capFor(ch).kg + 1e-9); assert.equal(units(ch).ironbar, 5000); assert.equal(kit().short[0][2], 'heavy');
  const shop = [...w.keepers.values()].find(x => x.post.kind === 'shop')!, bx = a.s.x, by = a.s.y; a.s.x = shop.s.x; a.s.y = shop.s.y; assert.match(go([['ironbar', 5000]], shop.nid)!, /no bank/); assert.match(go([['ironbar', 5000]])!, /no longer at the counter/); a.s.x = bx; a.s.y = by;
  put(ch.bank, 'sword'); assert.equal(go([['sword', 1]]), null); assert.equal(SF.count(ch.pack, 'sword'), 0, 'gear is not stock');
});

test('kit: kept clean on the actor for the next save, and never acted on', () => {
  const { w, a, ch } = setup(), s = put(ch.pack, 'sword'), before = JSON.stringify(units(ch));
  assert.equal(w.setKit('Tess', { sets: [{ n: '<b>Duel</b>', it: { weapon: ['sword', s.sid], chest: ['sword', s.sid] } }, null, null, null, null], stock: [['bandage', 5], ['nosuch', 5], ['sword', 1]] }), null);
  assert.deepEqual(a.kit, { sets: [{ n: 'bDuelb', it: { weapon: ['sword', s.sid] } }, null, null, null, null], stock: [['bandage', 5]], macros: Array(8).fill(null) }); assert.equal(a.dirty, true);
  assert.equal(ch.equip.weapon, null); assert.equal(JSON.stringify(units(ch)), before); assert.ok(w.setKit('Nobody', LO.empty()));
});

test('macros: a short list of ordinary action ids, kept and never run; a macro cannot hold a macro, a bar slot or a window', () => {
  const ok = (macros: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'kit', p: { sets: [], stock: [], macros } })).ok;
  assert.ok(ok([{ n: 'Heal', s: ['spell:magery.29', 'tgt:self'] }, null])); assert.ok(ok(Array(8).fill({ n: 'x'.repeat(20), s: Array(12).fill('eq:11111111-1111-4111-8111-111111111111') })), 'the largest one fits a message');
  for (const m of ['x', Array(9).fill(null), [{ n: 'a', s: [] }], [{ n: 'a', s: Array(13).fill('tgt:self') }], [{ n: 'a', s: ['slot:1'] }], [{ n: 'a', s: ['mv:u'] }], [{ n: 'a', s: ['tgt:self'], every: 5 }], [{ n: 5, s: ['tgt:self'] }]]) assert.equal(ok(m), false, JSON.stringify(m).slice(0, 80));
  for (const id of ['act:macro_1', 'act:ui_bag', 'ui:bag', 'slot:1', 'vis:1', 'mv:u', 'act:pet_dismiss', 'act:', 5, null]) assert.equal(LO.canStep(id), false, String(id));
  for (const id of ['act:firstaid', 'act:set_1', 'act:restock', 'act:pet_guard', 'spell:magery.29', 'tgt:self', 'eq:12']) assert.ok(LO.canStep(id), id);
  const { w, a, ch, out } = setup(), before = JSON.stringify(units(ch)); put(ch.pack, 'bandage', 3); const u = JSON.stringify(units(ch)); assert.notEqual(before, u);
  assert.equal(w.setKit('Tess', { sets: [], stock: [], macros: [{ n: 'M', s: ['act:firstaid', 'act:macro_2', 'tgt:self'] }] }), null); assert.deepEqual(a.kit!.macros[0], { n: 'M', s: ['act:firstaid', 'tgt:self'] });
  out.length = 0; for (let i = 0; i < 100; i++) w.step(); assert.equal(JSON.stringify(units(ch)), u, 'the server only keeps it'); assert.ok(!out.some(m => m[1] === 'combat' && m[2].k === 'kit'));
});

test('clean never throws and always gives a small, well-formed value', () => {
  for (const v of [undefined, null, 0, 'x', [], { sets: {} }, { sets: [[], 1, { it: null }], stock: [null, 3, ['bandage']] }, JSON.parse('{"sets":[{"it":{"__proto__":["sword","1"]}}],"stock":[["constructor",5],["toString",1]]}')]) assert.deepEqual(LO.clean(SF, v), LO.empty(), JSON.stringify(v));
});
