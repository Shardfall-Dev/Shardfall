/* MP-04-02h, the keepers' own routines online (server/src/world/keepers.ts, docs/server/TOWNSFOLK.md "The keepers' routines"):
   Brega works her forge round, the veteran calls the drill, the fiddler plays his sets, each at the post, the counter open all day
   (the old-school vendor's way); with nobody near they stand at the post; a customer at Brega's counter holds her round. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { loadEconomy, type Keeper } from '../../../server/src/world/economy';
import { checkKeepers, wayBetween, routineAt, KEEP } from '../../../server/src/world/keepers';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const KD = FD.keepers!;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  w.openRealm('realm');
  return { w, out, c, setHour: (h: number) => { c.t = clockAt(h); } };
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const SEC = Math.round(1 / MV.STEP);
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.realmId === 'realm' && k.post.name.startsWith(name))!;
const atPost = (k: Keeper) => k.s.x === k.post.x && k.s.y === k.post.y;
function join(w: World, name: string, x: number, y: number) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: name + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
  a.s.x = p.x; a.s.y = p.y; SF.addItem(a.ch.pack, SF.newItem('gold', 500)); return a;
}
const folkMsgs = (out: [Actor, string, any][], a: Actor, nid: number) => out.filter(m => m[0] === a && m[1] === 'folk' && m[2].nid === nid).map(m => m[2]);

test('the export: Brega, the veteran and the fiddler, each at a counter, their routine blocks; Brega\'s round has a way on the ground; a bad file stops the boot', () => {
  const by = (n: string) => KD.find(k => k.name.startsWith(n))!;
  const brega = by('Brega'), gorm = by('Veteran Gorm'), lark = by('Lark');
  for (const k of [brega, gorm, lark]) { assert.ok(k, 'exported'); assert.ok(ECO.posts.some(p => p.key === k.key), k.key + ' keeps a counter'); }
  assert.deepEqual([...new Set(brega.blocks.map(b => b[2]))], ['forge']); assert.deepEqual([...new Set(gorm.blocks.map(b => b[2]))], ['drill']);
  assert.deepEqual([...new Set(lark.blocks.map(b => b[2]))].sort(), ['perform', 'rehearse']);
  assert.equal(routineAt(brega, 7), 'forge'); assert.equal(routineAt(brega, 12.5), null); assert.equal(routineAt(lark, 20), 'perform');
  const round = brega.steps!.forge, post = ECO.posts.find(p => p.key === brega.key)!, home: [number, number] = [post.x, post.y];
  assert.equal(round.length, 3); assert.deepEqual(round.map(s => s[2]), [7, 12, 7], 'mypDo: 7 s, the anvil 12 s, 7 s'); assert.deepEqual(round.map(s => s[3]), [0, 1, 0], 'the hammer at the anvil');
  const pts: [number, number][] = [home, ...round.map(s => [s[0], s[1]] as [number, number])];
  for (const p of pts) { assert.ok(COL.canStand(T.world, p[0], p[1]), 'standable ' + p); assert.ok(Math.hypot(p[0] - home[0], p[1] - home[1]) < 6, 'within 6 m of her post, as mypDo'); }
  for (const a of pts) for (const b of pts) if (a !== b) {
    const way = wayBetween(T.world, home, a, b); assert.ok(way, 'a way ' + a + ' > ' + b);
    for (let i = 1; i < way!.length; i++) { const p = way![i - 1], q = way![i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let j = 0; j <= n; j++) assert.ok(COL.canStand(T.world, p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n), 'the way is walkable'); }
  }
  assert.deepEqual(checkKeepers(undefined), []);
  assert.throws(() => checkKeepers([{ key: 'x', name: 'x', town: 'mynoc', blocks: [[1, 2, 'dance']] }]), /bad keeper block/);
  assert.throws(() => checkKeepers([brega, brega]), /bad keeper routine/);
  assert.throws(() => checkKeepers([{ ...brega, steps: { forge: [[1, 2, 0, 0]] } }]), /bad keeper steps/);
});

test('nobody online: every keeper stands at the post through the whole day', () => {
  const { w, setHour } = world(5);
  const ks = [keeper(w, 'Brega'), keeper(w, 'Veteran Gorm'), keeper(w, 'Lark')];
  assert.equal(w.keeperRoutines.get('realm')!.list.length, 3);
  for (let h = 5; h < 29; h += .5) { setHour(h % 24); steps(w, SEC * 2); for (const k of ks) assert.ok(atPost(k), k.post.name + ' at the post at ' + h); }
});

test('Brega works her round while someone watches: off her post to the hearth and the anvil, the hammer swung there, back at the post after the forge', () => {
  const { w, out, setHour } = world(7);
  const k = keeper(w, 'Brega'), round = KD.find(x => x.name.startsWith('Brega'))!.steps!.forge;
  const a = join(w, 'Wren', k.post.x + 9, k.post.y + 4); assert.ok(Math.hypot(a.s.x - k.post.x, a.s.y - k.post.y) > ECO.reach + .5, 'watching, not at the counter');
  let left = false, anvil = false; const W0 = w.worldOf('realm');
  for (let i = 0; i < SEC * 40; i++) { w.step(); if (!atPost(k)) left = true; if (Math.hypot(k.s.x - round[1][0], k.s.y - round[1][1]) < .1) anvil = true; assert.ok(COL.canStand(W0, k.s.x, k.s.y), 'on standable ground'); }
  assert.ok(left, 'she leaves her post for the forge'); assert.ok(anvil, 'she reaches the anvil');
  const m = folkMsgs(out, a, k.nid); assert.ok(m.some(x => x.swing === 1 && x.act === 'forge'), 'the hammer at the anvil, told to the watcher');
  assert.ok(Math.hypot(k.s.x - k.post.x, k.s.y - k.post.y) < 6, 'never far from her post');
  setHour(12.5); steps(w, SEC * 15); assert.ok(atPost(k), 'the forge is over: back at the post');
});

test('a customer at her counter holds the round: she serves where she stands, and the counter opens wherever she is', () => {
  const { w, out } = world(7);
  const k = keeper(w, 'Brega');
  const a = join(w, 'Wren', k.post.x + 1.5, k.post.y + .5); assert.ok(Math.hypot(a.s.x - k.post.x, a.s.y - k.post.y) <= ECO.reach + .5);
  steps(w, SEC * 40); assert.ok(atPost(k), 'she stays with the customer');
  assert.equal(w.counter('Wren', { op: 'open', at: k.nid }), null);
  const v = [...out].reverse().find(m => m[0] === a && m[1] === 'counter')![2]; assert.equal(v.nid, k.nid); assert.equal(v.kind, 'shop');
});

test('the veteran calls the drill: a swing every 4-6 s while seen, his call at most every 18 s in earshot; nothing out of the drill', () => {
  const { w, out, setHour } = world(9);
  const k = keeper(w, 'Veteran Gorm'), a = join(w, 'Wren', k.post.x + 6, k.post.y + 3);
  steps(w, SEC * 50);
  const m = folkMsgs(out, a, k.nid), swings = m.filter(x => x.swing === 1 && x.act === 'drill'), says = m.filter(x => x.say);
  assert.ok(swings.length >= 8 && swings.length <= 13, 'swings ' + swings.length);
  assert.ok(says.length >= 2 && says.length <= 3, 'calls ' + says.length); for (const s of says) assert.ok(FD.lines.drill.includes(s.say), s.say);
  assert.ok(atPost(k), 'he drills from his post');
  out.length = 0; setHour(13.5); steps(w, SEC * 30); assert.equal(folkMsgs(out, a, k.nid).length, 0, 'not in the drill: quiet');
});

test('the fiddler: rehearsal stops in the afternoon, a tune or "…to an empty hall" at night, only in earshot', () => {
  const { w, out, setHour } = world(14);
  const k = keeper(w, 'Lark'), a = join(w, 'Wren', k.post.x + 3, k.post.y + 2);
  steps(w, SEC * 45);
  let says = folkMsgs(out, a, k.nid).filter(x => x.say); assert.ok(says.length >= 2 && says.length <= 3, 'lines ' + says.length);
  for (const s of says) { assert.equal(s.act, 'rehearse'); assert.ok(FD.lines.again.includes(s.say), s.say); }
  out.length = 0; setHour(20); steps(w, SEC * 45);
  says = folkMsgs(out, a, k.nid).filter(x => x.say); assert.ok(says.length >= 2, 'sets ' + says.length);
  for (const s of says) { assert.equal(s.act, 'perform'); assert.ok(FD.lines.tune.includes(s.say) || FD.lines.emptyhall.includes(s.say), s.say); }
  const far = world(20), k2 = keeper(far.w, 'Lark'), b = join(far.w, 'Bram', k2.post.x + KEEP.hear + 3, k2.post.y);
  assert.ok(Math.hypot(b.s.x - k2.post.x, b.s.y - k2.post.y) > KEEP.hear); steps(far.w, SEC * 45);
  assert.equal(folkMsgs(far.out, b, k2.nid).filter(x => x.say).length, 0, 'out of earshot: nothing heard');
});
