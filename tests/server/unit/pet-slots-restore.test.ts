/* QA-012 (issue #492): weighted control slots when pets are restored. A character's pets come back from the pets column by
   cleanRows (server/src/world/pets.ts), which keeps them by rows, not by control slots. The rule (src/skills.js SK.petSlots, SBX-14;
   docs/server/PETS.md "Control slots and bonded pets") is that pets kept from before control slots stay, even past five slots, and
   only a new pet (tamed, claimed, bought or traded in) has to fit. These tests play that policy through every path that restores
   or adds a pet: load, leave and come back, a restart from the saved column, a ridden horse, a bonded pet's spirit, the stable
   (in and out), buying an animal and the trade window. No valid pet may be lost on the way. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { cleanRows, cleanStabled, followerSlots } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';
import { TRADE, PET_TRADE_LINES } from '../../../server/src/world/trade';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const DAY = SF.SK.STABLE.DAY; const LIMIT = SF.SK.PET_LIMIT;
TRADE.settle = 0;
let n = 0;
function tamer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = () => {}; w.openRealm('realm', false);
  w.ledger = new Ledger(); let clock = 1_000 * DAY; w.wallNow = () => clock; w.placeKeepers('realm');
  return { w, out };
}
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
function join(w: World, name: string, x: number, y: number, pets: unknown, ch = tamer(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
/* beside Rolf, the Abeerdoom stablemaster */
function atStable(w: World) { const k = keeper(w, /Rolf/); assert.ok(k, 'Rolf'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p); return { k, p }; }
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const row = (id: string, type: string, o: any = {}) => Object.assign({ id, type, hp: 40, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0 }, o);
/* a saved column as the database gives it back (JSON), read again by a fresh world: a restart */
const column = (w: World, a: Actor) => JSON.parse(JSON.stringify(w.savedPets(a)));
const ids = (rows: { id: string }[] | undefined) => (rows || []).map(r => r.id).sort();
const types = (rows: { type: string }[] | undefined) => (rows || []).map(r => r.type).sort();

/* five dread spiders kept from before control slots: 15 slots of 5 */
const LEGACY = [1, 2, 3, 4, 5].map(i => row('mon:dread_spider:5' + i, 'dread_spider'));

test('QA-012 legacy owner: five 3-slot pets (15 of 5 slots) all come back, through a leave, a return and a restart', () => {
  assert.equal(SF.SK.slotsOf(LEGACY.map(r => r.type)), 15, 'over the limit by ten slots');
  const { w } = world(); const { p } = atStable(w);
  const a = join(w, 'Dorna', p.x, p.y, LEGACY);
  assert.equal(a.pets!.length, 5, 'every row kept'); assert.equal(w.livePets(a).length, 5, 'every pet in the world'); assert.equal(followerSlots(SF, a.pets), 15);
  /* leave the world and come back (the column written at leave time) */
  const col1 = column(w, a); assert.equal(cleanRows(SF, DATA.species, col1).length, 5);
  w.remove('Dorna'); const a2 = join(w, 'Dorna', p.x, p.y, col1);
  assert.equal(w.livePets(a2).length, 5); assert.deepEqual(types(a2.pets), types(LEGACY));
  /* a restart: a new world reads the same column */
  const col2 = column(w, a2); const { w: w2 } = world(); const { p: p2 } = atStable(w2);
  const a3 = join(w2, 'Dorna', p2.x, p2.y, col2); assert.equal(w2.livePets(a3).length, 5); assert.deepEqual(types(a3.pets), types(LEGACY));
});

test('QA-012 legacy owner: nothing new comes in while over the limit (stable claim, buying, trade); a stabled pet waits, never lost', () => {
  const { w } = world(); const { k, p } = atStable(w);
  const a = join(w, 'Dorna', p.x, p.y, LEGACY); setGold(a.ch.pack, 5000); setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100);
  /* buying a horse (1 slot) is refused at 15 */
  assert.match(String(w.counter('Dorna', { op: 'beast', at: k.nid, itemDef: 'horse' })), /too many followers/);
  assert.equal(a.pets!.length, 5);
  /* one spider goes into the stable: 12 slots, still over; it cannot be claimed back yet, and it stays stabled */
  const sp = w.livePets(a)[0]; assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: sp.nid }), null);
  assert.equal(a.pets!.length, 4); assert.equal(a.stabled!.length, 1); assert.equal(followerSlots(SF, a.pets), 12);
  const sid = a.stabled![0].id;
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: sid }), SF.SK.STABLE_LINES.full);
  assert.equal(a.stabled!.length, 1, 'the refused claim leaves it in the stable'); assert.equal(a.pets!.length, 4);
  /* the column keeps both lists, and a restart reads them back */
  const col = column(w, a); assert.equal(cleanRows(SF, DATA.species, col).length, 4); assert.deepEqual(ids(cleanStabled(SF, DATA.species, col)), [sid]);
  /* a spider fills 3 slots, so the claim fits only once 2 slots or fewer are live: stable three more (3 live: still refused),
     then the last (0 live): the first comes back */
  setSkill(a, 'veterinary', 100);
  for (const c of w.livePets(a).slice(0, 3)) assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: c.nid }), null);
  assert.equal(followerSlots(SF, a.pets), 3); assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: sid }), SF.SK.STABLE_LINES.full, '3 + 3 > 5');
  const lastOne = w.livePets(a)[0]; assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: lastOne.nid }), null);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: sid }), null, 'under the limit again: it fits');
  assert.equal(a.pets!.length + a.stabled!.length, 5, 'all five spiders still owned');
});

test('QA-012 legacy owner in the trade window: may give pets away, may not take one in while over the limit', () => {
  const { w, out } = world(); const { p } = atStable(w);
  const b = join(w, 'Bo', p.x, p.y, LEGACY), a = join(w, 'Ann', p.x + 1, p.y, [row('mon:boar:71', 'boar', { hp: 9 })]);
  w.step();
  const tr = (who: Actor) => [...out].reverse().find(m => m[0] === who && m[1] === 'trade')?.[2];
  /* Ann offers her boar: Bo (15 slots) cannot keep it */
  w.trade('Ann', { op: 'open', nid: b.nid }); let id = tr(a).id;
  const boar = w.livePets(a)[0]; boar.s.x = a.s.x + .5; boar.s.y = a.s.y;
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: boar.nid }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: tr(a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: tr(b).rev }), PET_TRADE_LINES.full('Bo'));
  assert.equal(w.trade('Ann', { op: 'cancel', id }), null);
  assert.equal(w.livePets(a).length, 1); assert.equal(w.livePets(b).length, 5, 'nothing moved');
  /* Bo gives a spider to Ann (1 + 3 = 4 slots): allowed, though Bo stays over the limit (12) */
  w.trade('Bo', { op: 'open', nid: a.nid }); id = tr(b).id;
  const sp = w.livePets(b)[0]; sp.s.x = b.s.x + .5; sp.s.y = b.s.y;
  assert.equal(w.trade('Bo', { op: 'pet', id, pet: sp.nid }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: tr(b).rev }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: tr(a).rev }), null);
  assert.equal(w.livePets(b).length, 4); assert.equal(w.livePets(a).length, 2); assert.equal(followerSlots(SF, b.pets), 12);
});

test('QA-012 a ridden horse and a bonded spirit among kept pets: restored with their state, counted, never dropped', () => {
  const rows = [row('mon:horse:1', 'horse', { rd: 1 }), row('mon:dread_spider:9', 'dread_spider', { bd: 1, gh: 1, hp: 1 }), ...[1, 2, 3].map(i => row('mon:dire_wolf:' + i, 'dire_wolf'))];
  assert.equal(SF.SK.slotsOf(rows.map(r => r.type)), 1 + 3 + 9);
  const { w } = world(); const { p } = atStable(w);
  const a = join(w, 'Dorna', p.x, p.y, rows);
  assert.equal(a.pets!.length, 5); assert.equal(a.ch.mount, 'horse', 'in the saddle'); assert.equal(w.livePets(a).length, 3, 'the horse and the spirit are out of the world');
  assert.equal(a.pets!.filter(r => r.gh === 1).length, 1); assert.equal(followerSlots(SF, a.pets), 13);
  const col = column(w, a); w.remove('Dorna');
  /* back as a ghost: the horse waits beside it (a ghost does not ride), the spirit stays a spirit */
  const ch = tamer('Dorna'); const g = w.add({ characterId: 'Dorna', accountId: 'acc-Dorna', realmId: 'realm', info: { characterId: 'Dorna', name: 'Dorna', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets: col, ghost: true }).actor;
  assert.equal(g.pets!.length, 5); assert.equal(g.ch.mount, undefined); assert.equal(w.livePets(g).length, 4, 'the horse on foot beside its owner');
  assert.equal(g.pets!.filter(r => r.gh === 1).length, 1); assert.deepEqual(types(g.pets), types(rows));
});
