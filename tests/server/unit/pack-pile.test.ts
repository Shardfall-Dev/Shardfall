/* Launch QA 12-17 (W1): a pack animal that dies, is released or runs wild drops its pack as a pile; a merged stack heavier than its owner
   can carry must still come up, in legal trips (EQ.pickupMost / item take + takeall in World.itemOp). Range, rights, crime, expiry
   and the journal are unchanged. */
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
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const S = SF.SK.STABLE; const DAY = S.DAY;
let n = 0;
function tamer() {
  const v = R.validateCreation({ name: 'Dorna', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false);
  const L = new Ledger(); w.ledger = L; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, out, saved, L, tick: (ms: number) => { clock += ms; }, at: () => clock };
}
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const boar = (i: number) => ({ id: 'mon:boar:9' + i, type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 4, fedAgo: 0 });
function beside(w: World, name: string, who: RegExp, pets: unknown[]) {
  w.placeKeepers('realm'); const k = keeper(w, who); assert.ok(k, 'a stablemaster ' + who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + k.post.name);
  const ch = tamer();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = p.x; a.s.y = p.y; a.viewing = true; return { a, k };
}
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const live = (w: World, a: Actor) => w.livePets(a);

/* a pack horse with 5 loads of 60 ore (merged to 300) and one light valuable behind it, owned by a STR 50 character */
function loadedHorse(name: string) {
  const ctx = world(); const { w } = ctx; const { a, k } = beside(w, name, /Rolf/, []); const ch = a.ch; ch.str = 50; a.ctx = MV.ctxFor(SF, ch);
  ch.pack.items = ch.pack.items.filter((i: any) => !SF.ITEMS[i.id].trade); setGold(ch.pack, 700); w.inventoryChanged(a, true);
  assert.equal(w.counter(name, { op: 'beast', at: k.nid, itemDef: 'pack_horse' }), null);
  const h = live(w, a)[0]; h.s.x = a.s.x + .8; h.s.y = a.s.y; setGold(ch.pack, 0);
  for (let i = 0; i < 5; i++) { const o = SF.newItem('ore', 60); o.sid = 'sid-ore-' + (++n); SF.addItem(ch.pack, o); w.inventoryChanged(a, true); assert.equal(w.pet(name, { op: 'load', nid: h.nid, item: o.sid }), null, 'load ' + i); }
  const gemId = Object.keys(SF.ITEMS).find(id => { const d = SF.ITEMS[id]; return d.trade && !d.stack && d.kg > 0 && d.kg <= .2 && !d.equip && !SF.SK.packLoadRefusal({ id, qty: 1, uid: 1 }, []); })!;
  const gem = SF.newItem(gemId, 1); gem.sid = 'sid-gem-' + (++n); SF.addItem(ch.pack, gem); w.inventoryChanged(a, true); assert.equal(w.pet(name, { op: 'load', nid: h.nid, item: gem.sid }), null);
  assert.equal(SF.count({ items: h.pet!.pack }, 'ore'), 300); assert.equal(h.pet!.pack!.length, 2, 'the five loads merged into one stack');
  return Object.assign(ctx, { a, h, ch, gemId });
}
const pileOf = (w: World) => [...w.remains.values()].find(r => /pack/.test(r.name))!;
const oreOn = (r: any) => SF.count(r.cont, 'ore');
const roomFor = (ch: any) => Math.floor((SF.EQ.capFor(ch).kg - SF.containerKg(ch.pack)) / SF.ITEMS.ore.kg + 1e-9);

for (const how of ['dies', 'is released', 'runs wild'] as const) test('a pack animal that ' + how + ' leaves a pile its owner can empty in trips', () => {
  const { w, a, h, ch, gemId, L } = loadedHorse('Dorna');
  if (how === 'dies') (w as any).petHurt(h, 9999, null);
  else if (how === 'is released') assert.equal(w.pet('Dorna', { op: 'release', nid: h.nid }), null);
  else { h.pet!.loyal = 1; h.pet!.fedAt = (w as any).now - 1e9; (w as any).loyaltyStep(); }
  assert.equal(live(w, a).length, 0); const r = pileOf(w); assert.ok(r, 'a pile named for its pack'); assert.equal(oreOn(r), 300);
  assert.ok(L.takeCharacter('Dorna').some(e => e.op === 'packdrop'), 'the drop is journaled');
  const room = roomFor(ch); assert.ok(room > 0 && room < 150, 'STR 50 cannot lift the 300, nor half (' + room + ')');
  const ore = () => r.cont.items.find((i: any) => i.id === 'ore');
  // Half: the most of the half that fits (it used to refuse and leave all 300)
  const msg = w.item('Dorna', { op: 'take', from: r.nid, item: ore().sid, qty: 150 });
  assert.match(String(msg), /You take \d+ of 150/); assert.equal(SF.count(ch.pack, 'ore'), room); assert.equal(oreOn(r), 300 - room);
  const j = L.takeCharacter('Dorna').find(e => e.op === 'item.take')!; assert.ok(j, 'the take is journaled');
  assert.equal(j.items.reduce((s: number, m: any) => s + m.qty, 0), room, 'the journal row carries what moved, no more');
  // zero fit: refused, nothing moves
  assert.match(String(w.item('Dorna', { op: 'take', from: r.nid, item: ore().sid })), /heavy/);
  assert.equal(SF.count(ch.pack, 'ore') + oreOn(r), 300, 'conservation');
  // a stale selection
  assert.equal(w.item('Dorna', { op: 'take', from: r.nid, item: 'sid-not-there' }), 'That item is gone.');
  // empty the backpack (a trip to the bank) and Take all: the gem behind the heavy ore comes too, then the most ore that fits
  ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'ore'); w.inventoryChanged(a, true);
  assert.equal(r.cont.items[0].id, 'ore', 'the heavy stack is first');
  const all = w.item('Dorna', { op: 'takeall', from: r.nid });
  assert.match(String(all), /^Some is left/); assert.equal(SF.count(ch.pack, gemId), 1, 'the light valuable is not left behind');
  assert.ok(SF.count(ch.pack, 'ore') > 0 && roomFor(ch) === 0, 'then as much ore as fits');
  assert.ok(SF.containerKg(ch.pack) <= SF.EQ.capFor(ch).kg + 1e-9, 'never over the carrying limit');
  // trips until the pile is empty; every unit accounted for
  let carried = room + SF.count(ch.pack, 'ore'), trips = 1;
  while (oreOn(r) && trips < 20) { ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'ore'); w.inventoryChanged(a, true); w.item('Dorna', { op: 'takeall', from: r.nid }); carried += SF.count(ch.pack, 'ore'); trips++; }
  assert.equal(oreOn(r), 0); assert.equal(carried, 300, 'conservation over every trip');
  const sids = new Set<string>(); for (const it of ch.pack.items) { assert.ok(!sids.has(it.sid), 'no shared id'); sids.add(it.sid); }
});

test('two looters share a dropped pack, each up to their own limit; range and expiry still hold; no crime', () => {
  const { w, a, h, ch } = loadedHorse('Dorna');
  const b = beside(w, 'Brin', /Rolf/, []).a; b.ch.str = 50; b.ch.pack.items = b.ch.pack.items.filter((i: any) => !SF.ITEMS[i.id].trade); w.inventoryChanged(b, true);
  (w as any).petHurt(h, 9999, null); const r = pileOf(w); b.s.x = r.s.x + .5; b.s.y = r.s.y; a.s.x = r.s.x - .5; a.s.y = r.s.y;
  const ore = () => r.cont.items.find((i: any) => i.id === 'ore');
  const noto0 = [(w as any).notoOf(a), (w as any).notoOf(b)];
  assert.equal(w.item('Dorna', { op: 'take', from: r.nid, item: ore().sid, qty: 60 }), null, 'exact amount');
  assert.match(String(w.item('Brin', { op: 'take', from: r.nid, item: ore().sid })), /You take/);
  const ra = SF.count(ch.pack, 'ore'), rb = SF.count(b.ch.pack, 'ore');
  assert.equal(ra, 60); assert.equal(rb, roomFor({ ...b.ch, pack: { items: [] } }), 'the second looter takes what fits for them');
  assert.equal(ra + rb + oreOn(r), 300, 'conservation between two looters');
  assert.deepEqual([(w as any).notoOf(a), (w as any).notoOf(b)], noto0, 'a pack pile is no one’s body: no crime');
  b.s.x = r.s.x + 9; assert.match(String(w.item('Brin', { op: 'takeall', from: r.nid })), /Move within/);
  r.expires = (w as any).now - 1; (w as any).decayStep();
  assert.equal(w.item('Dorna', { op: 'takeall', from: r.nid }), 'Those remains are gone.', 'expiry: the pile and what is left leave together');
});
