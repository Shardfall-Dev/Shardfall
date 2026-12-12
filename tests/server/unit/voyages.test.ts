/* UOR-1e — boats, ferries and the public moongates online (server/src/world/voyages.ts, World.voyage, docs/server/VOYAGES.md), as
   src/anniabreen.js annTalk / annTravel / annGateTo and src/abeerdoom.js abTalk do them offline: a tap on a captain or ferry crew
   carries you to the far end of their route, free; the moongate picker steps you out at the gate you choose. */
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
import { VOYAGE, VOYAGE_LINES, sailTo, gateAt } from '../../../server/src/world/voyages';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const V = RES.voyages!;
let n = 0;
function traveller() {
  const v = R.validateCreation({ name: 'Wynn', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world(res: any = RES) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: res });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.placeKeepers('realm'); return { w, out };
}
function join(w: World, name: string, x: number, y: number, ch = traveller()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; (w as any).place(a); return a;
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
function besideKeeper(w: World, name: string, who: string) {
  const k = keeper(w, who); assert.ok(k, who + ' keeps a post'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  const a = join(w, name, p.x, p.y); assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) <= ECO.reach, who + ' within reach'); return { a, k };
}
const voyaged = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'voyage').map(m => m[2]);

test('the export carries every route, its captains and the public moongates', () => {
  const caps = ECO.posts.filter(p => p.kind === 'boat');
  assert.deepEqual(V.routes.map(r => r.id).sort(), ['ferry', 'moon', 'packet', 'royal']);
  for (const r of V.routes) { assert.ok(caps.some(p => p.route === r.id), 'a captain sails ' + r.id); for (const e of [r.a, r.b]) assert.ok(COL.canStand(T.world, e.x, e.y), r.id + ' lands on ground: ' + e.n); }
  assert.equal(caps.length, 8, 'Tam, Wenna, Rhea, Hollis, Ysolde, Bram, Orla and her mate Corwin at Vespar');
  const vesp = V.routes.find(r => r.id === 'moon')!.a, royal = V.routes.find(r => r.id === 'royal')!.b;
  assert.ok(Math.hypot(royal.x - vesp.x, royal.y - vesp.y) < 8, 'the royal packet lands on Vespar\'s pier, beside the other boats');
  assert.ok(V.gates.length >= 4); for (const g of V.gates) assert.ok(COL.canStand(T.world, g.land[0], g.land[1]), 'room beside the ' + g.n + ' moongate');
  assert.ok(caps.every(p => !ECO.shops[p.role] && !ECO.trainers[p.role]), 'captains keep no shop and teach nothing');
});

test('Tam the ferryman carries you across to the mainland landing, and Wenna carries you back', () => {
  const { w, out } = world(); const { a, k } = besideKeeper(w, 'Wynn', 'Tam, ferryman');
  const rt = V.routes.find(r => r.id === 'ferry')!, to = sailTo(rt, k.s.x, k.s.y);
  assert.equal(to.n, 'the mainland landing');
  assert.equal(w.voyage('Wynn', { at: k.nid }), null);
  assert.deepEqual([a.s.x, a.s.y], [to.x, to.y]); assert.equal(a.armed, 0); assert.ok(a.changed && a.dirty, 'the position is sent and saved');
  assert.deepEqual(voyaged(out, a).pop(), { k: 'voyage', kind: 'ferry', to: 'the mainland landing', msg: 'The ferry carries you across to the mainland landing.' });
  const wenna = keeper(w, 'Wenna, ferrywoman'); assert.ok(Math.hypot(wenna.s.x - a.s.x, wenna.s.y - a.s.y) <= ECO.reach, 'Wenna waits at the landing');
  assert.equal(w.voyage('Wynn', { at: wenna.nid }), null); assert.equal(voyaged(out, a).pop().to, 'Brackenwold');
  assert.equal(w.stats.voyages, 2);
});

test('the boats to Moonglen and the Quay, and the royal packet', () => {
  for (const [who, dest] of [['Captain Rhea, Moonglen boat', 'Moonglen'], ['Captain Hollis, Vespar boat', 'Vespar'], ['Captain Ysolde, Quay packet', 'Saltmarsh Quay'], ['Captain Bram, Vespar packet', 'Vespar'], ['Captain Orla Wavecrest, royal packet', 'Vespar'], ['Mate Corwin Tidewell, royal packet', 'the Royal Docks']]) {
    const { w, out } = world(); const { a, k } = besideKeeper(w, 'Wynn', who);
    assert.equal(w.voyage('Wynn', { at: k.nid }), null, who);
    const ev = voyaged(out, a).pop(); assert.equal(ev.kind, 'boat'); assert.equal(ev.to, dest, who); assert.equal(ev.msg, 'You sail to ' + dest + '.');
    assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) > 20, who + ' carried you away');
  }
});

test('a voyage is refused out of reach, to a ghost, in a fight, overloaded, rooted, and at a keeper who is no captain', () => {
  const { w } = world(); const { a, k } = besideKeeper(w, 'Wynn', 'Captain Rhea, Moonglen boat'); const x0 = a.s.x, y0 = a.s.y;
  const stays = (why: string | null, want: string | RegExp) => { assert.ok(why && (typeof want === 'string' ? why === want : want.test(why)), String(why)); assert.deepEqual([a.s.x, a.s.y], [x0, y0]); };
  a.ghost = true; stays(w.voyage('Wynn', { at: k.nid }), VOYAGE_LINES.dead); a.ghost = false;
  a.lastCombat = w.now - 1; stays(w.voyage('Wynn', { at: k.nid }), VOYAGE_LINES.fight); a.lastCombat = w.now - VOYAGE.IN_COMBAT - .1;
  a.rootUntil = w.now + 5; stays(w.voyage('Wynn', { at: k.nid }), 'You are rooted in place.'); a.rootUntil = 0;
  a.ch.pack.items.push(SF.newItem('ore', 600)); assert.ok(SF.EQ.encumbrance(a.ch).ratio > 1, 'overloaded');
  stays(w.voyage('Wynn', { at: k.nid }), 'You are carrying too much to travel.'); a.ch.pack.items.pop();
  const shop = [...w.keepers.values()].find(q => q.realmId === 'realm' && q.post.kind === 'shop')!;
  stays(w.voyage('Wynn', { at: shop.nid }), 'There is no captain there.');
  stays(w.voyage('Wynn', { at: 999999 }), 'There is no captain there.');
  a.s.x = k.s.x + 8; a.s.y = k.s.y; assert.match(w.voyage('Wynn', { at: k.nid })!, /^Walk up to Captain Rhea/); a.s.x = x0; a.s.y = y0;
  assert.equal(w.counter('Wynn', { op: 'open', at: k.nid }), 'Speak to the captain to sail.', 'a captain keeps no counter');
  assert.equal(w.voyage('Wynn', { at: k.nid }), null, 'and then it sails');
});

test('the public moongates: step out at the gate you choose, beside it', () => {
  const { w, out } = world(); const from = V.gates.find(g => g.id === 'abeerdoom')!, to = V.gates.find(g => g.id === 'moonglen')!;
  const a = join(w, 'Wynn', from.land[0], from.land[1]); assert.equal(gateAt(V.gates, a.s.x, a.s.y), from);
  assert.equal(w.voyage('Wynn', { to: 'abeerdoom' }), VOYAGE_LINES.same);
  assert.equal(w.voyage('Wynn', { to: 'nowhere' }), VOYAGE_LINES.unknownGate);
  a.lastCombat = w.now; a.ghost = true; assert.equal(w.voyage('Wynn', { to: 'moonglen' }), 'Ghosts cannot travel this way.'); a.ghost = false;
  assert.equal(w.voyage('Wynn', { to: 'moonglen' }), null, 'no fight check at a moongate, as offline');
  assert.deepEqual([a.s.x, a.s.y], to.land); assert.deepEqual(voyaged(out, a).pop(), { k: 'voyage', kind: 'gate', to: 'Moonglen', msg: 'You step out of the moongate at Moonglen.' });
  a.s.x = to.x + VOYAGE.GATE_REACH + 1; a.s.y = to.y; (w as any).place(a); assert.equal(w.voyage('Wynn', { to: 'cross' }), VOYAGE_LINES.noGate, 'too far from any moongate');
});

test('without the voyages export the server says so', () => {
  const { w } = world(Object.assign({}, RES, { voyages: null })); const a = join(w, 'Wynn', V.gates[0].land[0], V.gates[0].land[1]);
  assert.equal(w.voyagesOn, false); assert.match(w.voyage('Wynn', { to: V.gates[1].id })!, /not online/); assert.ok(a);
});

test('voyage messages parse', () => {
  const env = (p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'voyage', p });
  assert.equal(P.parseClient(env({ at: 12 })).ok, true);
  assert.equal(P.parseClient(env({ to: 'moonglen' })).ok, true);
  for (const bad of [{}, { at: 12, to: 'x' }, { at: -1 }, { at: 1.5 }, { to: 'Moon Glen' }, { to: 5 }, { at: 3, x: 1 }]) assert.equal(P.parseClient(env(bad)).ok, false, JSON.stringify(bad));
});
