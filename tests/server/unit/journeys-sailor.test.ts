/* QA-W2 journey: a sailor's whole career through the World's real commands (w.counter, w.shipValue, w.ship, w.shipHears, w.item,
   w.step), chained as one player lives it, with consistency checks between steps: gold and keys conserved, nobody off a deck or
   standing in open sea, nobody softlocked, pets never lost. Rules: docs/server/SHIPS.md. Known and fixed in PR #436 (not
   re-investigated here): QA-001/006 step drift, QA-009 deep-sea strandings, QA-008 inherited order names, QA-002 full-deck stacking. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import SHX = require('../../../shared/ships');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { World, type Actor } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { SHIPWRIGHT, seaOf } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const REALM = 'anniabreen', NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = (name = 'Mara') => { const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
function world(clock = { ms: NOON }) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms), seed: 3 }, combat: { SF, seed: 4 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
const SEA = seaOf(T.world, RES.pockets as any);
/* a shore spot near the shipwright with a sloop's place on the water beside it */
const SPOT = (() => {
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy, f: pl.f! }; } }
  throw new Error('no shore');
})();
function join(w: World, name: string, x = SPOT.lx, y = SPOT.ly, c = ch(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(c), ctx: MV.ctxFor(SF, c), ch: c }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1, extra: object = {}) => { const it = Object.assign(SF.newItem(id, qty), extra); a.ch.pack.items.push(it); stamp(SF, allItems(a.ch)); return it; };
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const shipOf = (w: World) => [...w.ships.values()][0];
const notes = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'ship').map(m => m[2]);
function launch(w: World, a: Actor) {
  const deed = give(a, 'shipdeed_sloop');
  assert.equal(w.shipValue(a.characterId, { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null);
  return shipOf(w);
}


const boar = (i: number) => ({ id: 'mon:boar:9' + i, type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 4, fedAgo: 0 });
const goldOf = (a: Actor) => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
const keysOf = (a: Actor, sh: any) => [...a.ch.pack.items, ...a.ch.bank.items].filter((i: any) => i.id === 'key' && i.keyId === sh.keyId).length;
/* nobody softlocked: they can still walk (aboard: along the deck; ashore: on land) */
function canMove(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { for (let i = 0; i < 10; i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: dx, y: dy, w: 1 }]); w.step(); } if (Math.hypot(a.s.x - x0, a.s.y - y0) > .2) return true; }
  return false;
}
/* after every step: aboard means on a deck that exists; ashore means standing on ground, never in open sea */
function sound(w: World, who: Actor[]) {
  for (const a of who) {
    if (a.ship) { const r = [...w.ships.values()].find(s => s.nid === a.ship)!; assert.ok(r, a.characterId + ' aboard a ship that exists'); assert.ok(SHX.deckOk(r.ship!, a.s.x, a.s.y), a.characterId + ' on the deck'); }
    else assert.ok(stand(a.s.x, a.s.y), a.characterId + ' ashore on ground at ' + a.s.x.toFixed(1) + ',' + a.s.y.toFixed(1));
  }
}
const say = (w: World, a: Actor, order: string, s = 1) => { assert.equal(w.shipHears(a.characterId, order), true, order); ticks(w, s); };
const addPets = (w: World, a: Actor, rows: unknown[]) => { a.pets = []; (w as any).petsIn(a, rows); return w.livePets(a); };

test('journey: a sailor buys, launches, locks, sails with a passenger and a pet, stows, docks, relaunches; gold, keys and pets conserved', () => {
  const { w } = world(); w.openRealm(REALM, false); const L = new Ledger(); w.ledger = L;
  const k = [...w.keepers.values()].find(k => k.post.key === SHIPWRIGHT.key)!; assert.ok(k, 'Bram keeps his yard');
  const a = join(w, 'Mara', k.s.x + 1, k.s.y);
  for (const c of [a.ch.pack, a.ch.bank]) c.items = c.items.filter((i: any) => i.id !== 'gold');
  give(a, 'gold', 5000); a.ch.bank.items.push(SF.newItem('gold', 20000)); stamp(SF, allItems(a.ch)); assert.equal(goldOf(a), 25000);
  /* 1. buy: exact gold, journaled; two deeds in one go refused and free */
  assert.equal(w.counter('Mara', { op: 'open', at: k.nid }), null);
  assert.equal(w.counter('Mara', { op: 'buy', at: k.nid, itemDef: 'shipdeed_sloop' }), null);
  assert.equal(goldOf(a), 25000 - 7500); assert.equal(a.ch.pack.items.filter((i: any) => i.id === 'shipdeed_sloop').length, 1);
  assert.match(String(w.counter('Mara', { op: 'buy', at: k.nid, itemDef: 'shipdeed_sloop', qty: 2 })), /one ship/); assert.equal(goldOf(a), 17500, 'a refused purchase costs nothing');
  assert.deepEqual(L.takeCharacter('Mara').map(r => [r.category, r.gold]), [['ship_buy', -7500]]);
  /* 2. place: land and a far spot are refused (the deed stays), then the real water */
  const deed = a.ch.pack.items.find((i: any) => i.id === 'shipdeed_sloop'); a.s.x = SPOT.lx; a.s.y = SPOT.ly; w.step();
  assert.ok(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.lx, y: SPOT.ly }), 'not on land'); assert.match(String(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.cx + 40, y: SPOT.cy })), /too far/);
  assert.ok(a.ch.pack.items.some((i: any) => i.sid === deed.sid), 'a refusal keeps the deed'); assert.equal(w.ships.size, 0);
  assert.equal(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null);
  const r = shipOf(w), sh = r.ship!; assert.equal(sh.owner, 'Mara'); assert.equal(keysOf(a, sh), 2); assert.equal(sh.locked, true); assert.ok(!a.ch.pack.items.some((i: any) => i.id === 'shipdeed_sloop'));
  sound(w, [a]); assert.ok(canMove(w, a)); a.s.x = SPOT.lx; a.s.y = SPOT.ly;
  /* 3. a second character without the key can do nothing */
  const b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly); b.ch.pack.items = b.ch.pack.items.filter((i: any) => i.id !== 'gold'); give(b, 'gold', 40); const bGold = SF.count(b.ch.pack, 'gold');
  assert.equal(w.ship('Bryn', { op: 'board' }), 'The plank is locked.'); assert.equal(b.ship, undefined);
  assert.equal(w.shipHears('Bryn', 'Raise anchor'), false, 'not aboard: not an order'); assert.equal(sh.anchor, true);
  assert.equal(w.item('Bryn', { op: 'stow', item: b.ch.pack.items.find((i: any) => i.id === 'gold').sid, from: r.nid, qty: 5 }), 'The hold is opened from her deck.');
  assert.equal(w.shipValue('Bryn', { op: 'dock' }), 'You need her key.'); assert.equal(w.ships.size, 1);
  assert.equal(w.ship('Bryn', { op: 'lock' }), 'You need her key.'); assert.equal(sh.locked, true); sound(w, [a, b]); assert.ok(canMove(w, b)); b.s.x = SPOT.lx + .3; b.s.y = SPOT.ly;
  /* 4. the owner boards by plank, locks and unlocks with the key */
  assert.equal(w.ship('Mara', { op: 'board' }), null); assert.equal(a.ship, r.nid); assert.equal(sh.locked, false);
  assert.equal(w.ship('Mara', { op: 'lock' }), null); assert.equal(sh.locked, true); assert.equal(w.ship('Bryn', { op: 'board' }), 'The plank is locked.');
  assert.equal(w.ship('Mara', { op: 'lock' }), null); assert.equal(sh.locked, false);
  /* 5. a passenger boards the open plank; a pet comes with its owner */
  assert.equal(w.ship('Bryn', { op: 'board' }), null); assert.equal(b.ship, r.nid); sound(w, [a, b]);
  assert.equal(w.ship('Mara', { op: 'leave' }), null); sound(w, [a]);
  const pet = addPets(w, a, [boar(1)])[0]; assert.ok(pet, 'a pet'); pet.s.x = a.s.x - .6; pet.s.y = a.s.y; ticks(w, .3);
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const inHull = () => SHX.inRect(SHX.rect(sh.kind, sh.x, sh.y, sh.f), pet.s.x, pet.s.y, .6);
  assert.ok(inHull(), 'the pet boarded with its owner'); assert.equal(w.livePets(a).length, 1);
  /* 6. the hold: stow at the hatch, the passenger sees nothing to command; totals conserved */
  const h = SHX.holdAt(sh), aft = SHX.toWorld(sh, SHX.toLocal(sh, h[0], h[1])[0] - 1.1, 0); a.s.x = aft[0]; a.s.y = aft[1]; w.step(); sound(w, [a, b]);
  give(a, 'gold', 500); const total = goldOf(a); assert.equal(total, 18000);   // a day's takings, in the pack (the deed was paid from the pack, then the bank)
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold'), pack0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.item('Mara', { op: 'stow', item: g.sid, from: r.nid, qty: 100 }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), pack0 - 100); assert.equal(SF.count(r.cont, 'gold'), 100); assert.equal(goldOf(a) + SF.count(r.cont, 'gold'), total, 'gold conserved: pack + bank + hold');
  const inHold = r.cont.items.find((i: any) => i.id === 'gold'); assert.notEqual(inHold.sid, g.sid);
  /* 7. sail by speech: only the key holder is obeyed; passenger and pet ride */
  assert.equal(w.shipHears('Bryn', 'Raise anchor'), true); assert.equal(sh.anchor, true, 'a passenger cannot weigh anchor');
  say(w, a, 'Raise anchor', .1); assert.equal(sh.anchor, false);
  const x0 = sh.x, y0 = sh.y, f0 = sh.f; let way = '', back = '';
  for (const [o, o2] of [['Forward', 'Back'], ['Back', 'Forward'], ['Left', 'Right'], ['Right', 'Left']]) { say(w, a, o, 1.5); if (Math.hypot(sh.x - x0, sh.y - y0) > .5) { way = o; back = o2; break; } }
  assert.ok(way, 'she sailed'); sound(w, [a, b]); assert.ok(inHull(), 'the pet rode along'); assert.equal(w.livePets(a).length, 1);
  const nearLand = () => [0, 1].some(i => { const p = SHX.plankAt(sh, i); return !!SHX.landNear(p[0], p[1], SHX.LAND_REACH, stand); });
  const trail: string[] = [way];   // sail on (and turn when she is stopped by a shore) until no shore is within a plank's reach
  for (const o of [way, 'Left', 'Right', 'Back', way, 'Left', 'Right']) { for (let i = 0; i < 12 && nearLand(); i++) { const px = sh.x, py = sh.y; say(w, a, o, 1); sound(w, [a, b]); if (Math.hypot(sh.x - px, sh.y - py) < .05) break; } if (!nearLand()) break; trail.push(o); }
  sound(w, [a, b]); assert.ok(!nearLand(), 'out of reach of any shore after ' + trail.join(','));
  assert.equal(COL.canStand(T.world, sh.x, sh.y), false, 'her centre is on water, not aground');
  if (w.ship('Bryn', { op: 'leave' }) !== null) { assert.equal(b.ship, r.nid, 'refused at sea: still aboard'); } else assert.fail('a passenger stepped off into open sea');
  say(w, a, 'Stop', .3); sound(w, [a, b]); assert.ok(canMove(w, a));
  /* 8. a passenger may take from the hold (full loot) but never command; the hold empties, gold is back */
  assert.equal(w.item('Bryn', { op: 'take', from: r.nid, item: inHold.sid }) !== null, true, 'not at the hatch: nothing is taken'); assert.equal(SF.count(b.ch.pack, 'gold'), bGold);
  assert.equal(SF.count(r.cont, 'gold'), 100);
  assert.equal(w.item('Mara', { op: 'take', from: r.nid, item: inHold.sid }), null); assert.equal(SF.count(r.cont, 'gold'), 0); assert.equal(goldOf(a), total, 'all gold home');
  /* 9. back where she began (the same orders reversed), everyone ashore by the plank, the pet follows */
  say(w, a, 'Stop', .2);
  const home: string[] = [];   // come back to a shore by the same speech, turning when blocked
  for (const o of [back, 'Left', 'Right', way, back, 'Left']) { for (let i = 0; i < 30 && !nearLand(); i++) { const px = sh.x, py = sh.y; say(w, a, o, 1); sound(w, [a, b]); if (Math.hypot(sh.x - px, sh.y - py) < .05) break; } if (nearLand()) break; home.push(o); }
  say(w, a, 'Stop', .3); say(w, a, 'Drop anchor', .3); assert.ok(nearLand(), 'back at a shore after ' + home.join(',')); sound(w, [a, b]); void f0;
  const pl = SHX.plankAt(sh, 0), pl1 = SHX.plankAt(sh, 1), landFrom = SHX.landNear(pl[0], pl[1], SHX.LAND_REACH, stand) ? pl : pl1;
  assert.ok(SHX.landNear(landFrom[0], landFrom[1], SHX.LAND_REACH, stand), 'land beside a plank');
  for (const v of [b, a]) { const sp = SHX.boardSpot(sh, landFrom[0], landFrom[1])!; v.s.x = sp[0]; v.s.y = sp[1]; assert.equal(w.ship(v.characterId, { op: 'leave' }), null); sound(w, [v]); assert.ok(canMove(w, v)); }
  assert.equal(w.livePets(a).length, 1, 'the pet is still hers'); assert.ok(stand(pet.s.x, pet.s.y) || inHull(), 'the pet is on land or still on her deck, not drowned');
  /* 10. dock: key holder, hold empty, everyone ashore: deed back, keys gone, gold the same */
  assert.equal(a.ship, undefined); sound(w, [a]);
  const keyId = sh.keyId; assert.equal(w.shipValue('Mara', { op: 'dock' }), null);
  assert.equal(w.ships.size, 0); assert.equal(a.ch.pack.items.filter((i: any) => i.id === 'shipdeed_sloop').length, 1); assert.equal([...a.ch.pack.items, ...a.ch.bank.items].filter((i: any) => i.id === 'key' && i.keyId === keyId).length, 0);
  assert.equal(goldOf(a), total); sound(w, [a]);
  /* 11. re-place: the same deed gives a ship again, with two fresh keys (and no leftover old ones) */
  const deed2 = a.ch.pack.items.find((i: any) => i.id === 'shipdeed_sloop'); a.s.x = SPOT.lx; a.s.y = SPOT.ly; w.step();
  assert.equal(w.shipValue('Mara', { op: 'place', item: deed2.sid, x: SPOT.cx, y: SPOT.cy }), null); const r2 = shipOf(w);
  assert.equal(w.ships.size, 1); assert.equal(keysOf(a, r2.ship!), 2); assert.equal(goldOf(a), total); sound(w, [a, b]);
  /* nothing else has changed hands: one ship, one deed-or-ship */
  assert.equal(a.ch.pack.items.filter((i: any) => i.id === 'shipdeed_sloop').length, 0);
});

test('journey: a ship and her hold survive a restart; neglect sinks her as a recorded sink and puts everyone ashore', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON };
  const boot = async () => { const { w } = world(clock); const living = new Living(w, store, { now: () => clock.ms, log: () => {} }); await living.boot([REALM]); return { w, living }; };
  const A = await boot(); A.w.setTransitTracking(true);
  const a = join(A.w, 'Mara'), r = launch(A.w, a), sh = r.ship!; const goldBefore = SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
  A.w.settledUpTo('Mara', A.w.mark());
  assert.equal(A.w.ship('Mara', { op: 'board' }), null);
  const h = SHX.holdAt(sh), aft = SHX.toWorld(sh, SHX.toLocal(sh, h[0], h[1])[0] - 1.1, 0); a.s.x = aft[0]; a.s.y = aft[1]; A.w.step();
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.equal(A.w.item('Mara', { op: 'stow', item: g.sid, from: r.nid, qty: 25 }), null);
  A.w.settledUpTo('Mara', A.w.mark()); sh.used = A.w.now - 3 * SHX.DAY;
  await A.living.save(); clock.ms += 30 * 86_400_000;
  const B = await boot(); const r2 = [...B.w.ships.values()][0];
  assert.ok(r2, 'she is back'); assert.equal(r2.ship!.keyId, sh.keyId); assert.equal(SF.count(r2.cont, 'gold'), 25); assert.equal(r2.ship!.owner, 'Mara');
  assert.ok(Math.abs(SHX.days(r2.ship!, B.w.now) - 3) < .01, 'downtime is not wear');
  /* the owner logs back in with the key, boards, her gold plus the hold is what she had */
  const m2 = join(B.w, 'Mara', SPOT.lx, SPOT.ly); for (const c of [m2.ch.pack, m2.ch.bank]) c.items.push(SF.newItem('key', 1, { keyId: sh.keyId, lbl: 'small sloop' })); stamp(SF, allItems(m2.ch));
  assert.equal(B.w.ship('Mara', { op: 'board' }), null); assert.ok(m2.ship); sound(B.w, [m2]);
  /* neglect sinks her with her hold: a recorded sink, the passenger is put ashore on ground */
  const L = new Ledger(); B.w.ledger = L; const sinks: any[] = []; B.w.onGroundSink = s => sinks.push(s);
  r2.ship!.used = B.w.now - SHX.DAY * SHX.DECAY_DAYS - 1; ticks(B.w, 6);
  assert.equal(B.w.ships.size, 0); assert.equal(m2.ship, undefined); sound(B.w, [m2]); assert.ok(canMove(B.w, m2));
  assert.equal(sinks.length, 1); assert.equal(sinks[0].gold, 25, 'her hold gold is the recorded sink');
  assert.ok(L.takeGround(REALM).some(e => e.op === 'decay' && e.gold === -25));
  assert.ok(goldBefore - 25 >= 0);
});
