/* Rare-coloured animals online (owner Asmax 2026-12-19, "rare spawn, not pokemon"; shared/rarehues.js, docs/design/RARE_HUES.md):
   a respawn of a tameable kind may come in a rare coat (one in a thousand; never the boot fill), drawn from the population's own
   'hues' stream; the population save keeps the coat; tamed, the coat goes on the pet row and comes back with it, through the stables,
   riding and the secure trade, and names it everywhere; a Game Master's event may raise one, the one event creature a player may
   tame. The coat is cosmetic: the creature's numbers are its kind's. */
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

test('the table: every tameable kind has 2-4 coats, nothing else has one; one respawn in a thousand', () => {
  const kinds = Object.keys(SF.SK.TAME_MIN).filter(t => !SF.SK.PACK_BEASTS[t]);
  assert.ok(kinds.length >= 12);
  for (const t of kinds) { assert.ok(RH.eligible(SF, t), t); const l = RH.list(t); assert.ok(l.length >= 3 && l.length <= 5 && l[l.length - 1] === 'spectral', t); for (const h of l) assert.match(RH.HUES[h].c, /^#[0-9a-f]{6}$/); }
  for (const t of ['pack_horse', 'pack_mule', 'orc', 'skeleton', 'lich_lord']) assert.equal(RH.eligible(SF, t, DATA.species[t]), false, t);
  assert.equal(RH.eligible(SF, 'horse', { boss: true }), false, 'never a boss');
  assert.equal(RH.CHANCE, 0.001);
  assert.equal(RH.ok('horse', 'ghostly'), true); assert.equal(RH.ok('horse', 'ember'), false, 'a coat its kind cannot wear'); assert.equal(RH.ok('horse', 'constructor'), false); assert.equal(RH.clean('horse', 7), undefined);
  assert.equal(RH.name('ghostly', 'horse'), 'pale ghostly horse'); assert.equal(RH.name(undefined, 'horse'), 'horse');
  const rng = SIM.stream(11, 'test'); let k = 0; for (let i = 0; i < 200_000; i++) if (RH.roll(SF, 'horse', DATA.species.horse, rng)) k++;
  assert.ok(k > 120 && k < 290, 'about 200 in 200,000, got ' + k);
  // grades (owner 12-19 "Make grade of rare horses. Make horse half transparent ultra rare"): 80 % rare, 18 % very rare, 2 % ultra rare (spectral, half see-through)
  const g = [0, 0, 0, 0]; const r2 = SIM.stream(12, 'grades'); for (let i = 0; i < 50_000; i++) g[RH.grade(RH.roll(SF, 'horse', DATA.species.horse, r2, 1))]++;
  assert.equal(g[0], 0); assert.ok(g[3] > 700 && g[3] < 1300, 'ultra rare about 2 %, got ' + g[3]); assert.ok(g[2] > 8_300 && g[2] < 9_700, 'very rare about 18 %, got ' + g[2]); assert.ok(g[1] > 39_000 && g[1] < 41_000, 'rare about 80 %, got ' + g[1]);
  assert.equal(RH.alpha('spectral'), 0.5); assert.equal(RH.alpha('ghostly'), 1); assert.equal(RH.gradeName('spectral'), 'ultra rare'); assert.equal(RH.gradeName('gilded'), 'very rare'); assert.equal(RH.gradeName('sickly'), 'rare');
  assert.equal(RH.ok('wreckcrab', 'spectral'), true, 'every eligible kind may come spectral');
  // a kind with no very-rare coat of its own takes a rare one
  assert.equal(RH.grade(RH.roll(SF, 'cow', DATA.species.cow, (() => { const q = [0, 0.1, 0]; return () => q.shift() ?? 0; })(), 1)), 1);
  assert.equal(RH.roll(SF, 'horse', DATA.species.horse, () => .5, 0), null);
});

test('a respawn may come in a coat (named for it); the boot fill never does; the population save keeps it', () => {
  const { p } = world(); const sp = (p as any).spawners as any[]; const horses = sp.filter(s => s.type === 'horse');
  assert.ok(horses.length > 0, 'horse spawners');
  for (const c of [...p.creatures]) if (c.type === 'horse') (p as any).remove(c);
  H.CHANCE = 1;
  try {
    for (const s of sp) s.next = s.type === 'horse' ? 0 : 1e12;
    p.spawnTick(true); const boot = [...p.creatures].filter(c => c.type === 'horse'); assert.ok(boot.length > 0); assert.ok(boot.every(c => !c.hue), 'the boot fill: ordinary coats');
    for (const c of boot) (p as any).remove(c);
    for (const s of sp) s.next = s.type === 'horse' ? 0 : 1e12;
    p.spawnTick(false); const re = [...p.creatures].filter(c => c.type === 'horse');
    assert.ok(re.length > 0 && re.every(c => RH.ok('horse', c.hue)), 'a respawn: every one coated at chance 1');
    assert.ok(p.stats.rareHues >= re.length);
    const c = re[0]; assert.equal(c.max, DATA.species.horse.hp, 'cosmetic: the numbers are the kind\'s');
    const saved = p.pack(); const row = (saved.rows as any[]).find(r => r[0] === c.id); assert.equal(row[13], c.hue);
    const { p: p2 } = world(); p2.clear(); const res = p2.unpack(saved, 0); assert.ok(res.restored > 0);
    const back = [...p2.creatures].find(o => o.id === c.id)!; assert.ok(back); assert.equal(back.hue, c.hue, 'read back in its coat');
    (saved.rows as any[]).find(r => r[0] === c.id)[13] = 'ember';
    const { p: p3 } = world(); p3.clear(); p3.unpack(saved, 0); assert.equal([...p3.creatures].find(o => o.id === c.id)!.hue, undefined, 'a coat it cannot wear is read as none');
  } finally { H.CHANCE = 0.001; }
});

test('tamed it keeps its coat: the row, the payload, the stables and a new session', () => {
  const { w, out, p } = world(); const s = spawner('horse'); let c: Creature | null = null, a: Actor | null = null;
  for (let k = 0; k < 40 && !a; k++) {
    const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !p.los(x, y, x + 1.5, y)) continue;
    c = p.spawnAt(s.key, x, y); a = join(w, 'Dorna', x + 1.5, y);
  }
  assert.ok(c && a); c!.hue = 'ghostly'; setSkill(a!, 'animaltaming', 120); setSkill(a!, 'animallore', 120); (w as any).crng = () => 0; (w as any).rng = () => 0;
  assert.equal(w.creaturePayload(c!).name, 'pale ghostly horse'); assert.equal((w.creaturePayload(c!) as any).hue, 'ghostly');
  assert.equal(w.pet(a!.characterId, { op: 'tame', nid: c!.nid }), null); ticks(w, SF.TAME.time + .3);
  assert.ok(c!.pet, 'tamed'); assert.equal(c!.pet!.hue, 'ghostly'); assert.equal(a!.pets![0].hue, 'ghostly');
  const tamed = out.find(m => m[0] === a && m[1] === 'combat' && m[2].ph === 'tamed'); assert.equal(tamed![2].hue, 'ghostly');
  const rows = JSON.parse(JSON.stringify(w.savedPets(a!)));
  assert.equal(cleanRows(SF, DATA.species, rows)[0].hue, 'ghostly', 'the saved row reads back');
  assert.equal(cleanRows(SF, DATA.species, [Object.assign({}, rows[0], { hue: 'ember' })])[0].hue, undefined);
  assert.equal(cleanStabled(SF, DATA.species, [Object.assign({}, rows[0], { st: 5 })])[0].hue, 'ghostly');
  // a new session: the pet comes back in its coat
  const { w: w2, p: p2 } = world(); const b = join(w2, 'Dorna', a!.s.x, a!.s.y, rows); w2.step();
  const pc = w2.livePets(b)[0]; assert.ok(pc); assert.equal(pc.hue, 'ghostly'); assert.equal(w2.creaturePayload(pc).name, 'pale ghostly horse'); assert.ok(p2);
  // riding: the rider's payload names the coat, and dismounting gives it back in it
  assert.equal(w2.pet('Dorna', { op: 'ride', nid: pc.nid }), null);
  assert.equal((w2.playerPayload(b) as any).rh, 'ghostly'); assert.equal(w2.rideRow(b)!.hue, 'ghostly');
  assert.equal(w2.pet('Dorna', { op: 'dismount' }), null); assert.equal(w2.livePets(b)[0].hue, 'ghostly');
});

test('the stables keep the coat: in, the counter view, out', () => {
  const { w, out } = world(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(o => /Rolf/.test(o.post.name))!; const pt = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const a = join(w, 'Dorna', pt.x, pt.y, [{ id: 'mon:boar:91', type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, hue: 'ember' }]);
  w.wallNow = () => 1_000_000_000; const it = SF.newItem('gold', 500); it.sid = 'sid-gold-rh'; SF.addItem(a.ch.pack, it);
  const pet = w.livePets(a)[0]; assert.equal(pet.hue, 'ember');
  assert.equal(w.counter('Dorna', { op: 'open', at: k.nid }), null); assert.match(last(out, a, 'counter').stable.pets[0].name, /ember red reed boar/);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: pet.nid }), null);
  assert.equal(a.stabled![0].hue, 'ember'); assert.match(last(out, a, 'counter').stable.rows[0].name, /ember red reed boar/);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: a.stabled![0].id }), null);
  assert.equal(w.livePets(a)[0].hue, 'ember'); assert.equal(a.pets![0].hue, 'ember');
});

test('the secure trade names the coat and the pet keeps it with its new master', () => {
  const { w, out } = world(); const o = spot();
  const a = join(w, 'Ann', o.x, o.y, [{ id: 'mon:boar:77', type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, hue: 'shadow' }]), b = join(w, 'Bo', o.x + 1, o.y, []);
  w.step(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a, 'trade').id; const c = w.livePets(a)[0];
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: c.nid }), null);
  assert.equal(last(out, b, 'trade').theirs.pets[0].name, 'shadow black reed boar');
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(out, a, 'trade').rev }), null);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: last(out, b, 'trade').rev }), null);
  assert.equal(w.livePets(b)[0], c); assert.equal(c.hue, 'shadow'); assert.equal(b.pets![0].hue, 'shadow');
});

test('a Game Master\'s event animal in a rare coat may be tamed, and then leaves the event', () => {
  const { w, p } = world(); const s = spawner('horse'); let at: { x: number; y: number } | null = null;
  for (let k = 0; k < 40 && !at; k++) { const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3; if (p.petStand(x, y) && COL.canStand(T.world, x + 1.5, y) && p.los(x, y, x + 1.5, y)) at = { x, y }; }
  assert.ok(at);
  const e = w.gmEvents.start('realm', 'Fair Day', { accountId: 'gm-acc', role: 'gm' }, 'ev1'); assert.ok(e.ok);
  assert.equal(w.hueFits('horse', 'gilded'), true); assert.equal(w.hueFits('horse', 'ember'), false); assert.equal(w.hueFits('orc', 'ghostly'), false);
  const g = w.gmEvents.spawn((e as any).v, { type: 'horse', count: 1, name: '', x: at!.x, y: at!.y, loot: false, gm: 'gm-acc', hue: 'gilded' }); assert.ok(g.ok);
  const c = (g as any).v.members[0] as Creature; assert.equal(c.hue, 'gilded');
  const plain = w.gmEvents.spawn((e as any).v, { type: 'horse', count: 1, name: '', x: at!.x, y: at!.y, loot: false, gm: 'gm-acc' }); assert.ok(plain.ok);
  const a = join(w, 'Dorna', c.s.x + 1.5, c.s.y); setSkill(a, 'animaltaming', 120); setSkill(a, 'animallore', 120); (w as any).crng = () => 0; (w as any).rng = () => 0;
  assert.match(String(w.pet('Dorna', { op: 'tame', nid: (plain as any).v.members[0].nid })), /cannot be tamed/, 'an ordinary event creature is never a pet');
  assert.equal(w.pet('Dorna', { op: 'tame', nid: c.nid }), null); ticks(w, SF.TAME.time + .3);
  assert.ok(c.pet); assert.equal(a.pets![0].hue, 'gilded');
  const stopped = w.gmEvents.stop('ev1'); assert.ok(stopped.ok); assert.equal((stopped as any).v.creatures, 1, 'only the untamed one is banished');
  assert.ok(w.livePets(a).includes(c), 'the prize stays with its tamer');
});
