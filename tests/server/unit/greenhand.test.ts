/* The Greenhand standing online (shared/greenhand.js, docs/design/GREENHAND.md; owner decision 2026-12-06): the account's first
   5 hours of play. Creatures hold back, death keeps the belongings and carries the ghost to a shrine, the loot rules, renouncing,
   the clock. */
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
import GH = require('../../../shared/greenhand');
import { rollLoot } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['hiding', 50], ['lockpicking', 30], ['stealing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
/* open, unprotected ground: r tiles every way around (x, y), and a clear run of 2r tiles east */
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown = GH.fresh(), ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const hides = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'hide');
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
let seq = 0;
const walk = (w: World, a: Actor, tiles: number, run = false) => { const x0 = a.s.x; for (let i = 0; i < 400 && a.s.x - x0 < tiles; i++) { w.input(a.characterId, [{ s: seq++, x: 1, y: 0, w: 1, r: run }]); w.step(); } };
const sees = (out: [Actor, string, any][], v: Actor, t: Actor) => { let s = false; for (const [who, type, p] of out) if (who === v) { if (type === 'actor.enter' && p.nid === t.nid) s = true; if (type === 'actor.leave' && p.nid === t.nid) s = false; } return s; };

const ghNotes = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'gh');
function scene() {
  const { w, out } = world(); const o = openPatch(6); pop(w).clear(); for (const s of pop(w).spawners) s.next = Infinity;   // no spawner refills the field: a hound would go for a new hare instead
  const a = join(w, 'Fern', o.x + .5, o.y + .5); w.step();
  return { w, out, a, o };
}

test('the account standing reaches the world: a Greenhand by the save, a veteran when there is none, and the green name for everyone', () => {
  const { w, out, a, o } = scene();
  assert.equal(GH.active(a.gh), true);
  const v = join(w, 'Vet', o.x + .5, o.y + 3.5, null); w.step();
  assert.equal(GH.active(v.gh), false, 'no record: a veteran'); assert.equal(v.gh!.end, 'veteran');
  assert.equal((w.playerPayload(a) as any).gh, true); assert.equal((w.playerPayload(v) as any).gh, undefined);
  assert.equal((w.selfPayload(a) as any).gh, 300, 'five hours, in minutes'); assert.equal((w.selfPayload(v) as any).gh, undefined);
  const seen = out.find(m => m[0] === v && m[1] === 'actor.enter' && m[2].nid === a.nid); assert.ok(seen && seen[2].gh === true, 'the veteran is shown the green name');
});

test('creatures: a hound leaves a Greenhand be (and says so), goes for a veteran, and fights back once struck', () => {
  const { w, out, a, o } = scene();
  const hound = pop(w).spawnAt(keyOf('hound'), o.x + 4.5, o.y + .5)!; assert.ok(hound); hound.hp = hound.max = 500;
  const hp = a.hp; ticks(w, 5);
  assert.notEqual(hound.target, a.nid, hound.state + ': ' + hound.why); assert.equal(a.hp, hp, 'never struck');
  assert.ok(ghNotes(out, a).some(p => p.ph === 'held' && p.msg === GH.LINES.held(hound.d.n)), 'the journal line');
  ticks(w, 20); assert.equal(ghNotes(out, a).filter(p => p.ph === 'held' && p.msg === GH.LINES.held(hound.d.n)).length, 1, 'the same hound says it once, not every 8 s');
  // struck first: self-defence
  pop(w).hurt(hound, 1, a); hound.state = 'idle'; hound.target = 0;
  for (let i = 0; i < 200 && hound.target !== a.nid; i++) w.step();
  assert.equal(hound.target, a.nid, 'a hound struck within the minute goes for the Greenhand');
  // a veteran in the same place is fair game
  const r = world(); pop(r.w).clear(); for (const s of pop(r.w).spawners) s.next = Infinity; const v = join(r.w, 'Vet', o.x + .5, o.y + .5, GH.veteran()); r.w.step();
  const h2 = pop(r.w).spawnAt(keyOf('hound'), o.x + 4.5, o.y + .5)!; h2.hp = h2.max = 500;
  for (let i = 0; i < 200 && h2.target !== v.nid; i++) r.w.step();
  assert.equal(h2.target, v.nid, 'the same hound hunts a veteran');
});

test('death: a Greenhand keeps every belonging (no body) and its ghost is carried to the nearest shrine', () => {
  const { w, out, a } = scene();
  const before = JSON.stringify(a.ch.pack.items.map((i: any) => [i.id, i.qty])) + JSON.stringify(Object.keys(a.ch.equip).filter(k => a.ch.equip[k]));
  const bodies = () => [...(w as any).remains.values()].filter((r: any) => r.owner === a.characterId).length;
  (w as any).die(a, 'a hound');
  assert.equal(a.ghost, true); assert.equal(bodies(), 0, 'no body to loot');
  assert.equal(JSON.stringify(a.ch.pack.items.map((i: any) => [i.id, i.qty])) + JSON.stringify(Object.keys(a.ch.equip).filter(k => a.ch.equip[k])), before, 'every item kept');
  assert.ok(T.shrines.some(s => Math.hypot(s.x + .5 - a.s.x, s.y + .5 - a.s.y) <= 2.5), 'beside a shrine, in reach to be restored');
  const death = out.find(m => m[1] === 'combat' && m[2].k === 'death' && m[2].t === a.nid); assert.ok(death && death[2].gh === true && death[2].kept === true);
  assert.equal(w.resurrect(a.characterId, 'shrine'), null, 'and the shrine restores it at once');
  // a veteran in the wild leaves a body
  const r = world(); const o2 = openPatch(6); pop(r.w).clear(); const v = join(r.w, 'Vet', o2.x + .5, o2.y + .5, GH.veteran()); r.w.step();
  (r.w as any).die(v, 'a hound'); assert.equal([...(r.w as any).remains.values()].filter((x: any) => x.owner === 'Vet').length, 1, 'full loot for everyone else');
});

test('death in a dungeon or on an upper floor: the ghost goes to the shrine nearest the way in, not to one near the pocket on the map', () => {
  const near = (x: number, y: number) => T.shrines.reduce((b, s) => Math.hypot(s.x - x, s.y - y) < Math.hypot(b.x - x, b.y - y) ? s : b);
  const boxes = [...RES.pockets.map(p => [p[0], p[1], p[0] + p[2], p[1] + p[2]]), [2100, 12, 2600, 120]];
  const inBox = (x: number, y: number) => boxes.some(b => x >= b[0] && x < b[2] && y >= b[1] && y < b[3]);
  for (const s of T.world.stairs) { const o = COL.surface(T.world.stairs, boxes, s[0] + .5, s[1] + .5); assert.ok(!inBox(o.x, o.y), 'every stair leads out'); assert.equal(!!o.stair, inBox(s[0], s[1])); }
  const way = T.world.stairs.find(s => !inBox(s[0], s[1]) && inBox(s[2], s[3]) && RES.pockets.some(p => p[3] === 'bell1' && s[2] >= p[0] && s[2] < p[0] + p[2] && s[3] >= p[1] && s[3] < p[1] + p[2]))!;
  const { w, a } = scene(); a.s.x = way[2]; a.s.y = way[3]; (w as any).place(a); (w as any).die(a, 'a drowned skeleton');
  const want = near(way[0], way[1]); assert.ok(Math.hypot(want.x + .5 - a.s.x, want.y + .5 - a.s.y) <= 2.5, 'by the Sunken Bell’s own shrine: Abeerdoom');
});

test('loot: nobody else may loot a Greenhand\'s kill; a Greenhand waits two minutes for another\'s', () => {
  const { w, a, o } = scene(); const W = w as any;
  const v = join(w, 'Vet', o.x + 1.5, o.y + .5, GH.veteran()); w.step();
  W.creatureRemains('realm', 'boar', { n: 'a boar', loot: {}, purse: [5, 5] }, o.x + 1, o.y + .5, 0, 'Fern', false, a); w.step();
  const gk = [...W.remains.values()].at(-1);
  assert.equal(w.openRemains('Vet', gk.nid), GH.lootRefusal({ looter: 'Vet', looterGh: false, killer: 'Fern', killerGh: true, ago: 0 }));
  assert.equal(w.openRemains('Fern', gk.nid), null, 'the Greenhand loots its own kill');
  W.creatureRemains('realm', 'boar', { n: 'a boar', loot: {}, purse: [5, 5] }, o.x + 1, o.y + 1, 0, 'Vet', false, v); w.step();
  const vk = [...W.remains.values()].at(-1);
  assert.match(String(w.openRemains('Fern', vk.nid)), /two minutes/);
  assert.equal(w.openRemains('Vet', vk.nid), null);
  ticks(w, GH.LOOT_WAIT + .5);
  assert.equal(w.openRemains('Fern', vk.nid), null, 'after two minutes the Greenhand may loot it');
  W.creatureRemains('realm', 'boar', { n: 'a boar', loot: {}, purse: [5, 5] }, o.x + 1, o.y + 1.5, 0, 'the wild'); w.step();
  assert.equal(w.openRemains('Fern', [...W.remains.values()].at(-1).nid), null, 'the wild\'s kill is anyone\'s');
});

test('renouncing: the line twice within 30 s ends it for good, and everyone in view sees the name lose its green', () => {
  const { w, out, a, o } = scene(); const v = join(w, 'Vet', o.x + .5, o.y + 3.5, GH.veteran()); w.step();
  assert.equal(w.renounceGreenhand('Fern'), GH.LINES.armed); assert.equal(GH.active(a.gh), true);
  ticks(w, 1);
  assert.equal(w.renounceGreenhand('Fern'), GH.LINES.renounced); assert.equal(a.gh!.end, 'renounced'); assert.equal(a.dirty, true);
  assert.ok(of(out, v, 'combat').some(p => p.k === 'gh' && p.off && p.t === a.nid), 'the veteran is told');
  assert.equal((w.selfPayload(a) as any).gh, undefined);
  assert.equal(w.renounceGreenhand('Vet'), GH.LINES.notOne);
});

test('time: a second of play at a time while connected; the five hours end it and the standing is saved', () => {
  const { w, out, a } = scene();
  ticks(w, 3); assert.ok(a.gh!.s >= 2 && a.gh!.s <= 4, String(a.gh!.s));
  a.viewing = false; const s0 = a.gh!.s; ticks(w, 3); assert.equal(a.gh!.s, s0, 'a dropped connection does not count');
  a.viewing = true; a.gh!.s = GH.PLAY_S - 1; a.dirty = false; ticks(w, 2);
  assert.equal(a.gh!.end, 'time'); assert.equal(a.dirty, true);
  assert.ok(ghNotes(out, a).some(p => p.ph === 'ended' && p.msg === GH.LINES.ended));
});

test('logout: a Greenhand leaves at once from anywhere (D-05 safeRest), a veteran in the wild lingers', () => {
  const { w, o } = scene(); const v = join(w, 'Vet', o.x + .5, o.y + 3.5, GH.veteran()); w.step();
  assert.equal(w.restOf('Fern'), 'greenhand');
  assert.equal(w.restOf('Vet'), null);
  w.renounceGreenhand('Fern'); w.renounceGreenhand('Fern');
  assert.equal(w.restOf('Fern'), null, 'renounced: the five minutes apply');
});

test('a Greenhand\'s kill of a weak creature that carries coin leaves a little more gold; nobody else\'s does (owner, 2026-12-31)', () => {
  const rng = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const mean = (type: string, who: 'greenhand' | 'player' | '') => { const d = DATA.species[type] as any; let g = 0; for (let i = 0; i < 3000; i++) g += rollLoot(SF, d, rng, undefined, { type, who, x: 460, y: 1000 }).filter((it: any) => it.id === 'gold').reduce((s: number, it: any) => s + it.qty, 0); return g / 3000; };
  for (const t of ['rat', 'footpad', 'zombie']) { const more = mean(t, 'greenhand') - mean(t, 'player'); assert.ok(more > 7.5 && more < 10.5, `${t}: ${more.toFixed(1)} more`); assert.ok(Math.abs(mean(t, 'player') - mean(t, '')) < 1.5); }
  for (const t of ['hare', 'cow', 'bandit', 'orc']) assert.ok(Math.abs(mean(t, 'greenhand') - mean(t, 'player')) < 2, t + ' as before');
});
test('hunt 2027-01-01: the extra gold lies in the creature’s own heap of coins, never as a second one', () => {
  let n = 0; const rng = () => (n = (n * 16807 + 7) % 2147483647) / 2147483647; const d = { diff: 20, loot: { gold: [5, 5] } } as any;
  for (let i = 0; i < 50; i++) { const g = rollLoot(SF, d, rng, undefined, { type: 'x', who: 'greenhand', x: 460, y: 1000 }).filter((it: any) => it.id === 'gold'); assert.equal(g.length, 1); assert.ok(g[0].qty >= 11 && g[0].qty <= 17, String(g[0].qty)); }
  assert.deepEqual(rollLoot(SF, d, rng, undefined, { type: 'x', who: 'player', x: 460, y: 1000 }).filter((it: any) => it.id === 'gold').map((it: any) => it.qty), [5]);
});

test('restored at a shrine: creatures leave you be for 8 seconds, Greenhand or not, and attacking ends it at once', () => {
  const { w, out } = world(); pop(w).clear(); for (const s of pop(w).spawners) s.next = Infinity;
  /* a shrine on open ground nobody guards: the outlaws' Ashfen camp */
  const sh = T.shrines.find(s => s.id === 'camp')!, v = join(w, 'Vera', sh.x + .5, sh.y + 1.7, GH.veteran()); w.step();
  const foe = (dx: number) => { const q = COL.nearestStand(T.world, sh.x + .5 + dx, sh.y + 1.7, 6)!; const c = pop(w).spawnAt(keyOf('hound'), q.x, q.y)!; assert.ok(c); c.hp = c.max = 5000; return c; };
  const spare = () => of(out, v, 'combat').filter(p => p.k === 'gh' && /^spare/.test(p.ph)).map(p => p.ph);
  const fall = () => { v.hp = 0; v.ghost = true; v.ghostAt = -99; v.armed = 0; v.s.x = sh.x + .5; v.s.y = sh.y + 1.7; };
  const back = () => { out.length = 0; assert.equal(w.resurrect('Vera', 'shrine'), null); };
  const c = foe(4); fall(); ticks(w, 1); back(); const hp0 = v.hp;
  assert.deepEqual(spare(), ['spared']); assert.match(of(out, v, 'combat').find(p => p.ph === 'spared').msg, /8 seconds/);
  ticks(w, GH.SPARE_S - .5); assert.ok(v.hp >= hp0, 'not a scratch in the first seconds'); assert.notEqual(c.target, v.nid);
  ticks(w, 12); assert.ok(c.target === v.nid || v.hp < hp0 || v.ghost, 'after that it comes as before');
  /* arming on a creature ends it, and the creature may come at once */
  c.target = 0; c.state = 'idle'; fall(); ticks(w, 1); back(); assert.equal(w.target('Vera', c.nid), null); assert.deepEqual(spare(), ['spared', 'spareover']);
  ticks(w, 5); assert.ok(c.target === v.nid || v.hp < 20 || v.ghost, 'whoever attacks is fair game');
  /* so does a blow however it was dealt (an old trap, a pet sent in before) */
  fall(); ticks(w, .2); back(); pop(w).hurt(c, 1, v as any); assert.deepEqual(spare(), ['spared', 'spareover']);
  /* a mend does not, a spell that fights does */
  const sp = (n: string) => Object.values(SF.MAGERY.SPELL as Record<string, any>).find(s => s.n === n);
  for (const n of ['Arcane Arrow', 'Call Creature', 'Wall of Flame', 'Meteor Shower', 'Earthshaker']) assert.equal(GH.spareEnds(sp(n)), true, n);
  for (const n of ['Greater Mend', 'Cure Venom', 'Blink Step', 'Rune Recall', 'Circle of Cure', 'Veil of Invisibility']) assert.equal(GH.spareEnds(sp(n)), false, n);
});
