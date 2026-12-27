/* MP-04-03, the town watch online (the PvP law, part 2; server/src/world/watch.ts, docs/design/PVP_LAW.md): guards at their posts,
   greys and reds attacked in town, "Guards!", witnesses, the jurisdictions as offline, murderers refused at shops and trainers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import LAWC = require('../../../shared/law');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { World, type Actor } from '../../../server/src/world/world';
import { inJur, townAt, type Guard } from '../../../server/src/world/watch';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0, uid = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  return { w, out };
}
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number) {
  const id = cid(), ch = person();
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
}
const guards = (w: World) => w.watches.get('realm')!.list;
const post = (town: string) => WD.posts.find(p => p[2] === town)!;
/* a standable spot d metres from (x, y), in the open (both ways in sight) */
function near(w: World, x: number, y: number, d: number) {
  const pop = w.population('realm')!;
  for (let k = 0; k < 64; k++) { const a = k / 64 * Math.PI * 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; if (COL.canStand(T.world, px, py) && pop.los(x, y, px, py)) return { x: px, y: py }; }
  throw new Error('no spot near ' + x + ',' + y);
}
const crime = (w: World, a: Actor) => w.lawOf('realm').crime(a.characterId, w.now, 'test');
const murderer = (w: World, a: Actor) => { const L = w.lawOf('realm'); for (let i = 0; i < 5; i++) L.count(a.characterId, w.now, 'k' + i + a.characterId); };
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
const lawMsgs = (out: [Actor, string, any][], a: Actor, ph: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === ph).map(m => m[2].msg);

test('the jurisdictions read as offline: Abeerdoom is its walled box without the cemetery, the other towns a circle round the centre', () => {
  assert.ok(WD.posts.length >= 20 && Object.keys(WD.jur).length >= 5);
  const ab = WD.jur.abeerdoom, [x0, y0, x1, y1] = ab.box!, g = ab.holes![0];
  assert.ok(inJur(ab, (x0 + x1) / 2, (y0 + y1) / 2));
  assert.ok(inJur(ab, x0 - 5, y0 + 50), 'six metres past the gates still counts');
  assert.equal(inJur(ab, x0 - 7, y0 + 50), false);
  assert.equal(inJur(ab, g[0] + 2.5, g[1] + 2.5), false, 'the cemetery is unguarded');
  const my = WD.jur.mynoc; assert.ok(inJur(my, my.c![0] + 59, my.c![1])); assert.equal(inJur(my, my.c![0] + 61, my.c![1]), false); assert.ok(inJur(my, my.c![0] + 61, my.c![1], 12));
  assert.equal(townAt(WD, my.c![0], my.c![1]), 'mynoc'); assert.equal(townAt(WD, 10, 10), null);
  for (const p of WD.posts) assert.ok(inJur(WD.jur[p[2]], p[0], p[1], 45), `${p[3]} stands near his own town`);   // offline some posts (Vespar's east gate) stand outside the 60 m circle: they still guard it
});

test('every post is ground a guard can stand on and step off: none inside a wall or a lamp (2026-12-27)', () => {
  for (const [x, y, town, name] of WD.posts) assert.ok(COL.canStand(T.world, x, y), `${name} of ${town} at ${x}, ${y}`);
});

test('guards stand at their posts, are announced as kind guard, and leave an innocent alone', () => {
  const { w, out } = world(), [px, py] = post('mynoc'), s = near(w, px, py, 4), a = join(w, 'Ann', s.x, s.y);
  steps(w, 40);
  assert.equal(guards(w).length, WD.posts.length);
  const enter = out.filter(m => m[0] === a && m[1] === 'actor.enter' && m[2].kind === 'guard'); assert.ok(enter.length >= 1, 'the guard is seen');
  assert.ok(enter[0][2].name && enter[0][2].town);
  for (const g of guards(w)) assert.equal(g.foe, null);
  assert.equal(a.hp, SF.maxHp(a.ch));
});

test('a criminal in town is seen by the guard, who walks up, swings his glaive and kills; the death is no murder', () => {
  const { w, out } = world(), [px, py] = post('mynoc'), s = near(w, px, py, 6), a = join(w, 'Rook', s.x, s.y);
  w.step(); crime(w, a); steps(w, 12);
  const g = guards(w).find(o => o.foe === a.characterId) as Guard; assert.ok(g, 'a guard goes for the criminal');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'guard' && m[2].t === g.nid && /halt|law|stop/i.test(m[2].say)), 'his challenge overhead');
  for (let i = 0; i < 4000 && !a.ghost; i++) { w.step(); if (i % 500 === 0) crime(w, a); }   // keep the flag up
  assert.ok(a.ghost, 'the watch kills the criminal');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && (m[2].k === 'hit' || m[2].k === 'miss' || m[2].k === 'parry') && m[2].a === g.nid), 'blows come from the guard');
  const death = out.find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'death' && m[2].t === a.nid)!;
  assert.equal(death[2].by, g.name); assert.equal(death[2].bp, 1);
  assert.equal(lawMsgs(out, a, 'report').length, 0, 'nobody to report');
  steps(w, 30); assert.equal(g.foe, null, 'the guard lets a ghost be');
});

test('the guard gives up when the criminal flag runs out and walks back to his post', () => {
  const { w } = world(), [px, py] = post('mynoc'), s = near(w, px, py, 8), a = join(w, 'Pip', s.x, s.y);
  w.step(); crime(w, a); steps(w, 12);
  const g = guards(w).find(o => o.foe === a.characterId)!; assert.ok(g);
  (w as any).tick += Math.round((LAWC.DEFAULTS.criminal + 1) / MV.STEP); steps(w, 2);
  assert.equal(g.foe, null, 'pardoned: the guard stops');
  if (!a.ghost) assert.equal(w.lawOf('realm').notoriety(a.characterId, w.now), 'innocent');
  steps(w, 400); assert.ok(Math.hypot(g.s.x - g.post.x, g.s.y - g.post.y) < 1, 'back at his post');
});

test('"Guards!": nothing in the wild, nothing without a criminal in sight; in town the watch comes for one', () => {
  const { w, out } = world(), [px, py] = post('vespar');
  const wild = join(w, 'Far', 1200.5, 300.5); w.step(); w.cry(wild.characterId);
  assert.deepEqual(lawMsgs(out, wild, 'cry'), [LAWC.LINES.noGuards]);
  const s1 = near(w, px, py, 14), b = join(w, 'Caller', s1.x, s1.y); w.step(); w.cry(b.characterId);
  assert.deepEqual(lawMsgs(out, b, 'cry'), [LAWC.LINES.noCriminal]);
  w.cry(b.characterId); assert.equal(lawMsgs(out, b, 'cry').length, 1, 'once every 6 s');
  const c = join(w, 'Thief', s1.x + .8, s1.y); crime(w, c);
  (w as any).tick += Math.round(7 / MV.STEP); w.step(); w.cry(b.characterId);
  assert.equal(lawMsgs(out, b, 'cry')[1], LAWC.LINES.watchComes);
  assert.ok(guards(w).some(g => g.foe === c.characterId && g.town === 'vespar'));
});

/* owner, 2026-12-27: the capital's watch hears a cry 120 m off. A guard who set out from over 24 m away used to give up on the next tick */
test('Abeerdoom: a guard called from far down the street comes all the way, strikes, and goes home again', () => {
  const { w } = world(), jur = WD.jur.abeerdoom, [x0, y0, x1, y1] = jur.box!; join(w, 'Seer', post('mynoc')[0], post('mynoc')[1]); w.step(); const W = w.watches.get('realm') as any, ab = guards(w).filter(g => g.town === 'abeerdoom');
  let spot: { x: number; y: number; d: number } | null = null;   // the spot farthest from every guard that one of them still has a clear walk to
  for (let x = x0 + 2.5; x < x1; x += 4) for (let y = y0 + 2.5; y < y1; y += 4) { if (!inJur(jur, x, y) || !COL.canStand(T.world, x, y) || !COL.canStand(T.world, x + .8, y)) continue;
    const near = Math.min(...ab.map(g => Math.hypot(g.s.x - x, g.s.y - y))); if (near < 32 || near <= (spot ? spot.d : 0)) continue;
    if (ab.some(g => { const d = Math.hypot(g.s.x - x, g.s.y - y); return d < 100 && W.clearLine(g.s.x, g.s.y, x, y); })) spot = { x, y, d: near }; }
  assert.ok(spot, 'a street that far from any guard');
  const a = join(w, 'Caller', spot!.x, spot!.y), b = join(w, 'Rogue', spot!.x + .8, spot!.y), full = b.hp; w.step(); crime(w, b); w.cry(a.characterId); w.step();
  const g = guards(w).filter(q => q.foe === b.characterId); assert.ok(g.length >= 1, 'the watch answers'); const start = Math.min(...g.map(q => Math.hypot(q.s.x - b.s.x, q.s.y - b.s.y))); assert.ok(start > 30, 'from ' + start.toFixed(0) + ' m');
  let hit = false; for (let i = 0; i < 90 / MV.STEP && !hit; i++) { w.step(); if (i % 500 === 0) crime(w, b); hit = b.hp < full || b.ghost; }
  assert.ok(hit, 'and reaches him'); assert.equal(a.hp, SF.maxHp(a.ch), 'never the caller');
  w.lawOf('realm'); (w as any).tick += Math.round((LAWC.DEFAULTS.criminal + 1) / MV.STEP); steps(w, 2); assert.ok(!guards(w).some(q => q.foe), 'the flag gone, they let him be');
});

test('a crime seen by a guard brings him at once; one out of sight and reach does not see it', () => {
  const { w } = world(), [px, py] = post('mynoc'), s = near(w, px, py, 5), a = join(w, 'Ann', s.x, s.y), b = join(w, 'Bo', s.x + .8, s.y);
  w.step(); a.war = true; w.setWar(a.characterId, true); w.target(a.characterId, b.nid);
  for (let i = 0; i < 60 && !guards(w).some(g => g.foe === a.characterId); i++) w.step();
  assert.ok(guards(w).some(g => g.foe === a.characterId), 'the guard saw the assault');
  assert.equal(guards(w).some(g => g.foe === b.characterId), false, 'never the innocent victim');
});

test('a murderer is attacked on sight, and refused by shopkeepers and trainers; the bank still serves', () => {
  const { w } = world(), [px, py] = post('mynoc'), s = near(w, px, py, 7), a = join(w, 'Red', s.x, s.y);
  w.step(); murderer(w, a); steps(w, 12);
  assert.ok(guards(w).some(g => g.foe === a.characterId), 'red in town: the guard comes');
  const shop = [...w.keepers.values()].find(k => k.realmId === 'realm' && k.post.kind === 'shop')!, bank = [...w.keepers.values()].find(k => k.realmId === 'realm' && k.post.kind === 'bank')!;
  const trainer = [...w.keepers.values()].find(k => k.realmId === 'realm' && k.post.kind === 'trainer');
  const b = join(w, 'Red2', shop.s.x, shop.s.y + .5); murderer(w, b);
  assert.equal(w.counter(b.characterId, { op: 'open', at: shop.nid }), LAWC.LINES.vendor);
  assert.equal(w.counter(b.characterId, { op: 'buy', at: shop.nid, itemDef: 'bandage', qty: 1 }), LAWC.LINES.vendor);
  if (trainer) { const t = join(w, 'Red3', trainer.s.x, trainer.s.y + .5); murderer(w, t); assert.equal(w.counter(t.characterId, { op: 'open', at: trainer.nid }), LAWC.LINES.vendor); }
  const c = join(w, 'Red4', bank.s.x, bank.s.y + .5); murderer(w, c);
  assert.equal(w.counter(c.characterId, { op: 'open', at: bank.nid }), null, 'the banker still keeps your things');
  const d = join(w, 'Blue', shop.s.x, shop.s.y + .5); assert.equal(w.counter(d.characterId, { op: 'open', at: shop.nid }), null);
});
