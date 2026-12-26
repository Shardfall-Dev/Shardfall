/* QA III travel matrix (issue #506, QA-028 and campaign 3). Every way across the world online, each against the conditions that can
   refuse or bend it: rooted, overweight, ghost, standard bearer, mounted, pets following, crowded destination, another's house,
   dungeon boundary, disconnect and reconnect. The table (TRAVEL_MATRIX=1 prints it) is the evidence; the asserts pin the rules the
   offline game and the design set (src/magic.js travelCheck, docs/design/BANNER_WAR.md §7.2, docs/design/HOUSING.md travel).
   Transports: Blink Step, Rune Recall, Rune Gate (cast and step), ferry/boat (voyage at), public moongate (voyage to), player ship
   (board), riding a horse, stairs (walked) and the stuck journey (help.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import BN = require('../../../shared/banner');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { sailTo } from '../../../server/src/world/voyages';
import { inPocket } from '../../../server/src/world/travel';
import { stuckRefusal } from '../../../server/src/world/help';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const MG = SF.MAGERY; const V = RES.voyages!;
const REALM = 'realm';
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.22', 'magery.32', 'magery.45', 'magery.52'];
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
function person() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  ch.skills.magery.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook'); ch.pack.items.push(SF.newItem('spellbook', 1, { spells: BOOK }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  ch.pack.items.push(SF.newItem('rune', 1), SF.newItem('rune', 1)); return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm(REALM, false); w.placeKeepers(REALM); return { w, out };
}
let seq = 0;
function join(w: World, name: string, x: number, y: number, pets?: unknown[]) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name + (++seq), realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay', ...(pets ? { pets } : {}) } as any).actor;
  a.s.x = x; a.s.y = y; (w as any).place(a); a.viewing = true; return a;
}
const horse = (i: number, rd?: 1) => ({ id: 'mon:horse:7' + i, type: 'horse', hp: 30, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, ...(rd ? { rd } : {}) });
function spot(from = { x: 920, y: 820 }) { for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) { let ok = true; for (let k = 0; k < 16 && ok; k++) { const t = k / 16 * 6.283; for (const d of [1, 2, 3, 6]) ok = ok && stand(x + Math.cos(t) * d, y + Math.sin(t) * d); } if (ok && stand(x + 60, y)) return { x, y }; } throw new Error('no spot'); }
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const runes = (a: Actor) => a.ch.pack.items.filter((it: any) => it.id === 'rune');
const markAt = (a: Actor, x: number, y: number) => { runes(a)[0].mark = { x, y, name: 'Far' }; return runes(a)[0].sid as string; };
const where = (a: Actor) => [a.s.x, a.s.y];
const root = (w: World, a: Actor) => { a.rootUntil = w.now + 20; };
const heavy = (a: Actor) => { a.ch.pack.items.push(SF.newItem('ironbar', 2000)); assert.ok(SF.EQ.encumbrance(a.ch).ratio > 1); };
function bear(w: World, a: Actor) { const BB = w.bannerOf(REALM); BB.swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, 'oath', null); BB.take(BB.standard('mynoc')!, a.characterId, 'oath'); assert.equal(w.standardBound(a.characterId), true); }
const gateAtP = (w: World, p: { x: number; y: number }, q: { x: number; y: number }) => { const g = { id: 77, a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y }, until: w.now + 60, by: 0 }; (w as any).gatesOf(REALM).push(g); return g; };
type Cond = 'none' | 'rooted' | 'heavy' | 'ghost' | 'bearer' | 'mounted';
const LOG: string[] = [];
const note = (t: string, c: string, r: string) => { LOG.push(`${t.padEnd(14)} ${c.padEnd(9)} ${r}`); };
const ev = (w: World, a: Actor, c: Cond) => {
  if (c === 'rooted') root(w, a); if (c === 'heavy') heavy(a); if (c === 'ghost') { a.ghost = true; a.ctx.ghost = true; } if (c === 'bearer') bear(w, a);
  if (c === 'mounted') { a.ch.mount = 'horse'; a.ctx = MV.ctxFor(SF, a.ch); }
};
/* one traveller per transport and condition: the refusal (null: made), whether they moved, the traveller and the destination.
   o.pets: a horse following beside them; o.crowd: another character stands on the destination point first */
interface Opt { pets?: boolean; crowd?: boolean }
interface Res { r: string | null; moved: boolean; a: Actor; dest: { x: number; y: number } }
const TRAIL = { d: .8 };   // how far behind the pets are when their owner leaves
const near = (w: World, a: Actor) => { for (const c of w.livePets(a)) { c.s.x = a.s.x + TRAIL.d; c.s.y = a.s.y; (w as any).place(c); } };
const squat = (w: World, d: { x: number; y: number }) => { const o = join(w, 'Occ', d.x, d.y); return o; };
const TRANSPORTS: Record<string, (w: World, c: Cond, o?: Opt) => Res> = {
  blink(w, c, o = {}) { const p = spot(); const d = { x: p.x + 4, y: p.y }; const a = join(w, 'T', p.x, p.y, o.pets ? [horse(1)] : undefined); near(w, a); if (o.crowd) squat(w, d); ev(w, a, c); hold(w, a, 'magery.22'); const at = where(a); const r = w.cast('T', { op: 'release', x: d.x, y: d.y }); return { r, moved: a.s.x !== at[0], a, dest: d }; },
  recall(w, c, o = {}) { const p = spot(); const d = { x: p.x + 60, y: p.y }; const a = join(w, 'T', p.x, p.y, o.pets ? [horse(1)] : undefined); near(w, a); const sid = markAt(a, d.x, d.y); if (o.crowd) squat(w, d); ev(w, a, c); hold(w, a, 'magery.32'); const at = where(a); const r = w.cast('T', { op: 'release', rune: sid }); return { r, moved: a.s.x !== at[0], a, dest: d }; },
  gatecast(w, c, o = {}) { const p = spot(); const d = { x: p.x + 60, y: p.y }; const a = join(w, 'T', p.x, p.y, o.pets ? [horse(1)] : undefined); near(w, a); const sid = markAt(a, d.x, d.y); if (o.crowd) squat(w, d); ev(w, a, c); hold(w, a, 'magery.52'); const r = w.cast('T', { op: 'release', rune: sid }); return { r, moved: (w as any).gatesOf(REALM).length > 0, a, dest: d }; },
  gatestep(w, c, o = {}) { const p = spot(); const d = { x: p.x + 60, y: p.y }; const a = join(w, 'T', p.x, p.y, o.pets ? [horse(1)] : undefined); near(w, a); gateAtP(w, p, d); if (o.crowd) squat(w, d); ev(w, a, c); const at = where(a); const r = w.gate('T', 77); return { r, moved: a.s.x !== at[0], a, dest: d }; },
  moongate(w, c, o = {}) { const g = V.gates.find(x => x.id === 'abeerdoom')!, f = V.gates.find(x => x.id === 'moonglen')!; const d = { x: f.land[0], y: f.land[1] }; const a = join(w, 'T', g.land[0], g.land[1], o.pets ? [horse(1)] : undefined); near(w, a); if (o.crowd) squat(w, d); ev(w, a, c); const at = where(a); const r = w.voyage('T', { to: 'moonglen' }); return { r, moved: a.s.x !== at[0], a, dest: d }; },
  ferry(w, c, o = {}) { const cap = [...w.keepers.values()].find(k => k.post.kind === 'boat' && k.post.route === 'ferry')!; const rt = V.routes.find(r => r.id === 'ferry')!, to = sailTo(rt, cap.s.x, cap.s.y), d = { x: to.x, y: to.y }; const p = COL.nearestStand(T.world, cap.s.x, cap.s.y + 1.2, 6)!; const a = join(w, 'T', p.x, p.y, o.pets ? [horse(1)] : undefined); near(w, a); if (o.crowd) squat(w, d); ev(w, a, c); const at = where(a); const r = w.voyage('T', { at: cap.nid }); return { r, moved: a.s.x !== at[0], a, dest: d }; },
};
const CONDS: Cond[] = ['none', 'rooted', 'heavy', 'ghost', 'bearer', 'mounted'];
const refused = (r: string | null) => r !== null;

test('matrix: every transport against rooted, overweight, ghost, standard bearer and mounted travellers', () => {
  const exp: Record<string, Partial<Record<Cond, boolean>>> = {   // true: the journey is made
    blink: { none: true, rooted: false, heavy: true, ghost: false, bearer: false, mounted: true },
    recall: { none: true, rooted: false, heavy: false, ghost: false, bearer: false, mounted: true },
    gatecast: { none: true, rooted: false, heavy: false, ghost: false, bearer: false, mounted: true },
    gatestep: { none: true, rooted: false, heavy: false, ghost: false, bearer: false, mounted: true },
    moongate: { none: true, rooted: false, heavy: false, ghost: false, bearer: false, mounted: true },
    ferry: { none: true, rooted: false, heavy: false, ghost: false, bearer: false, mounted: true },
  };
  const bad: string[] = [];
  for (const [t, fn] of Object.entries(TRANSPORTS)) for (const c of CONDS) {
    const { w } = world(); const { r, moved } = fn(w, c); note(t, c, moved ? 'travels' : 'stays: ' + r);
    if (t === 'blink' && c === 'rooted') continue;   // QA-021..023 (worker C) owns whether Blink Step escapes a root: observed here, not pinned
    if (moved !== exp[t][c]) bad.push(`${t} × ${c}: ${moved ? 'travels' : 'stays: ' + r}`);
  }
  assert.deepEqual(bad, []);
});




import SHX = require('../../../shared/ships');
import { SHIPWRIGHT, seaOf } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';
import { gateAt } from '../../../server/src/world/voyages';
const SPOT = (() => {
  const SEA = seaOf(T.world, RES.pockets as any); const st = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!st(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, st, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy }; } }
  throw new Error('no shore');
})();
function shipWorld() { const { w, out } = world(); const o = join(w, 'Own', SPOT.lx, SPOT.ly); const deed = SF.newItem('shipdeed_sloop', 1); o.ch.pack.items.push(deed); stamp(SF, allItems(o.ch));
  assert.equal(w.shipValue('Own', { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null); const r = [...w.ships.values()][0]; return { w, out, r, o }; }




import H = require('../../../shared/housing');
import { loadHousingMask, MemoryHouseStore } from '../../../server/src/world/housing';
const MASK = loadHousingMask(ROOT, T.hash);
function cottageSpot() {
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11) {
    if (!H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const st = { x: x + 2.5, y: y + 6 + 3.5 }; if (COL.canStand(T.world, st.x, st.y)) return { x, y, st };
  } throw new Error('no open land');
}
function houseWorld() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm(REALM, false); w.attachHousing(MASK, new MemoryHouseStore());
  const s = cottageSpot(); const own = join(w, 'Lord', s.st.x, s.st.y); w.setHouseAway('Lord', 0); const pop = (w as any).populations.get(REALM); if (pop) for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 14) pop.banish(c);
  const deed = SF.newItem('deed_cottage_timber', 1, null); deed.sid = crypto.randomUUID(); own.ch.pack.items.push(deed); own.ch.pack.ver++; own.peaceAt = w.now - 20;
  assert.equal(w.house('Lord', { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null); w.housesWritten(w.houseWrites('Lord'));
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!, q = H.outside(door); const inx = s.x + 2.5, iny = s.y + 3;
  return { w, out, s, own, q, inx, iny };
}

const dist = (p: { s: { x: number; y: number } }, q: { s: { x: number; y: number } }) => Math.hypot(p.s.x - q.s.x, p.s.y - q.s.y);

/* QA-028b (found by this matrix): a pet more than ACTIVE_RADIUS (56 tiles) from every character is not simulated, so the "catches up at
   once" of pets.ts follow.catchUp never ran for the long journeys: after a moongate, a ferry, a long Recall or a Gate the horse stayed
   where it was, dormant, until the owner logged out and in. As offline (src/magic.js moveWithFollowers) a follower comes with its owner. */
test('followers: a pet beside its owner arrives beside them at once, whatever the distance (Recall, Gate, ferry, moongate)', () => {
  for (const t of ['recall', 'gatestep', 'moongate', 'ferry']) {
    const { w } = world(); const x = TRANSPORTS[t](w, 'none', { pets: true }); assert.equal(x.r, null, t); assert.ok(x.moved, t);
    const [pet] = w.livePets(x.a); assert.ok(pet, t + ': the pet is still in the world');
    assert.ok(dist(pet, x.a) <= 3.5, `${t}: the pet stands ${dist(pet, x.a).toFixed(1)} m from its owner right after the journey`);
    assert.ok(COL.canStand(T.world, pet.s.x, pet.s.y), t + ': on ground');
    for (let i = 0; i < 40; i++) w.step(); assert.ok(dist(w.livePets(x.a)[0], x.a) <= 3.5, t + ': and stays with them');
  }
  { /* a pet told to stay stays, even within reach */
    const { w } = world(); const p = spot(); const a = join(w, 'T', p.x, p.y, [horse(1), { ...horse(2), order: 'stay' }]); const [h1, h2] = w.livePets(a);
    h1.s.x = a.s.x + .8; h1.s.y = a.s.y; h2.s.x = a.s.x + 1.5; h2.s.y = a.s.y; (w as any).place(h1); (w as any).place(h2);
    const sid = markAt(a, p.x + 300, p.y); hold(w, a, 'magery.32'); assert.equal(w.cast('T', { op: 'release', rune: sid }), null);
    assert.ok(dist(h1, a) <= 3.5, 'the follower came'); assert.ok(dist(h2, a) > 100, 'the one told to stay stayed');
  }
});
test('followers: pets that follow or guard come down a dungeon stair and back up with their owner, trailing ones too; stay and stop wait outside', () => {
  const stair = (T.world as any).stairs.find((st: any) => !st[4] && inPocket(RES.pockets, Math.floor(st[2]), Math.floor(st[3])) && !inPocket(RES.pockets, st[0], st[1])); assert.ok(stair, 'a way into a dungeon');
  const house = (T.world as any).stairs.find((st: any) => st[4]); assert.ok(house, 'a house stair');
  for (const st of [stair, house]) {
    const { w } = world(); (w as any).populations.get(REALM).clear(); const at = COL.nearestStand(T.world, st[0] + .5, st[1] + .5, 12)!;
    const a = join(w, 'T', at.x, at.y, [horse(1), { ...horse(2), order: 'guard' }, { ...horse(3), order: 'stay' }, { ...horse(4), order: 'halt' }, horse(5)]); const [h1, h2, h3, h4, h5] = w.livePets(a);
    for (const [c, dx] of [[h1, 1], [h2, 2], [h3, 1.5], [h4, 2.5], [h5, 10]] as [any, number][]) { c.s.x = st[0] + .5 + dx; c.s.y = st[1] + .5; (w as any).place(c); }
    const left = [h3, h4].map(c => [c.s.x, c.s.y]);
    a.s.x = st[0] + .5; a.s.y = st[1] + .5; (w as any).place(a); w.step(); assert.ok(Math.hypot(a.s.x - st[2], a.s.y - st[3]) < 1, 'took the stair');
    for (const c of [h1, h2, h5]) { assert.ok(dist(c, a) <= 3.6, `beside the owner at once (${dist(c, a).toFixed(1)} m)`); assert.ok(COL.canStand(T.world, c.s.x, c.s.y), 'on ground'); }
    [h3, h4].forEach((c, i) => assert.deepEqual([c.s.x, c.s.y], left[i], 'told to stay or stop: it waits outside'));
    for (let i = 0; i < 40; i++) w.step(); assert.ok(dist(h1, a) <= 3.5, 'and stays with them');
    const back = (T.world as any).stairs.find((q: any) => Math.hypot(q[0] + .5 - a.s.x, q[1] + .5 - a.s.y) < 6 && Math.hypot(q[2] - st[0], q[3] - st[1]) < 6); if (!back) { assert.ok(st[4], 'a dungeon stair leads back'); continue; }
    a.s.x = back[0] + .5; a.s.y = back[1] + .5; (w as any).place(a); w.step(); assert.ok(Math.hypot(a.s.x - back[2], a.s.y - back[3]) < 1, 'back out');
    for (const c of [h1, h2, h5]) assert.ok(dist(c, a) <= 3.6, 'they come back out too');
  }
});
test('followers: pets trailing 15 m behind (a rider outruns them) come along too; one left far behind comes within a second, not to a ghost, never one told to stay', () => {
  for (const t of ['recall', 'gatestep', 'moongate', 'ferry']) {
    const { w } = world(); const near0 = TRAIL.d; TRAIL.d = 15; try { const x = TRANSPORTS[t](w, 'mounted', { pets: true }); assert.equal(x.r, null, t); assert.ok(x.moved, t);
      const [pet] = w.livePets(x.a); assert.ok(dist(pet, x.a) <= 3.6, `${t}: trailing 15 m behind it still came (${dist(pet, x.a).toFixed(1)} m)`); } finally { TRAIL.d = near0; }
  }
  const { w } = world(); const p = spot(); const a = join(w, 'T', p.x, p.y, [horse(1), { ...horse(2), order: 'stay' }]); const [h1, h2] = w.livePets(a);
  for (const c of [h1, h2]) { c.s.x = p.x + 60; c.s.y = p.y; (w as any).place(c); } const f = spot({ x: p.x + 400, y: p.y }); a.s.x = f.x; a.s.y = f.y; (w as any).place(a);
  a.ghost = true; for (let i = 0; i < 45; i++) w.step(); assert.ok(dist(h1, a) > 100, 'it does not come to a ghost');
  a.ghost = false; for (let i = 0; i < 25; i++) w.step(); assert.ok(dist(h1, a) <= 3.6, `the follower is beside its owner again (${dist(h1, a).toFixed(1)} m)`); assert.ok(dist(h2, a) > 100, 'the one told to stay stays');
});
test('followers: Blink Step leaves a pet to walk after its owner (9 m is inside the catch-up range)', () => {
  const { w } = world(); const x = TRANSPORTS.blink(w, 'none', { pets: true }); assert.ok(x.moved); const pet = w.livePets(x.a)[0]; for (let i = 0; i < 60; i++) w.step(); assert.ok(dist(pet, x.a) <= 2.5, 'beside again');
});

/* crowded destinations (QA-028, offline parity): a Blink point must be free; a rune's mark, a boat's or a moongate's landing is the exact
   point as offline (moveWithFollowers(dest)); a Rune Gate lands beside the far mouth on the first free ring point, and the mouth itself only
   when all 40 are taken. Characters do not block each other, so a stack is the worst case and nobody is trapped by it. */
test('crowded destinations: Blink refuses a taken point; Recall, ferry and moongate land on the exact point; a Gate lands beside the mouth', () => {
  for (const [t, expectStack] of [['blink', false], ['recall', true], ['moongate', true], ['ferry', true], ['gatestep', false]] as [string, boolean][]) {
    const { w } = world(); const x = TRANSPORTS[t](w, 'none', { crowd: true }); const o = w.actors.get('Occ')!;
    if (t === 'blink') { assert.match(x.r!, /open, legal ground/); assert.equal(x.moved, false); continue; }
    assert.equal(x.r, null, t); assert.ok(x.moved, t); const d = dist(x.a, o);
    if (expectStack) assert.ok(d < .01, `${t}: lands on the exact point, ${d.toFixed(2)} m from the one standing there`); else assert.ok(d >= .55, `${t}: lands beside the occupied mouth, ${d.toFixed(2)} m`);
  }
});
test('QA-028: a Gate with every ring point taken lands on the mouth itself (offline landingSpot does the same); the traveller is not refused or lost', () => {
  const { w } = world(); const p = spot(), far = { x: p.x + 60, y: p.y }; const a = join(w, 'T', p.x, p.y); gateAtP(w, p, far);
  let n = 0; for (const r of [.7, 1, 1.4, 1.8, 2.2]) for (const [dx, dy] of [[1, 1], [1, 0], [0, 1], [1, -1], [-1, 1], [0, -1], [-1, 0], [-1, -1]]) { const k = r / Math.hypot(dx, dy); join(w, 'F' + n++, far.x + dx * k, far.y + dy * k); }
  assert.equal(w.gate('T', 77), null); assert.deepEqual(where(a), [far.x, far.y], 'on the far mouth');
  const crowd = [...w.actors.values()].filter(o => o !== a && o.characterId.startsWith('F')); assert.ok(crowd.every(o => dist(o, a) > .5), 'the mouth itself was free');
});

/* private housing: the travel spells and the gate never end inside another's house (docs/design/HOUSING.md); its owner may */
test('private housing: Recall, Rune Gate (cast and step) never end inside another\'s house; the owner may', () => {
  const E = houseWorld(); const { w } = E; const x = join(w, 'Wiz', E.q.x + 2, E.q.y + 1);
  const sid = markAt(x, E.inx, E.iny);
  hold(w, x, 'magery.32'); assert.match(w.cast('Wiz', { op: 'release', rune: sid })!, /someone else's house/);
  hold(w, x, 'magery.52'); assert.match(w.cast('Wiz', { op: 'release', rune: sid })!, /someone else's house/);
  (w as any).gatesOf(REALM).push({ id: 91, a: { x: x.s.x, y: x.s.y }, b: { x: E.inx, y: E.iny }, until: w.now + 60, by: 0 }); assert.match(w.gate('Wiz', 91)!, /someone else's house/);
  const o = E.own; o.s.x = E.q.x; o.s.y = E.q.y + .4; (w as any).place(o); const s2 = markAt(o, E.inx, E.iny); hold(w, o, 'magery.32'); assert.equal(w.cast('Lord', { op: 'release', rune: s2 }), null); assert.ok(Math.abs(o.s.x - E.inx) < .01);
});

/* dungeon boundaries */
test('dungeon boundaries: no mark inside a level; Recall and a Gate cast from inside lead out; a pet comes out with its owner', () => {
  const { w } = world(); const Lv = RES.pockets.find(q => q[3] === 'hd1')!; const ins = COL.nearestStand(T.world, Lv[0] + 45, Lv[1] + 45, 40)!; const p = spot();
  assert.ok(inPocket(RES.pockets, Math.floor(ins.x), Math.floor(ins.y)));
  const a = join(w, 'T', ins.x, ins.y, [horse(1)]); near(w, a); hold(w, a, 'magery.45'); assert.match(w.cast('T', { op: 'release', rune: runes(a)[0].sid, name: 'x' })!, /will not hold a mark/);
  const sid = markAt(a, p.x, p.y); hold(w, a, 'magery.32'); assert.equal(w.cast('T', { op: 'release', rune: sid }), null);
  assert.ok(!inPocket(RES.pockets, Math.floor(a.s.x), Math.floor(a.s.y)), 'out'); assert.ok(dist(w.livePets(a)[0], a) <= 3.5, 'the horse came out too');
  const b = join(w, 'U', ins.x, ins.y); const sid2 = markAt(b, p.x, p.y); hold(w, b, 'magery.52'); assert.equal(w.cast('U', { op: 'release', rune: sid2 }), null, 'the gate opens: leaving a level by Gate is allowed, as offline');
});
test('UNRESOLVED (issue #506 QA-028 policy): Mark Rune works on an upper storey (STOREY_SEA is not a dungeon pocket), offline and online alike', () => {
  const { w } = world(); let up: { x: number; y: number } | null = null;
  for (let y = 14; y < 120 && !up; y += 2) for (let x = 2100; x < 2600 && !up; x += 2) if (COL.canStand(T.world, x + .5, y + .5) && !COL.stairAt(T.world, x + .5, y + .5)) up = { x: x + .5, y: y + .5 };
  const a = join(w, 'T', up!.x, up!.y); hold(w, a, 'magery.45'); assert.equal(w.cast('T', { op: 'release', rune: runes(a)[0].sid, name: 'Up' }), null, 'marked upstairs: a Recall then skips the stairs (a question for the owner, not changed here)');
});

/* ships, beasts, stairs and the stuck journey against the same conditions */
test('ship boarding and riding against rooted, overweight, ghost, bearer and mounted', () => {
  const ship: Record<Cond, string | null> = { none: null, rooted: 'You cannot move.', heavy: null, ghost: null, bearer: BN.LINES.carryOnly, mounted: SF.SK.RIDE_LINES.board };
  for (const c of CONDS) { const { w, r } = shipWorld(); const a = join(w, 'T', SPOT.lx, SPOT.ly); ev(w, a, c); w.ship('Own', { op: 'board', nid: r.nid }); assert.equal(w.ship('T', { op: 'board', nid: r.nid }), ship[c], 'board × ' + c); assert.equal(a.ship === r.nid, ship[c] === null, 'board × ' + c + ' state'); }
  const ride: Record<Cond, string | null> = { none: null, rooted: null, heavy: null, ghost: 'You cannot do that now.', bearer: BN.LINES.carryOnly, mounted: SF.SK.rideRefusal({ mounted: true }) };
  for (const c of CONDS) { const { w } = world(); const p = spot(); const a = join(w, 'T', p.x, p.y, [horse(1)]); near(w, a); if (c === 'mounted') { const [h] = w.livePets(a); assert.equal(w.pet('T', { op: 'ride', nid: h.nid }), null); assert.equal(w.pet('T', { op: 'ride', nid: h.nid }), ride[c], 'ride × mounted (already in the saddle)'); continue; } ev(w, a, c); const [h] = w.livePets(a); assert.equal(w.pet('T', { op: 'ride', nid: h.nid }), ride[c], 'ride × ' + c); }
});
test('stairs and the walk: a rooted character does not move; the stuck journey is refused to the rooted, the heavy and a bearer, and takes a character off a deck', () => {
  { const { w } = world(); const p = spot(); const a = join(w, 'T', p.x, p.y); root(w, a); const at = where(a); w.input('T', [{ s: 1, dx: 1, dy: 0, sp: 0 } as any]); for (let i = 0; i < 20; i++) w.step(); assert.deepEqual(where(a), at); }
  const base = { inWorld: true, ghost: false, criminal: false, sinceCombatS: 1e9, rooted: false };
  const { w, r } = shipWorld(); const a = join(w, 'T', SPOT.lx, SPOT.ly); w.ship('Own', { op: 'board', nid: r.nid }); assert.equal(w.ship('T', { op: 'board', nid: r.nid }), null);
  const hs = () => ({ ...base, ...w.helpState('T')! });
  assert.equal(stuckRefusal(hs() as any, null, Date.now()), null, 'a deck is no reason to refuse help');
  root(w, a); assert.match(stuckRefusal(hs() as any, null, Date.now())!, /cannot move/); a.rootUntil = 0;
  heavy(a); assert.match(stuckRefusal(hs() as any, null, Date.now())!, /too much/);
  a.ghost = true; assert.match(stuckRefusal(hs() as any, null, Date.now())!, /ghost/i); a.ghost = false;
  assert.equal(w.helpMove('T', SPOT.lx + 30, SPOT.ly), true); w.step(); assert.equal(a.ship, undefined, 'no longer aboard once the journey set them ashore');
});

/* disconnect and reconnect */
test('disconnect and reconnect: a journey is saved at once; the pets come back beside their owner; an open Gate is not kept', () => {
  const { w } = world(); const x = TRANSPORTS.moongate(w, 'none', { pets: true }); assert.ok(x.moved && x.a.dirty, 'the new place is marked for saving');
  const pos = where(x.a), rows = w.savedPets(x.a)!; assert.equal(rows.length, 1);
  const p = spot(); const q = join(w, 'G', p.x, p.y); gateAtP(w, p, { x: p.x + 60, y: p.y }); assert.equal((w as any).gatesOf(REALM).length, 1); void q;
  w.remove('T'); assert.equal(w.livePets(x.a).length, 0, 'its pets left with it');
  const back = join(w, 'T', pos[0], pos[1], rows); assert.deepEqual(where(back), pos); const pet = w.livePets(back)[0]; assert.ok(pet && dist(pet, back) <= 3.5, 'the horse is beside it again');
  assert.equal(w.gate('T', 77), 'The gate is no longer there.', 'away from the mouth');
});

test('the matrix table (TRAVEL_MATRIX=1 prints it)', () => { if (process.env.TRAVEL_MATRIX) console.log(LOG.join('\n')); });
