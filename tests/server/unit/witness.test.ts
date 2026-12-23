/* What the people on the road have seen (server/src/world/witness.ts, docs/server/ROAD_WITNESS.md): off by default; with it on they
   tell truthfully and roughly of what is really near them, never of anything hidden, tame or anybody's, not twice running; it draws no
   dice and moves nothing. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadTownsfolk, type Folk } from '../../../server/src/world/townsfolk';
import { Witness, WITNESS, crowd, type Sight } from '../../../server/src/world/witness';
import { World, type Actor } from '../../../server/src/world/world';
import { loadConfig } from '../../../server/src/config/index';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), FD = loadTownsfolk(ROOT, T.hash), R = adapter.load(), SF = R.SF, CR = SF.CREATION;
function world(on = true) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.witnessOn = on; const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm'); return { w, out };
}
function join(w: World, x: number, y: number, id = 'Wren', bandages = 5) {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: id + n }, i)));
  ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'bandage'); if (bandages) SF.addItem(ch.pack, Object.assign(SF.newItem('bandage', bandages), { sid: 'band-' + id }), 999);
  w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any);
  const a = w.actors.get(id)!; a.viewing = true; return a;
}
const ENV = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'a', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64') };
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
/* an encounter of people on open, unprotected ground, a player a little way off and a hound beside them */
function scene(on = true, kind = 'pilgrims', bandages = 5) {
  const W = world(on), w = W.w, rl = w.folk.get('realm')!.roadlife!, pop = w.populations.get('realm')!, G = RD.grid;
  for (let i = 0; i < G.codes.length; i++) {
    const c = RL.decode(G.codes[i]); if (!c || c.band !== 1 || c.kind !== 'plains') continue;
    const x = (i % G.w + .5) * G.cell, y = (Math.floor(i / G.w) + .5) * G.cell; if (!COL.canStand(w.worldOf('realm'), x, y) || pop.prot(x, y)) continue;
    let clear = true; for (const o of pop.byNid.values()) if (!o.dead && Math.hypot(o.s.x - x, o.s.y - y) < 45) { clear = false; break; } if (!clear) continue;
    let roll: any = null; for (let s = 0; s < 400 && !roll; s++) { const r = RL.encRoll(G.codes[i], i % G.w, Math.floor(i / G.w), s); if (r && r.kind === kind) roll = r; } if (!roll) continue;
    const a = join(w, x, y, 'Wren', bandages); (rl as any).roll = () => {}; const E = rl.start(roll, { x, y }); if (!E) { w.remove('Wren'); continue; }
    const f = E.members[0].f!; if (pop.prot(f.s.x, f.s.y)) { rl.enc.length = 0; continue; }
    steps(w, 1); return { ...W, rl, pop, a, E, f, folk: E.members.map(m => m.f!) };
  }
  throw new Error('no ground for the scene');
}
const RD = FD.roadlife!;
type Scene = ReturnType<typeof scene>;
const put = (s: Scene, type: string, dx: number, dy: number): Creature => { const f = s.f.s; let c: Creature | null = null;
  for (let i = 0; i < 40 && !c; i++) c = (s.rl as any).host.spawn('realm', type, f.x + dx + (i % 5) * .7, f.y + dy + Math.floor(i / 5) * .7); assert.ok(c, 'ground for a ' + type); return c!; };
const look = (s: Scene) => s.rl.witness!.word({}, s.f.s.x, s.f.s.y, s.w.now, true, 'x');

test('the words: true, rough, one thing at a time', () => {
  let near: Sight[] = []; const W = new Witness(() => near), P = {}, orc = (x: number, y: number): Sight => ({ k: 'foe', x, y, id: 'orc', name: 'orc', f: 'orcs', w: 60 });
  assert.equal(W.word(P, 0, 0, 0, true, 's'), null, 'nothing about: an ordinary line');
  near = [orc(0, -40), orc(2, -42), orc(1, -41), orc(40, 0)]; const a = W.word(P, 0, 0, 10, true, 's')!;
  assert.match(a, /a band of orcs/i); assert.match(a, /a good way to the north\b/); assert.doesNotMatch(a, /\d/, 'no numbers, no spot'); assert.doesNotMatch(a, /[{}]/);
  assert.equal(W.word(P, 0, 0, 32, true, 's'), null, 'then an ordinary line'); assert.equal(W.word(P, 0, 0, 54, true, 's'), null, 'and not the same again so soon');
  assert.ok(W.word(P, 0, 0, 10 + WITNESS.again, true, 's'), 'but later, while it is still there');
  assert.ok(W.word({}, 0, 0, 54, true, 's'), 'another party tells it too');
  near = [orc(5, 0)]; assert.equal(W.word({}, 0, 0, 0, true, 's'), null, 'what stands beside them needs no telling');
  near = [orc(0, 20), { k: 'camp', x: 0, y: 50, id: 'c1' }, { k: 'hurt', x: -20, y: 0, id: '7' }]; assert.match(W.word({}, 0, 0, 0, false, 's')!, /not far to the west/, 'somebody hurt comes first');
  for (const k of ['hurt', 'camp', 'foe', 'wreck', 'fire', 'ashes', 'game'] as const) for (let i = 0; i < 40; i++) { near = [{ k, x: 20, y: 20, id: 'i', name: k === 'foe' || k === 'game' ? 'red deer' : undefined }];
    const l = W.word({}, 0, 0, i, i % 2 > 0, 'z' + i)!; assert.match(l, /not far to the south-east/); assert.doesNotMatch(l, /[{}]|undefined/); assert.ok(l.length < 100); }
  assert.equal(crowd('dire wolf', 'predators', 3), 'a pack of dire wolves'); assert.equal(crowd('orc', 'orcs', 1), 'an orc'); assert.equal(crowd('troll', 'giants', 2), 'two trolls');
  assert.equal(crowd('road bandit', 'criminals', 3), 'brigands'); assert.equal(crowd('the Lich of Sorrowstone', 'undead', 1), 'something I will not name');
});

test('off by default, and the page hears nothing new', () => {
  assert.equal(loadConfig(ENV as any).roadWitness, false); assert.equal(loadConfig({ ...ENV, ROAD_WITNESS: 'on' } as any).roadWitness, true);
  const s = scene(false); assert.equal(s.rl.witness, null); put(s, 'orc', 30, 0); for (let i = 0; i < 1200; i++) { s.a.s.x = s.f.s.x + 2; s.a.s.y = s.f.s.y; s.w.step(); }
  assert.ok(s.out.some(o => o[1] === 'folk' && o[2].say), 'they still talk'); assert.ok(!s.out.some(o => 'saw' in o[2]));
});

test('on: a player in earshot hears of the orcs that are there, marked for the page, with ordinary lines between', () => {
  const s = scene(); put(s, 'orc', 30, 0); put(s, 'orc', 32, 1); const said: any[] = [];
  for (let i = 0; i < 3000; i++) { s.a.s.x = s.f.s.x + 2; s.a.s.y = s.f.s.y; s.a.hp = 90; s.w.step(); }
  for (const o of s.out) if (o[1] === 'folk' && o[2].nid === s.f.nid && o[2].say) said.push(o[2]);
  const saw = said.filter(m => m.saw); assert.ok(saw.length, 'an account'); assert.match(saw[0].say, /orc/i);
  for (let i = 1; i < said.length; i++) assert.ok(!(said[i].saw && said[i - 1].saw), 'never two accounts running');
  assert.ok(!s.out.some(o => o[2].saw && o[2].nid !== s.f.nid), 'one of the party speaks for all');
});

test('never told: what hides, the dead, a pet, a summon, a quest or a Game Master creature, or a character', () => {
  const s = scene(); const c = put(s, 'orc', 28, 0) as any; const tells = () => /orc/i.test(look(s) || ''); assert.ok(tells(), 'there it is');
  for (const [k, v] of [['hidden', true], ['dead', true], ['pet', {}], ['summon', {}], ['practice', {}], ['gm', 'ev']] as const) { const was = c[k]; c[k] = v; assert.ok(!tells(), k); c[k] = was; }
  assert.ok(tells()); (s.rl as any).host.banish('realm', c); assert.ok(!tells(), 'gone: not a word');
  const b = join(s.w, s.f.s.x + 25, s.f.s.y, 'Mott'); b.info.title = 'x' as any; assert.doesNotMatch(look(s) || '', /Mott|player/);
});

test('it draws no dice and moves nothing: the realm goes the same way with it on or off', () => {
  const clock = performance.now; performance.now = () => 0;   // path searches stop on the wall clock (ROAD.budgetMs): held still, two runs can be compared
  try {
  const run = (on: boolean) => { const s = scene(on); put(s, 'orc', 30, 0); for (let i = 0; i < 1500; i++) { s.a.s.x = s.f.s.x + 2; s.a.s.y = s.f.s.y; s.a.hp = 90; s.w.step(); }
    return { told: s.rl.witness?.stats.told || 0, at: [...s.pop.byNid.values()].map(c => [c.type, c.s.x, c.s.y, c.hp]), folk: s.folk.map(f => [f.s.x, f.s.y]), crng: (s.w as any).crng() }; };
  const a = run(true), b = run(false); assert.ok(a.told > 0); assert.equal(b.told, 0); assert.deepEqual([a.at, a.folk, a.crng], [b.at, b.folk, b.crng]);
  } finally { performance.now = clock; }
});

test('cost: looked up only when somebody speaks to a listener', () => {
  const s = scene(); steps(s.w, 1); s.a.s.x += 25; const n = s.rl.witness!.stats.asked; steps(s.w, 600); assert.equal(s.rl.witness!.stats.asked, n, 'nobody in earshot: never asked');
  const t0 = performance.now(); for (let i = 0; i < 2000; i++) (s.w as any).sights('realm', s.f.s.x, s.f.s.y, WITNESS.near, {}); assert.ok((performance.now() - t0) / 2000 < 1, 'well under a millisecond each');
});
