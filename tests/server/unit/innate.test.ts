/* MP-05-02b — the weapons' innate numbers online (Weapon System V1.1, SF.WEAPONS[id].inn): the server applies them as
   game.js fighter / swingAt / applyBlow do offline. Docs: docs/server/WEAPON_PROCS.md "Innate numbers". */
import test from 'node:test';
import assert from 'node:assert/strict';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { playerSwing, creatureBlow, riposteRoll, swingDelay, playerFighter, type SwingCtx } from '../../../server/src/world/combat';
import { World, type Actor } from '../../../server/src/world/world';
import path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const PROC = SF.PROC;
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
const armed = (id: string, skill = 1000, extra: any = {}) => { const ch = fighter(); ch.equip.weapon = SF.newItem(id, 1, { cond: 100, maxc: 100, ...extra }); ch.skills[SF.WEAPONS[id].skill].v = skill; ch.skills.tactics.v = 1000; ch.skills.anatomy.v = 1000; return ch; };
const lcg = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = fighter()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const combat = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const clone = (x: any) => JSON.parse(JSON.stringify(x));
/* n swings of one character at one species on one seeded stream: [hits, total damage before the ward and armour (av), total dealt] */
function swings(ch: any, type: string, n: number, seed: number, ix?: SwingCtx) {
  const rng = lcg(seed), d = DATA.species[type]; let hits = 0, av = 0, dmg = 0;
  for (let i = 0; i < n; i++) { const r = playerSwing(SF, clone(ch), d, 0, rng, i * 100, 'x', undefined, ix); if (r.hit) { hits++; av += r.av!; dmg += r.dmg; } }
  return { hits, av, dmg };
}
/* the same weapon with one innate number taken away for the duration of fn (SF.WEAPONS is the shared registry) */
function without<T>(id: string, key: string, fn: () => T): T { const inn = SF.WEAPONS[id].inn, v = inn[key]; delete inn[key]; try { return fn(); } finally { inn[key] = v; } }

test('the exported population marks the game’s animals (the skinning knife’s beasts), and nothing else', () => {
  for (const t of ['boar', 'rat', 'dire_wolf', 'deer', 'hare', 'bear']) if (DATA.species[t]) assert.equal(DATA.species[t].cls, 'animal', t);
  for (const t of ['orc', 'troll', 'lizardman', 'smuggler']) if (DATA.species[t]) assert.equal(DATA.species[t].cls, undefined, t);
});

test('+attack and +defence skill: the broadsword hits and defends better, the scepter defends better', () => {
  const bs = playerFighter(SF, armed('broadsword', 600)), ls = playerFighter(SF, armed('sword', 600));
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  assert.ok(near(bs.atk - ls.atk, 5)); assert.ok(near(bs.def - ls.def, 5));
  const sc = playerFighter(SF, armed('scepter', 600)), mc = playerFighter(SF, armed('mace', 600));
  assert.ok(near(sc.def - mc.def, 5)); assert.ok(near(sc.atk, mc.atk));
  const r = playerSwing(SF, armed('broadsword', 600), DATA.species.troll, 0, () => .99, 0, 'x');
  assert.equal(r.chance, SF.hitChance(bs.atk, DATA.species.troll.def || 30), 'the hit chance reads the +5');
  const blow = creatureBlow(SF, DATA.species.orc, armed('scepter', 600), () => .99, 0, 'x');
  assert.equal(blow.chance, SF.hitChance(DATA.species.orc.atk || 40, sc.def), 'the creature’s chance reads the scepter’s +5 defence');
});

test('point blank and the moving cut change the hit chance; the katana and the bow’s aim are the world’s', () => {
  const d = DATA.species.troll, ch = armed('pike', 600), base = playerSwing(SF, clone(ch), d, 0, () => .99, 0, 'x', undefined, { dist: 2 }).chance;
  const close = playerSwing(SF, clone(ch), d, 0, () => .99, 0, 'x', undefined, { dist: .5 }).chance;
  assert.ok(Math.abs(close - base * SF.POINT_BLANK.mul) < 1e-9, 'a pike at 0.5 m: × ' + SF.POINT_BLANK.mul);
  const bow = armed('compositebow', 600); assert.ok(playerSwing(SF, clone(bow), d, 0, () => .99, 0, 'x', undefined, { dist: 1.5 }).chance < playerSwing(SF, clone(bow), d, 0, () => .99, 0, 'x', undefined, { dist: 5 }).chance, 'a bow at point blank');
  const sword = armed('broadsword', 600); assert.equal(playerSwing(SF, clone(sword), d, 0, () => .99, 0, 'x', undefined, { dist: .3 }).chance, playerSwing(SF, clone(sword), d, 0, () => .99, 0, 'x', undefined, { dist: 1 }).chance, 'a short blade has no point-blank penalty');
  const sc = armed('scimitar', 600), still = playerSwing(SF, clone(sc), d, 0, () => .99, 0, 'x', undefined, { moving: false }).chance;
  assert.ok(Math.abs(playerSwing(SF, clone(sc), d, 0, () => .99, 0, 'x', undefined, { moving: true }).chance - Math.min(1, still + .1)) < 1e-9, 'the scimitar +10 % on the move');
});

test('damage: the uniform range, the mace’s reliable roll, the metal’s bonus points', () => {
  // the mace averages two rolls: the same mean, a narrower spread
  const spread = (fn: () => number[]) => { const v = fn(), m = v.reduce((a, b) => a + b, 0) / v.length; return v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length; };
  const rolls = () => { const rng = lcg(11), out: number[] = []; for (let i = 0; i < 4000; i++) { const r = playerSwing(SF, armed('mace'), DATA.species.boar, 0, rng, i * 100, 'x'); if (r.hit) out.push(r.av!); } return out; };
  const rel = spread(rolls), plain = without('mace', 'reliable', () => spread(rolls));
  assert.ok(rel < plain * .75, `reliable spread ${rel.toFixed(1)} < plain ${plain.toFixed(1)}`);
  // a valorite blade adds SF.MAT_DMG.valorite (a share of the roll, Weapon Balance v2) to every roll
  const iron = swings(armed('broadsword'), 'boar', 3000, 4), val = swings(armed('broadsword', 1000, { material: 'valorite' }), 'boar', 3000, 4), q = (val.av / val.hits) / (iron.av / iron.hits);
  assert.equal(iron.hits, val.hits); assert.ok(Math.abs(q - (1 + SF.MAT_DMG.valorite)) < .02, 'valorite hits harder by its share: ×' + q.toFixed(3));
  // and the counterattack carries it too
  const rv = riposteRoll(SF, armed('sword', 1000, { material: 'valorite' }), 1, PROC.newCd(), 0, () => 0), ri = riposteRoll(SF, armed('sword'), 1, PROC.newCd(), 0, () => 0);
  assert.ok(rv > ri, 'a valorite riposte is stronger');
});

test('the light, wounded, opening and beast bonuses, and innate armour penetration', () => {
  const opening = { opening: () => true }, none = { opening: () => false };
  const halberd = swings(armed('glaive'), 'troll', 2000, 6, opening).av / swings(armed('glaive'), 'troll', 2000, 6, none).av;
  assert.ok(Math.abs(halberd - 1.2) < 1e-6, 'the halberd’s opening +20 %: ' + halberd);
  const exe = swings(armed('executionersaxe'), 'troll', 2000, 6, { hpFrac: .2 }).av / swings(armed('executionersaxe'), 'troll', 2000, 6, { hpFrac: .9 }).av;
  assert.ok(Math.abs(exe - 1.15) < 1e-6, 'the executioner’s axe +15 % on the wounded: ' + exe);
  const knife = swings(armed('knife'), 'boar', 2000, 6, { beast: true }).av / swings(armed('knife'), 'boar', 2000, 6, { beast: false }).av;
  assert.ok(Math.abs(knife - 1.25) < 1e-6, 'the skinning knife +25 % on beasts (Weapon Balance v2): ' + knife);
  const cleaver = swings(armed('cleaver'), 'troll', 2000, 6).av / without('cleaver', 'light', () => swings(armed('cleaver'), 'troll', 2000, 6).av);
  assert.ok(Math.abs(cleaver - 1) < 1e-6, 'the cleaver’s light-armour edge is for worn cloth and leather, not a creature’s hide (Weapon Balance v2): ' + cleaver);
  // armour penetration: the war hammer's blows lose less to a troll's hide
  const pen = swings(armed('hammer'), 'troll', 3000, 8), flat = without('hammer', 'arPen', () => swings(armed('hammer'), 'troll', 3000, 8));
  assert.equal(pen.av, flat.av); assert.ok(pen.dmg > flat.dmg, `penetrating ${pen.dmg} > ${flat.dmg}`);
  // all together stay inside SF.TYPE_MUL_CAP
  const all = swings(armed('knife'), 'boar', 500, 6, { beast: true, hpFrac: .1, opening: () => true }).av / swings(armed('knife'), 'boar', 500, 6).av;
  assert.ok(all <= SF.TYPE_MUL_CAP[1] + 1e-9);
});

test('the swing timer is Weapon System V1.1’s: the weapon’s own interval, Dexterity and the stamina share', () => {
  const ch = armed('repeatingcrossbow'), mx = SF.maxStam(ch), dex = ch.dex + (ch.eqDex || 0);
  assert.equal(swingDelay(SF, ch, mx), SF.swingDelay(mx, SF.WEAPONS.repeatingcrossbow, dex, mx));
  assert.ok(swingDelay(SF, ch, mx) < swingDelay(SF, armed('heavycrossbow'), mx), 'the repeating crossbow is faster');
  assert.ok(swingDelay(SF, ch, mx / 4) > swingDelay(SF, ch, mx), 'tired swings are slower');
});

test('in the world: stamina per swing, the katana’s miss recovery, the short bow’s aim and the wide arc', () => {
  const { w, out } = world(12); const o = openPatch(12);
  // a war hammer costs 3 stamina a swing
  const a = join(w, 'Heavy', o.x, o.y, armed('hammer')); const p = pop(w); p.clear(); const t = p.spawnAt(keyOf('troll'), o.x + 1, o.y)!; t.hp = t.max = 1e6; t.rootUntil = 1e12;
  assert.equal(w.target('Heavy', t.nid), null);
  let swung = false; for (let i = 0; i < 200 && !swung; i++) { const st = a.s.stam; w.step(); a.hp = SF.maxHp(a.ch); if (combat(out, a).some(e => e.a === a.nid && (e.k === 'hit' || e.k === 'miss'))) { swung = true; assert.ok(st - a.s.stam > SF.WEAPONS.hammer.stam - .5, `the swing cost stamina: ${st} → ${a.s.stam}`); } }
  assert.ok(swung && SF.WEAPONS.hammer.stam === 3);
  // the katana: after a miss the next swing is ready 15 % sooner
  w.remove('Heavy'); out.length = 0;
  const k = join(w, 'Quick', o.x, o.y, armed('katana')); (w as any).crng = () => .999;   // every swing misses
  assert.equal(w.target('Quick', t.nid), null);
  let missed = false; for (let i = 0; i < 200 && !missed; i++) { const iv = swingDelay(SF, k.ch, k.s.stam, k.ctx.stamMax); w.step(); k.hp = SF.maxHp(k.ch); if (combat(out, k).some(e => e.a === k.nid && e.k === 'miss')) { missed = true; assert.ok(Math.abs(k.sw.t - (w.now - iv * .15)) < MV.STEP + 1e-9, 'the timer starts 15 % early'); } }
  assert.ok(missed);
  w.remove('Quick'); out.length = 0; (w as any).crng = lcg(3);
  // the short bow aims in 0.35 s: 0.4 s after a step it looses, a composite bow (0.5 s) still waits
  for (const [id, shoots] of [['shortbow', true], ['compositebow', false]] as [string, boolean][]) {
    const b = join(w, 'Bow' + id, o.x - 4, o.y, armed(id)); b.ch.pack.items.push(SF.newItem('arrow', 5)); w.inventoryChanged(b, false);
    assert.equal(w.target('Bow' + id, t.nid), null); b.movedAt = w.now - .4 + MV.STEP; out.length = 0; w.step();
    assert.equal(combat(out, b).some(e => e.k === 'shot' && e.a === b.nid), shoots, id); w.remove('Bow' + id);
  }
  // the scythe's wide arc: a blow that draws blood also strikes one more foe fighting you, never a bystander
  out.length = 0; const s = join(w, 'Reaper', o.x, o.y, armed('scythe'));
  const foe = p.spawnAt(keyOf('orc'), o.x + 1.2, o.y + .8)!, by = p.spawnAt(keyOf('orc'), o.x + 1.2, o.y - .8)!;   // a troll's hide would soak a 15 % share
  for (const c of [foe, by]) { c.hp = c.max = 1e6; c.rootUntil = 1e12; }
  assert.equal(w.target('Reaper', t.nid), null);
  let arc: any = null; for (let i = 0; i < 3000 && !arc; i++) { foe.target = s.nid; by.target = 0; w.step(); s.hp = SF.maxHp(s.ch); arc = combat(out, s).find(e => e.k === 'wound' && e.why === 'arc'); }
  assert.ok(arc, 'the arc struck'); assert.equal(arc.t, foe.nid, 'the foe fighting you'); assert.equal(by.hp, by.max, 'not the bystander');
});
