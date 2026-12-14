/* QA-020 (issue #506): a town standard is carried on foot (docs/design/BANNER_WAR.md §7.2: the carrier cannot recall, gate, blink,
   use a rune, ride a ship or a beast). Every way across the world online is checked with a bearer, each beside a control traveller who
   is not one: someone else's Rune Gate mouth, the public moongates, ferries and boats (World.voyage, the wire's `voyage`), boarding a
   player ship (`ship { op: 'board' }`), riding a horse (`pet { op: 'ride' }`); and a standard is never taken up from a saddle or a deck
   (`banner { op: 'take' }`, `thief { op: 'steal', standard }`). Stairs stay open: they are walked. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import SHX = require('../../../shared/ships');
import BN = require('../../../shared/banner');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { gateAt, sailTo } from '../../../server/src/world/voyages';
import { SHIPWRIGHT, seaOf } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const V = RES.voyages!;
const REALM = 'realm';
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  w.setSink(() => {}); w.openRealm(REALM, false); return w;
}
function join(w: World, name: string, x: number, y: number, pets?: unknown[]) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', ...(pets ? { pets } : {}) } as any).actor;
  a.s.x = x; a.s.y = y; (w as any).place(a); a.viewing = true; return a;
}
/* sworn to the Crown's Oath and bearing Mynoc's standard, as a steal or a pick-up leaves them */
function bear(w: World, a: Actor) {
  const BB = w.bannerOf(REALM); BB.swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, 'oath', null);
  BB.take(BB.standard('mynoc')!, a.characterId, 'oath'); assert.equal(w.standardBound(a.characterId), true); return BB;
}
function spot() { for (let y = 820; y < 1400; y += 7) for (let x = 920; x < 2400; x += 9) if (stand(x, y) && stand(x + 40, y)) return { x, y }; throw new Error('no spot'); }
const where = (a: Actor) => [a.s.x, a.s.y];
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
const horse = (i: number, rd?: 1) => ({ id: 'mon:horse:7' + i, type: 'horse', hp: 30, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, ...(rd ? { rd } : {}) });

test('QA-020 someone else\'s Rune Gate: the bearer stays, a traveller beside them steps through', () => {
  const w = world(); const p = spot(), q = { x: p.x + 40, y: p.y };
  (w as any).gatesOf(REALM).push({ id: 1, a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, until: w.now + 60, by: 0 });
  const k = join(w, 'Kay', p.x, p.y), c = join(w, 'Cal', p.x, p.y); bear(w, k);
  const at = where(k); assert.equal(w.gate('Kay', 1), BN.LINES.carryOnly); assert.deepEqual(where(k), at, 'still at the near mouth');
  assert.equal(w.gate('Cal', 1), null); assert.ok(Math.hypot(c.s.x - q.x, c.s.y - q.y) < 3, 'the control traveller crossed');
});

test('QA-020 the public moongates: the bearer stays, a traveller beside them steps out at the far gate', () => {
  const w = world(); const from = V.gates.find(g => g.id === 'abeerdoom')!;
  const k = join(w, 'Kay', from.land[0], from.land[1]), c = join(w, 'Cal', from.land[0], from.land[1]); assert.equal(gateAt(V.gates, k.s.x, k.s.y), from); bear(w, k);
  const at = where(k); assert.equal(w.voyage('Kay', { to: 'moonglen' }), BN.LINES.carryOnly); assert.deepEqual(where(k), at);
  assert.equal(w.voyage('Cal', { to: 'moonglen' }), null); assert.notDeepEqual(where(c), at);
});

test('QA-020 ferries and boats: no captain carries a standard (every route)', () => {
  const w = world(); let n = 0;
  for (const rt of V.routes) {
    const cap = [...w.keepers.values()].find(k => k.post.kind === 'boat' && k.post.route === rt.id)!; assert.ok(cap, 'a captain sails ' + rt.id);
    const p = COL.nearestStand(T.world, cap.s.x, cap.s.y + 1.2, 6)!; assert.ok(p);
    const k = join(w, 'Kay' + n, p.x, p.y), c = join(w, 'Cal' + n, p.x, p.y); n++; bear(w, k);
    const at = where(k); assert.equal(w.voyage(k.characterId, { at: cap.nid }), BN.LINES.carryOnly, rt.id); assert.deepEqual(where(k), at, rt.id);
    const to = sailTo(rt, cap.s.x, cap.s.y); assert.equal(w.voyage(c.characterId, { at: cap.nid }), null, rt.id); assert.deepEqual(where(c), [to.x, to.y], rt.id);
    w.remove(k.characterId); w.remove(c.characterId);   // leaving gives the standard back for the next route
  }
});

/* a shore spot near the shipwright with a sloop's place on the water beside it (as tests/server/unit/ships.test.ts) */
const SPOT = (() => {
  const SEA = seaOf(T.world, RES.pockets as any);
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy }; } }
  throw new Error('no shore');
})();

test('QA-020 a player ship: the bearer cannot board (an open plank), a traveller beside them can; a standard is not taken up on deck', () => {
  const w = world(); const o = join(w, 'Own', SPOT.lx, SPOT.ly);
  const deed = Object.assign(SF.newItem('shipdeed_sloop', 1)); o.ch.pack.items.push(deed); stamp(SF, allItems(o.ch));
  assert.equal(w.shipValue('Own', { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null); const r = [...w.ships.values()][0];
  assert.equal(w.ship('Own', { op: 'board', nid: r.nid }), null, 'the owner opens a plank and boards');
  const k = join(w, 'Kay', SPOT.lx, SPOT.ly), c = join(w, 'Cal', SPOT.lx, SPOT.ly); const BB = bear(w, k);
  assert.equal(w.ship('Kay', { op: 'board', nid: r.nid }), BN.LINES.carryOnly); assert.equal(k.ship, undefined, 'still ashore');
  assert.equal(w.ship('Cal', { op: 'board', nid: r.nid }), null); assert.equal(c.ship, r.nid);
  // aboard, the control traveller swears and finds a standard on the deck beside them: it is not taken up there
  BB.swear({ id: 'Cal', acc: 'acc-Cal', name: 'Cal' }, 'oath', null); BB.pedestals = [{ town: 'vespar', x: c.s.x, y: c.s.y, sect: c.s.sect ?? 0 }];
  skip(w, 2); assert.equal(w.banner('Cal', { op: 'take', town: 'vespar' } as any), BN.LINES.footAboard); assert.equal(BB.carried('Cal'), null);
  c.ch.skills.stealing = Object.assign({}, c.ch.skills.stealing || {}, { v: 1000 }); (w as any).thiefCds.delete('Cal');
  assert.equal(w.thief('Cal', { op: 'steal', standard: 'vespar' } as any), BN.LINES.footAboard);
});

test('QA-020 a beast: the bearer cannot mount; a rider cannot take up or steal a standard; on foot they can', () => {
  const w = world(); const p = spot();
  const k = join(w, 'Kay', p.x, p.y, [horse(1)]); bear(w, k);
  const [h] = w.livePets(k); h.s.x = k.s.x + .8; h.s.y = k.s.y;
  assert.equal(w.pet('Kay', { op: 'ride', nid: h.nid }), BN.LINES.carryOnly); assert.equal(k.ch.mount, undefined, 'still on foot');
  const BB = w.bannerOf(REALM); const r = join(w, 'Rid', p.x, p.y, [horse(2, 1)]); assert.equal(r.ch.mount, 'horse', 'in the saddle');
  BB.swear({ id: 'Rid', acc: 'acc-Rid', name: 'Rid' }, 'oath', null); BB.pedestals = [{ town: 'vespar', x: r.s.x, y: r.s.y, sect: 0 }];
  skip(w, 2); assert.equal(w.banner('Rid', { op: 'take', town: 'vespar' } as any), BN.LINES.footMounted);
  r.ch.skills.stealing = Object.assign({}, r.ch.skills.stealing || {}, { v: 1000 }); (w as any).thiefCds.delete('Rid');
  assert.equal(w.thief('Rid', { op: 'steal', standard: 'vespar' } as any), BN.LINES.footMounted); assert.equal(BB.carried('Rid'), null);
  // a steal begun on foot that mounts during the wind-up slips
  assert.equal(w.pet('Rid', { op: 'dismount' }), null); (w as any).thiefCds.delete('Rid');
  assert.equal(w.thief('Rid', { op: 'steal', standard: 'vespar' } as any), null); assert.ok(r.stealing, 'the wind-up began');
  const [h2] = w.livePets(r); h2.s.x = r.s.x + .8; h2.s.y = r.s.y; assert.equal(w.pet('Rid', { op: 'ride', nid: h2.nid }), null);
  skip(w, 3); w.step(); assert.equal(BB.carried('Rid'), null, 'no standard lands in a saddle');
});
