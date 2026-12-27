/* UOR-3g (pets): a pet goes through the secure trade window, as in the era's secure pet trading (Feb 2000): the owner's side shows
   the pet, the other side gold or items, and when both accept the pet changes master with them, in the same pair write.
   server/src/world/trade.ts (petOfferRefusal, petsAfter), World.trade 'pet' / 'unpet', tradeCommit; docs/server/TRADE.md "Pets". */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';
import { followerSlots } from '../../../server/src/world/pets';
import { TRADE, petOfferRefusal, petsAfter, PET_TRADE_LINES } from '../../../server/src/world/trade';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
TRADE.settle = 0;
let n = 0;
function person(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string][] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  w.onPair = (a, b) => pairs.push([a.characterId, b.characterId]); w.openRealm('realm', false);
  return { w, out, pairs };
}
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if ([0, 1, 2, 3].every(d => COL.canStand(T.world, x + d, y) && COL.canStand(T.world, x + d, y + 1))) return { x, y }; throw new Error('no spot'); }
const boar = (i: number, loyal = 10) => ({ id: 'mon:deer:7' + i, type: 'deer', hp: 9, order: 'follow', x: -1, y: -1, loyal, fedAgo: 0 });
function join(w: World, name: string, x: number, y: number, pets: unknown[]) {
  const ch = person(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.viewing = true; return a;
}
function pair(annPets: unknown[], boPets: unknown[] = []) {
  const o = spot(), env = world(), a = join(env.w, 'Ann', o.x, o.y, annPets), b = join(env.w, 'Bo', o.x + 1, o.y, boPets);
  env.w.step();
  env.w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(env.out, a).id;
  return Object.assign(env, { a, b, id, o });
}
const last = (out: [Actor, string, any][], a: Actor) => [...out].reverse().find(m => m[0] === a && m[1] === 'trade')?.[2];
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
const setGold = (a: Actor, g: number) => { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(a.ch.pack, it); } };

test('protocol: pet and unpet name an open trade and one pet (its nid), nothing else', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'trade', p }));
  assert.ok(ok({ op: 'pet', id: 1, pet: 40 }).ok); assert.ok(ok({ op: 'unpet', id: 1, pet: 40 }).ok);
  for (const p of [{ op: 'pet', id: 1 }, { op: 'pet', pet: 4 }, { op: 'pet', id: 1, pet: 0 }, { op: 'pet', id: 1, pet: '4' }, { op: 'pet', id: 1, pet: 4, gold: 3 }, { op: 'add', id: 1, item: '11111111-1111-4111-8111-111111111111', pet: 4 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('the pure rule: own, alive, not summoned, beside you, content enough, unloaded; the follower count after the trade', () => {
  const f = { found: true, mine: true, summon: false, dead: false, sameRealm: true, dist: 2, loyal: 10, packed: false };
  assert.equal(petOfferRefusal(f), null);
  assert.equal(petOfferRefusal({ ...f, mine: false }), PET_TRADE_LINES.notMine);
  assert.equal(petOfferRefusal({ ...f, summon: true }), PET_TRADE_LINES.summon);
  assert.equal(petOfferRefusal({ ...f, dist: TRADE.petReach + .1 }), PET_TRADE_LINES.far);
  assert.equal(petOfferRefusal({ ...f, loyal: TRADE.petLoyal - 1 }), PET_TRADE_LINES.unhappy);
  assert.equal(petOfferRefusal({ ...f, loyal: TRADE.petLoyal }), null);
  assert.equal(petOfferRefusal({ ...f, packed: true }), PET_TRADE_LINES.packed);
  assert.equal(petsAfter(4, 0, 1), 5); assert.equal(petsAfter(5, 1, 1), 5);
});

test('a pet sold for gold: the pet changes master, the gold moves, both in one pair write and one journal row', () => {
  const { w, out, pairs, a, b, id } = pair([boar(1)]); setGold(b, 500); const g0 = gold(a);
  const c = w.livePets(a)[0]; assert.ok(c, 'Ann has her boar in the world');
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c.nid }), null);
  const vb = last(out, b); assert.equal(vb.theirs.pets.length, 1); assert.equal(vb.theirs.pets[0].type, 'deer'); assert.equal(vb.theirs.pets[0].nid, c.nid);
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c.nid }), PET_TRADE_LINES.already);
  assert.equal(w.trade('Bo', { op: 'gold', id, gold: 300 }), null);
  const cy = join(w, 'Cy', a.s.x, a.s.y + 2, []); cy.armed = c.nid;   // someone fighting the pet under its old master
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b).rev }), null);
  assert.equal(last(out, a).k, 'done'); assert.deepEqual(last(out, b).pets, { got: [{ type: 'deer' }], gave: [] });
  assert.equal(w.livePets(a).length, 0); assert.equal(a.pets!.length, 0);
  assert.equal(w.livePets(b).length, 1); assert.equal(w.livePets(b)[0], c, 'the same creature, its id kept');
  assert.equal(c.pet!.owner, 'Bo'); assert.equal(c.pet!.ownerName, 'Bo'); assert.equal(c.pet!.order, 'follow'); assert.equal(c.pet!.loyal, 10);
  assert.equal(b.pets!.length, 1); assert.equal(b.pets![0].id, c.pet!.row);
  assert.equal(gold(a), g0 + 300); assert.equal(gold(b), 200);
  assert.deepEqual(pairs, [['Ann', 'Bo']]);
  assert.equal(w.savedPets(a)!.length, 0); assert.equal(w.savedPets(b)!.length, 1, 'what the pair write carries');
  const row = w.ledger!.takeCharacter('Ann').find(e => e.op === 'trade')!; assert.ok(row);
  assert.deepEqual((row.detail as any).pets, [{ pet: c.pet!.row, type: 'deer', from: 'Ann', to: 'Bo' }]);
  assert.equal(w.stats.petsTraded, 1);
  assert.equal(cy.armed, 0, 'whoever fought it stands down: a blow now would be an attack on Bo');
});

test('a traded horse is ridden by its new owner at once, and no longer by the old one', () => {
  const { w, out, a, b, id } = pair([{ ...boar(1), id: 'mon:horse:71', type: 'horse', hp: 30 }]), c = w.livePets(a)[0];
  assert.match(w.pet('Bo', { op: 'ride', nid: c.nid }) || '', /one of your horses/, 'not before the trade');
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c.nid }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b).rev }), null);
  out.length = 0; w.step();
  const seen = out.filter(m => m[0] === b && m[1] === 'actor.enter' && m[2].nid === c.nid); assert.equal(seen.length, 1, 'Bo meets it again in the next tick'); assert.equal(seen[0][2].owner, 'Bo');
  c.s.x = b.s.x + 1; c.s.y = b.s.y;
  assert.match(w.pet('Ann', { op: 'ride', nid: c.nid }) || '', /one of your horses/);
  assert.equal(w.pet('Bo', { op: 'ride', nid: c.nid }), null); assert.equal(b.ch.mount, 'horse');
});

test('a traded pet stops filling the giver’s control slots at once, also one that was ridden first, and after a relog', () => {
  const { w, out, a, b, id } = pair([{ ...boar(1), id: 'mon:horse:71', type: 'horse', hp: 30 }, { ...boar(2), id: 'mon:horse:72', type: 'horse', hp: 30 }, boar(3), boar(4), boar(5)]);
  const slots = (x: Actor) => followerSlots(SF, x.pets); assert.equal(slots(a), 5);
  const c0 = w.livePets(a).find(c => c.type === 'horse')!; c0.s.x = a.s.x + .8; c0.s.y = a.s.y;
  assert.equal(w.pet('Ann', { op: 'ride', nid: c0.nid }), null); w.step(); assert.equal(slots(a), 5, 'a ridden horse still counts');
  assert.equal(w.pet('Ann', { op: 'dismount' }), null); w.step(); assert.equal(slots(a), 5);
  const c = w.livePets(a).find(x => x.id === a.pets!.find(r => r.type === 'horse')!.id)!;
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c.nid }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b).rev }), null);
  assert.equal(slots(a), 4); assert.equal(slots(b), 1); w.step(); assert.equal(slots(a), 4);
  assert.equal(SF.SK.slotRefusal(slots(a), 'rat'), null, 'a horse and three small animals leave one slot');
  assert.match(SF.SK.slotRefusal(slots(a), 'boar'), /needs 2 control slots.*1 free.*4 of 5/);
  a.pets!.find(r => r.type === 'horse')!.gh = 1; a.pets!.find(r => r.type === 'horse')!.bd = 1;   // stands for a bonded pet that died
  const news = () => [...out].reverse().find(m => m[0] === a && m[2].ph === 'slots')?.[2]; out.length = 0; for (let i = 0; i < 21; i++) w.step();
  assert.equal(news()?.used, 4, 'the page hears the count'); assert.ok(news().off.some((o: any) => o.type === 'horse' && o.why === 'spirit'));
  out.length = 0; for (let i = 0; i < 21; i++) w.step(); assert.equal(news(), undefined, 'and only when it changed');
  w.welcomeBack('Ann'); for (let i = 0; i < 21; i++) w.step(); assert.equal(news()?.used, 4, 'a new page hears it again');
  delete a.pets!.find(r => r.gh)!.gh;
  const saved = JSON.parse(JSON.stringify(w.savedPets(a))), x = a.s.x, y = a.s.y; w.remove('Ann');
  const a2 = join(w, 'Ann', x, y, saved); w.step(); assert.equal(slots(a2), 4, 'after a relog'); assert.equal(w.livePets(a2).length, 4); assert.equal(w.livePets(b).length, 1);
});

test('refusals: someone else’s pet, a far pet, an unhappy one; the receiver at the follower limit refuses on accept and nothing moves', () => {
  const { w, out, a, b, id } = pair([boar(1), boar(2, 2)], [boar(3), boar(4), boar(5), boar(6), boar(7)]);
  const [c1, c2] = w.livePets(a), bc = w.livePets(b)[0];
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: bc.nid }), PET_TRADE_LINES.notMine);
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c2.nid }), PET_TRADE_LINES.unhappy);
  const x0 = c1.s.x; c1.s.x = a.s.x + TRADE.petReach + 1; assert.equal(w.trade('Ann', { op: 'pet', id, pet: c1.nid }), PET_TRADE_LINES.far); c1.s.x = x0;
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c1.nid }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b).rev }), PET_TRADE_LINES.full('Bo'));
  assert.equal(c1.pet!.owner, 'Ann'); assert.equal(a.pets!.length, 2); assert.equal(b.pets!.length, 5);
  assert.equal(last(out, a).mine.ok, false, 'acceptances taken back');
  /* a swap keeps Bo at five: one of his for Ann's */
  assert.equal(w.trade('Bo', { op: 'pet', id, pet: bc.nid }), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a).rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b).rev }), null);
  assert.equal(c1.pet!.owner, 'Bo'); assert.equal(bc.pet!.owner, 'Ann'); assert.equal(a.pets!.length, 2); assert.equal(b.pets!.length, 5);
});

test('a pet that wanders off, dies or is taken back leaves the offer as a new revision; unpet removes it', () => {
  const { w, out, a, id } = pair([boar(1), boar(2)]);
  const [c1, c2] = w.livePets(a);
  w.trade('Ann', { op: 'pet', id, pet: c1.nid }); w.trade('Ann', { op: 'pet', id, pet: c2.nid });
  const r0 = last(out, a).rev; assert.equal(last(out, a).mine.pets.length, 2);
  assert.equal(w.trade('Ann', { op: 'unpet', id, pet: c2.nid }), null); assert.equal(last(out, a).mine.pets.length, 1); assert.ok(last(out, a).rev > r0);
  assert.equal(w.trade('Ann', { op: 'unpet', id, pet: c2.nid }), PET_TRADE_LINES.notOffered);
  c1.pet!.loyal = 1; w.step(); w.step(); w.step();
  const v = last(out, a); assert.equal(v.mine.pets, undefined, 'the hungry pet left the offer');
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: v.rev }), 'Nothing is offered yet.');
});
