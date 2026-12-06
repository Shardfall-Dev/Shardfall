/* MP-04-04c: hidden creatures online (server/src/world/creatures.ts conceal / reveal / ambush, World interest, search and Unveil),
   as the offline game's m.hidden: brine smugglers and road bandits lie hidden by their hideChance when they come into the world
   and when they get home (ecology.js spawnTick, game.js aiMon 'return'), Cutpurse Hollow's bandits hide while they lie in wait by
   the road (patrols.js), nobody is shown a hidden creature nor can choose it, and it springs on a character who comes within
   2.4 m ('Ambush!', game.js aiMon). A blow or spell, Detecting Hidden (TASKS.search) and Unveil (magic.js unveil) bring it out. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, AMBUSH_RANGE, Population, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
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
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; (w as any).rng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type && !o.camp)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const sees = (out: [Actor, string, any][], v: Actor, nid: number) => { let s = false; for (const [who, type, p] of out) if (who === v) { if (type === 'actor.enter' && p.nid === nid) s = true; if (type === 'actor.leave' && p.nid === nid) s = false; } return s; };
const MG = SF.MAGERY, UNVEIL_ID = 'magery.48';
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0; };
/* a smuggler lying hidden 8 m east of a character in open country, nobody else about */
function scene(d = 8) {
  const { w, out } = world(); const o = openPatch(12); pop(w).clear();
  const a = join(w, 'Nim', o.x + .5, o.y + .5);
  const c = pop(w).spawnAt(keyOf('smuggler'), o.x + .5 + d, o.y + .5)!; assert.ok(c, 'a smuggler stands there'); pop(w).conceal(c); assert.equal(c.hidden, true);
  return { w, out, a, c, o };
}

test('the build exports who hides: road bandits three times in ten, brine smugglers one in two; nobody else', () => {
  assert.equal(DATA.species.bandit.hideChance, .3); assert.equal(DATA.species.smuggler.hideChance, .5);
  for (const [t, d] of Object.entries(DATA.species)) if (t !== 'bandit' && t !== 'smuggler') assert.ok(!d.hideChance, t + ' never hides');
});

test('filling the world, some smugglers and bandits lie hidden from the start; no other creature does', () => {
  const { w } = world(); const p = pop(w); p.fill(); let hid = 0, hiders = 0;
  for (const c of p.creatures) { if (c.d.hideChance) { hiders++; if (c.hidden) hid++; } else assert.equal(c.hidden, false, c.type); }
  assert.ok(hiders > 4, hiders + ' smugglers and bandits'); assert.ok(hid > 0 && hid < hiders, hid + ' of ' + hiders + ' hidden');
});

test('nobody is shown a hidden creature and nobody can choose it; at home it keeps still', () => {
  const { w, out, a, c } = scene(8); a.hidden = true;   // a hidden character is not sensed: the smuggler has nobody to go for
  const x0 = c.s.x, y0 = c.s.y; ticks(w, 12);
  assert.equal(sees(out, a, c.nid), false, 'never shown'); assert.equal(c.hidden, true);
  assert.equal(c.s.x, x0); assert.equal(c.s.y, y0); assert.equal(c.act, 'hiding');
  assert.equal(w.target('Nim', c.nid), 'No valid target.', 'it cannot be chosen (game.js legalAttack)');
  pop(w).reveal(c); ticks(w, .2); assert.equal(sees(out, a, c.nid), true, 'out of hiding, it enters the view');
  pop(w).conceal(c); ticks(w, .2); assert.equal(sees(out, a, c.nid), false, 'hidden again, it leaves it');
});

test('a hidden creature springs an ambush on a character within 2.4 m: out with a shout, its blow already winding up', () => {
  const { w, out, a, c } = scene(AMBUSH_RANGE - .3); const p = pop(w);
  w.step();
  assert.equal(c.hidden, false); assert.equal(c.state === 'tele' || c.state === 'rec', true, c.state); assert.equal(c.target, a.nid); assert.equal(p.stats.ambushes, 1);
  const enter = of(out, a, 'actor.enter').find(e => e.nid === c.nid); assert.ok(enter, 'it enters the view'); assert.equal(enter.say, 'Ambush!');
  ticks(w, 2); assert.ok(of(out, a, 'combat').some(e => e.a === c.nid && (e.k === 'hit' || e.k === 'miss' || e.k === 'whiff' || e.k === 'parry')), 'and its blow comes');
  assert.equal(p.shoutOf(c), undefined, 'the shout is old news a moment later');
  // a ghost or a hidden character springs nothing
  const s2 = scene(1.5); s2.a.ghost = true; s2.w.step(); assert.equal(s2.c.hidden, true);
  const s3 = scene(1.5); s3.a.hidden = true; s3.w.step(); assert.equal(s3.c.hidden, true); assert.equal(pop(s3.w).stats.ambushes, 0);
});

test('seen from further off, a hidden smuggler creeps up unseen and comes out only at the last moment', () => {
  const { w, out, a, c } = scene(7); let shown = -1;
  for (let i = 0; i < 200 && shown < 0; i++) { w.step(); if (sees(out, a, c.nid)) shown = Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y); }
  assert.ok(shown > 0, 'it came out'); assert.ok(shown <= AMBUSH_RANGE + .05, 'within ambush range: ' + shown.toFixed(2) + ' m');
});

test('any blow or spell, even one that does nothing, brings it out; home again it may hide once more', () => {
  const { w, a, c } = scene(8); const p = pop(w);
  p.hurt(c, 0, { nid: a.nid, s: a.s, speed: 0, ghost: false }); assert.equal(c.hidden, false); assert.equal(c.target, a.nid);
  // home with nobody to fight: hideChance 0.5, rolled on the population's dice
  c.state = 'return'; c.target = 0; a.hidden = true; c.s.x = c.home.x + .3; c.s.y = c.home.y; (p as any).hrng = () => .1; ticks(w, .5);
  assert.equal(c.state, 'idle'); assert.equal(c.hidden, true, 'hid at home');
  p.reveal(c); c.state = 'return'; c.s.x = c.home.x + .3; (p as any).hrng = () => .9; ticks(w, .5); assert.equal(c.hidden, false, 'not this time');
});

test('Detecting Hidden brings out a hidden creature in its radius when the search beats it; Unveil on a roll', () => {
  const { w, out, a, c } = scene(4); a.hidden = true; setSkill(a, 'detectinghidden', 100); fixRng(w, .5);
  assert.equal(w.chest('Nim', { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .1);
  const f = of(out, a, 'chest').at(-1); assert.equal(f.k, 'found'); assert.equal(f.mons, 1); assert.equal(c.hidden, false); assert.equal(w.stats.creaturesFound, 1);
  // Unveil: MG.revealChance against the creature's difficulty
  const u = scene(4); u.a.hidden = true; setSkill(u.a, 'magery', 100); hold(u.w, u.a, UNVEIL_ID);
  assert.ok(MG.revealChance(100, 0, u.c.d.diff || 40, 0) > .5); fixRng(u.w, .01);
  assert.equal(u.w.cast('Nim', { op: 'release', x: u.c.s.x, y: u.c.s.y }), null);
  assert.equal(u.c.hidden, false); const ev = of(u.out, u.a, 'combat').find(e => e.k === 'spell' && e.unveil !== undefined); assert.equal(ev.mons, 1);
  const v = scene(4); v.a.hidden = true; setSkill(v.a, 'magery', 100); hold(v.w, v.a, UNVEIL_ID); fixRng(v.w, .999);
  assert.equal(v.w.cast('Nim', { op: 'release', x: v.c.s.x, y: v.c.s.y }), null); assert.equal(v.c.hidden, true, 'a failed roll finds nothing');
});

test('Cutpurse Hollow’s bandits hide while they lie in wait by the road and come out walking back', () => {
  const { w } = world(); const p = pop(w); (p as any).sortieAt.set('cutpurse', 0);
  for (let i = 0; i < 40 && !p.trips.get('cutpurse'); i++) ticks(w, 1.1);
  const tr = p.trips.get('cutpurse'); assert.ok(tr, 'a trip went out'); assert.equal(tr!.kind, 'lurk');
  const members = [...tr!.was.keys()];
  let waited = false; for (let s = 0; s < 900 && p.trips.get('cutpurse') === tr && !waited; s++) { ticks(w, 1); if (tr!.phase === 'wait') waited = true; }
  assert.ok(waited, 'they reached their spot');
  for (const o of members) if (o.trip === tr) assert.equal(o.hidden, true, 'lying in wait, hidden');
  for (let s = 0; s < 200 && tr!.phase === 'wait'; s++) ticks(w, 1);
  assert.notEqual(tr!.phase, 'wait'); for (const o of members) assert.equal(o.hidden, false, 'walking back, out of hiding');
});

test('the save keeps who lies hidden', () => {
  const { w, c, o } = scene(8); const p = pop(w); const d = p.spawnAt(keyOf('smuggler'), o.x + .5, o.y + 6.5)!; assert.ok(d && !d.hidden); const saved = JSON.parse(JSON.stringify(p.pack()));
  const { w: w2 } = world(); const p2 = pop(w2); p2.clear();
  for (const s of p2.spawners) s.n = 0;
  const q = new Population('realm', T, DATA, SIM, worldClock(SIM, at(12)), (p2 as any).host, 5); q.unpack(saved, 0);
  const back = [...q.creatures].find((o: Creature) => o.id === c.id); assert.ok(back, 'restored'); assert.equal(back!.hidden, true);
  const open = [...q.creatures].find((o: Creature) => o.id === d.id); assert.ok(open); assert.equal(open!.hidden, false, 'one in the open stays in the open');
});
