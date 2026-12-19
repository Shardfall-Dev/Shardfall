/* Pet quality online (owner Asmax 2026-12-19: "Ordinary, weak, etc, z 8 roznych … rzadki legendary"; "te weak do legendary to
   oczywiscie skille wyjsciowe ktore mozna potem podniesc o 20%"; src/skills.js SK.PET_QUALITY, docs/design/PET_QUALITY.md):
   every tameable animal is born to one of eight grades; the grade sets a tamed pet's starting numbers, training adds up to 20 % on
   those; Animal Lore and a pet deed name it; it stays with the animal through taming, the stables, riding, a deed and a trade. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RH = require('../../../shared/rarehues');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { TRADE } from '../../../server/src/world/trade';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const H = RH as any;   // the chance is forced in places, then put back
TRADE.settle = 0;
let n = 0;
function tamer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world(seed = 5) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = () => {}; w.openRealm('realm', false);
  return { w, out, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown) {
  const ch = tamer(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !s.camp && !/^(sm|fx|mimic|pet|gm|tut):/.test(s.key))!;
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if ([0, 1, 2, 3].every(d => COL.canStand(T.world, x + d, y) && COL.canStand(T.world, x + d, y + 1))) return { x, y }; throw new Error('no spot'); }


const Q = SF.SK.PET_QUALITY;

test('the table: eight grades, the odds sum to one, Legendary is one in 2,000 and at most +15 %; trained it stays under +40 %', () => {
  assert.equal(Q.names.length, 8); assert.equal(Q.names[0], 'Weak'); assert.equal(Q.names[7], 'Legendary'); assert.equal(Q.names[Q.ordinary], 'Ordinary');
  assert.ok(Math.abs(Q.odds.reduce((a: number, b: number) => a + b, 0) - 1) < 1e-9);
  for (let i = 1; i < 8; i++) assert.ok(Q.mult[i] > Q.mult[i - 1], 'better grades are stronger');
  for (let i = 4; i < 8; i++) assert.ok(Q.odds[i] < Q.odds[i - 1], 'and rarer');
  assert.equal(Q.odds[7], 0.0005); assert.ok(Q.mult[7] <= 0.15);
  const d = DATA.species.dire_wolf, top = SF.SK.petBase(d, 7), cap = SF.SK.growCaps(top, true), grown = SF.SK.petGrown(top, { a: cap.a, d: cap.d, t: cap.t, h: cap.h });
  assert.ok(grown.atk / (d.atk || 40) <= 1.39 && grown.hp / d.hp <= 1.39, 'Legendary and fully trained: about 1.38 × its kind');
  assert.ok(SF.SK.petBase(d, 0).atk < (d.atk || 40) && SF.SK.petBase(d, 2) === d, 'Weak is weaker; Ordinary is the kind itself');
  const rng = SIM.stream(3, 'q'); const n = Array(8).fill(0); for (let i = 0; i < 400_000; i++) n[SF.SK.qualRoll(rng)]++;
  assert.ok(n[7] > 120 && n[7] < 290, 'Legendary about 200 in 400,000, got ' + n[7]); assert.ok(n[2] > 136_000 && n[2] < 144_000);
});

test('every tameable animal the world raises has a grade (boot and respawn), none else; the population save keeps it; wild it fights as its kind', () => {
  const { p } = world(); for (const s of (p as any).spawners as any[]) s.next = 0; p.spawnTick(true); const all = [...p.creatures];
  const tame = all.filter(c => SF.SK.qualEligible(c.type, c.d)), other = all.filter(c => !SF.SK.qualEligible(c.type, c.d));
  { const bad = tame.filter(c => !SF.SK.qualOk(c.q)); assert.ok(tame.length > 50 && !bad.length, String(tame.length)); assert.ok(!bad.length, 'the boot fill: every tameable one is graded; not: ' + JSON.stringify(bad.slice(0, 5).map(c => [c.type, c.sp.key, c.q]))); }
  assert.ok(other.length > 0 && other.every(c => c.q === undefined), 'orcs, the undead and bosses have none');
  const grades = new Set(tame.map(c => c.q)); assert.ok(grades.size >= 5, 'a spread of grades: ' + [...grades].join(','));
  const c = tame.find(o => o.q !== Q.ordinary)!; assert.equal(c.max, c.d.hp, 'a wild animal has its kind\'s health');
  const saved = p.pack(); const row = (saved.rows as any[]).find(r => r[0] === c.id); assert.equal(row[14], c.q);
  const { p: p2 } = world(); p2.clear(); p2.unpack(saved, 0); assert.equal([...p2.creatures].find(o => o.id === c.id)!.q, c.q, 'read back');
  (saved.rows as any[]).find(r => r[0] === c.id)[14] = 99;
  const { p: p3 } = world(); p3.clear(); p3.unpack(saved, 0); assert.equal([...p3.creatures].find(o => o.id === c.id)!.q, undefined, 'a grade out of the table is read as none');
});

test('tamed: its grade sets its health and numbers, Animal Lore names it, and it keeps it through the row, a new session, riding, the stables and a deed', () => {
  const { w, out, p } = world(); const s = spawner('horse'); let c: Creature | null = null, a: Actor | null = null;
  for (let k = 0; k < 40 && !a; k++) {
    const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !p.los(x, y, x + 1.5, y)) continue;
    c = p.spawnAt(s.key, x, y); a = join(w, 'Dorna', x + 1.5, y);
  }
  assert.ok(c && a); c!.q = 6; setSkill(a!, 'animaltaming', 120); setSkill(a!, 'animallore', 120); (w as any).crng = () => 0; (w as any).rng = () => 0;
  assert.equal(w.pet(a!.characterId, { op: 'lore', nid: c!.nid }), null);
  const lore = [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].ph === 'lore')![2];
  assert.match(lore.grade, /^Exceptional \(\+12 %/); assert.equal(lore.base.hp, Math.round(DATA.species.horse.hp * 1.12));
  assert.equal(w.pet(a!.characterId, { op: 'tame', nid: c!.nid }), null); ticks(w, SF.TAME.time + .3);
  assert.ok(c!.pet); assert.equal(c!.pet!.q, 6); assert.equal(a!.pets![0].q, 6);
  assert.equal(c!.max, Math.round(DATA.species.horse.hp * 1.12), 'its health is its grade\'s');
  assert.ok((w as any).dv(c!).atk > (DATA.species.horse.atk || 40), 'it fights by its grade');
  const rows = JSON.parse(JSON.stringify(w.savedPets(a!)));
  assert.equal(cleanRows(SF, DATA.species, rows)[0].q, 6); assert.equal(cleanRows(SF, DATA.species, [Object.assign({}, rows[0], { q: 8 })])[0].q, undefined);
  const { w: w2 } = world(); const b = join(w2, 'Dorna', a!.s.x, a!.s.y, rows); w2.step();
  const pc = w2.livePets(b)[0]; assert.equal(pc.q, 6); assert.equal(pc.max, Math.round(DATA.species.horse.hp * 1.12));
  assert.equal(w2.pet('Dorna', { op: 'ride', nid: pc.nid }), null); assert.equal(w2.pet('Dorna', { op: 'dismount' }), null);
  assert.equal(w2.livePets(b)[0].q, 6, 'riding keeps it');
  w2.placeKeepers('realm'); const k = [...w2.keepers.values()].find(o => /Rolf/.test(o.post.name))!; const pt = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  b.s.x = pt.x; b.s.y = pt.y; const pet = w2.livePets(b)[0]; pet.s.x = pt.x + .5; pet.s.y = pt.y; w2.wallNow = () => 1_000_000_000;
  const g = SF.newItem('gold', 500); g.sid = 'sid-gold-q'; SF.addItem(b.ch.pack, g);
  assert.equal(w2.counter('Dorna', { op: 'stable', at: k.nid, pet: pet.nid }), null); assert.equal(b.stabled![0].q, 6, 'the stable row keeps it');
  assert.equal(cleanStabled(SF, DATA.species, JSON.parse(JSON.stringify(b.stabled)))[0].q, 6);
  assert.equal(w2.counter('Dorna', { op: 'petdeed', at: k.nid, row: b.stabled![0].id }), null);
  const deed = b.ch.pack.items.find((i: any) => i.id === 'pet_deed'); assert.equal(deed.pet.q, 6); assert.match(SF.itemName(deed), /\(Exceptional\)$/);
  const lines = SF.SK.petDeedLines(deed, DATA.species.horse); assert.ok(lines.some((l: string[]) => l[0] === 'Grade' && /^Exceptional/.test(l[1])) && lines.some((l: string[]) => l[0] === 'Health'));
  assert.equal(w2.counter('Dorna', { op: 'petclaim', at: k.nid, item: deed.sid }), null);
  assert.equal(w2.livePets(b)[0].q, 6, 'out of the deed with its grade'); assert.equal(w2.livePets(b)[0].max, Math.round(DATA.species.horse.hp * 1.12));
});
