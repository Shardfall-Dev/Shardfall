/* Pets that grow (src/skills.js SK.PET_GROW, docs/design/PET_TRAINING.md): the shared rules, and the world teaching a pet only in real
   fights with worthy wild creatures; what it learned is saved on its row and kept through restarts, stables, riding, spirits and trades. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { cleanRows, cleanStabled, loreReport } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const L = SF.SK.LOYALTY; const S = SF.SK.STABLE; const DAY = S.DAY;
let n = 0;
function tamer(name = 'Dorna') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  const led = new Ledger(); w.ledger = led; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, out, led, p: w.population('realm', false)!, tick: (ms: number) => { clock += ms; } };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown, ch = tamer(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const petNews = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'pet').map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
/* nobody softlocked: after the step the character can still walk */
function canMove(w: World, a: Actor) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x0 = a.s.x, y0 = a.s.y;
    for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: dx, y: dy, w: 1 }]); w.step(); }
    if (Math.hypot(a.s.x - x0, a.s.y - y0) > .3) return true;
  } return false;
}
/* every pet the world holds for the owner is unique by id and nid, and matches the owner's rows */
function petsConsistent(w: World, a: Actor) {
  const live = w.livePets(a); const ids = live.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicated pet ids'); assert.equal(new Set(live.map(c => c.nid)).size, live.length);
  assert.deepEqual(w.petRows(a)!.map(r => r.id).sort(), ids.slice().sort(), 'rows = live pets');
  const stabledIds = (a.stabled || []).map((r: any) => r.id);
  for (const id of stabledIds) assert.ok(!ids.includes(id), 'a stabled pet is not also live: ' + id);
  assert.equal(new Set([...ids, ...stabledIds]).size, ids.length + stabledIds.length);
}
/* a tamer who works in the wild (wild creatures cannot spawn on town ground) beside a spawner's post, and walks to Rolf's stable */
function townScene() {
  const sc = world(); const { w, p } = sc; w.placeKeepers('realm'); const k = keeper(w, /Rolf/); assert.ok(k, 'the stablemaster Rolf');
  const spot = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(spot);
  const sp0 = spawner('rat'); let W: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !W; r++) for (let dx = -r; dx <= r && !W; dx++) for (const dy of [-r, r]) { const x = sp0.x + dx, y = sp0.y + dy; let ok = true;
    for (let i = 0; i <= 10; i++) if (!p.stand(x + i * .6, y) || !p.los(x, y, x + i * .6, y)) ok = false; if (ok) { W = { x, y }; break; } }
  assert.ok(W, 'room in the wild');
  const a = join(w, 'Dorna', W!.x, W!.y); setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100); setSkill(a, 'veterinary', 80);
  for (const id of ['bandage', 'crook', 'meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese']) { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); for (const s of Object.keys(a.ch.equip || {})) if (a.ch.equip[s] && a.ch.equip[s].id === id) delete a.ch.equip[s]; }
  let slot = 0;
  const beast = (type: string, dx = 1.5): Creature => { const sp = spawner(type); assert.ok(sp, type);
    const x = W!.x + dx + (slot++ % 3) * .05, y = W!.y; const c = p.spawnAt(sp.key, x, y); assert.ok(c, 'a ' + type + ' at ' + x); return c!; };
  const goto = (x: number, y: number) => { a.s.x = x; a.s.y = y; ticks(w, .3); };
  const toStable = () => { goto(spot.x, spot.y); for (const c of w.livePets(a)) { c.s.x = spot.x - .8; c.s.y = spot.y; } ticks(w, .1); };
  const toWild = () => goto(W!.x, W!.y);
  return { ...sc, a, k, beast, toStable, toWild };
}


const G = SF.SK.PET_GROW;
/* the rules' objects come from another realm (the game's own script): compare them as plain data */
const same = (x: unknown, y: unknown, m?: string) => assert.deepEqual(JSON.parse(JSON.stringify(x ?? null)), JSON.parse(JSON.stringify(y ?? null)), m);
const SPC = DATA.species; const PET_CD = 10.5;
/* a creature of `type` beside the pet (wild ground near the owner) */
function foeBeside(p: any, c: Creature, type: string): Creature {
  const s = spawner(type); assert.ok(s, type);
  for (let k = 0; k < 40; k++) { const x = c.s.x + 1 + (k % 5) * .4, y = c.s.y + Math.floor(k / 5) * .4; if (p.stand(x, y)) { const f = p.spawnAt(s.key, x, y); if (f) return f; } }
  throw new Error('no room for a ' + type);
}

test('the shared rules: limits from the species (+20 %, half until bonded), whole numbers read back, a grown species, worthy foes', () => {
  const boar = SPC.boar, cap = SF.SK.growCaps(boar, true), half = SF.SK.growCaps(boar, false);
  same(cap, { a: Math.floor(boar.atk! * 2), d: Math.floor(boar.def! * 2), t: 200, h: Math.floor(boar.hp * .2) }, 'tenths: 20 % of attack and defence, 20 % blows, 20 % health');
  same(half, { a: Math.floor(boar.atk!), d: Math.floor(boar.def!), t: 100, h: Math.floor(boar.hp * .1) }, 'half that before it bonds');
  same(SF.SK.growClean({ a: 12.7, d: -3, t: 'x', h: 9999, z: 5 }, boar), { a: 12, h: cap.h }, 'bad values dropped, capped at the bonded limit');
  assert.equal(SF.SK.growClean(null, boar), null); assert.equal(SF.SK.growClean({}, boar), null); assert.equal(SF.SK.growClean('a', boar), null);
  const g = SF.SK.petGrown(boar, { a: 50, d: 20, t: 100, h: 5 });
  assert.equal(g.atk, boar.atk! + 5); assert.equal(g.def, boar.def! + 2); assert.equal(g.hp, boar.hp + 5);
  same(g.dmg, [Math.round(boar.dmg![0] * 1.1), Math.round(boar.dmg![1] * 1.1)]); assert.equal(g.n, boar.n, 'still a boar');
  assert.equal(SF.SK.petGrown(boar, null), boar);
  const full = SF.SK.petGrown(SPC.dire_wolf, SF.SK.growCaps(SPC.dire_wolf, true));
  assert.ok(full.atk <= SPC.dire_wolf.atk! * 1.2 + 1e-9 && full.hp <= SPC.dire_wolf.hp * 1.2 && full.dmg[1] <= Math.round(SPC.dire_wolf.dmg![1] * 1.2), 'never more than 20 % over the species');
  assert.ok(SF.SK.growWorthy(SPC.boar, SPC.deer), 'a deer (30) is worth a boar (40)'); assert.ok(!SF.SK.growWorthy(SPC.boar, SPC.rat), 'a rat (15) is not');
  assert.ok(!SF.SK.growWorthy(SPC.dire_wolf, SPC.deer), 'a deer is not worth a dire wolf');
});

test('the shared rules: one chance per line a minute, falling chance, nothing past the limit', () => {
  const d = SPC.boar, pet: any = { bonded: false }; const yes = () => 0, no = () => .99;
  assert.equal(SF.SK.growTry(pet, d, 'a', 0, no), 0, 'a failed roll teaches nothing'); assert.equal(pet.gr, undefined);
  assert.equal(SF.SK.growTry(pet, d, 'a', 0, yes), G.step.a); assert.equal(pet.gr.a, 1);
  assert.equal(SF.SK.growTry(pet, d, 'a', 30, yes), 0, 'not again within the minute'); assert.equal(SF.SK.growTry(pet, d, 'd', 30, yes), 1, 'another line may');
  assert.equal(SF.SK.growTry(pet, d, 'a', 60, yes), 1, 'a minute later'); assert.equal(SF.SK.growTry(pet, d, 't', 60, yes), 2, 'tactics two tenths of a percent');
  assert.equal(SF.SK.growTry(pet, d, 'x', 60, yes), 0, 'no such line');
  pet.gr.a = SF.SK.growCaps(d, false).a; assert.equal(SF.SK.growTry(pet, d, 'a', 999, yes), 0, 'an unbonded pet stops at half');
  pet.bonded = true; assert.equal(SF.SK.growTry(pet, d, 'a', 999, yes), 1, 'a bonded one learns on');
  pet.gr.a = SF.SK.growCaps(d, true).a; assert.equal(SF.SK.growTry(pet, d, 'a', 9999, yes), 0, 'never past the bonded limit');
  /* the chance falls as it nears the limit, never below the floor; toughness is rarer */
  const at = (cur: number, line = 'a') => { let hit = 0; const p2: any = { bonded: true, gr: { a: cur, h: cur } };
    for (let i = 0; i < 1000; i++) { p2.grAt = {}; const v = (i + .5) / 1000; p2.gr = { a: cur, h: cur }; if (SF.SK.growTry(p2, d, line, 0, () => v)) hit++; } return hit / 1000; };
  assert.ok(Math.abs(at(0) - G.chance) < .01); assert.ok(at(Math.floor(SF.SK.growCaps(d, true).a * .9)) < G.chance / 3); assert.ok(Math.abs(at(SF.SK.growCaps(d, true).a - 1) - G.floor) < .01);
  assert.ok(Math.abs(at(0, 'h') - G.chance * G.hpChance) < .01);
  assert.match(SF.SK.growWords(null, d, false, true), /untrained/);
  assert.match(SF.SK.growWords({ a: 15, t: 4, h: 2 }, d, false, true), /fighting \+1\.5, defence \+0\.0, tactics \+0\.4%, toughness \+2 .*no further than half/);
  assert.match(SF.SK.growWords({ a: 15 }, d, true, false), /fighting \+2,/); assert.doesNotMatch(SF.SK.growWords({ a: 15 }, d, true, false), /half/);
});

test('a pet learns from fighting a worthy wild creature, not from a weak one; it is saved and comes back grown', () => {
  const { w, out, a, beast, p } = townScene();
  const boar = beast('boar'); checks(true, () => { w.pet('Dorna', { op: 'tame', nid: boar.nid }); ticks(w, SF.TAME.time + .2); }); assert.ok(boar.pet, 'tamed');
  const now = () => (w as any).now as number;
  /* a rat is beneath it: nothing learned however long they fight */
  const rat = foeBeside(p, boar, 'rat'); boar.hp = boar.max; fixRng(w, 0);
  for (let i = 0; i < 8; i++) { (w as any).petHits(boar, rat); (w as any).creatureHitsPet(rat, boar); }
  assert.equal(boar.pet!.gr, undefined, 'a rat teaches a boar nothing');
  /* a deer is worthy: its swing, its blow, the pet's swing and blow each teach their line */
  const deer = foeBeside(p, boar, 'deer'); deer.hp = 9999; deer.max = 9999; boar.hp = boar.max;
  fixRng(w, .001); (w as any).petHits(boar, deer); (w as any).creatureHitsPet(deer, boar);
  assert.ok(boar.pet!.gr!.a! >= 1 && boar.pet!.gr!.t! >= 1 && boar.pet!.gr!.d! >= 1, JSON.stringify(boar.pet!.gr));
  const grew = petNews(out, a).filter(o => o.ph === 'grew'); assert.ok(grew.length >= 3); assert.match(grew[0].msg, /grows more skilled at fighting/);
  /* once a minute per line */
  const a0 = boar.pet!.gr!.a!; (w as any).petHits(boar, deer); assert.equal(boar.pet!.gr!.a, a0, 'not again so soon');
  /* a long fight: many minutes of the world */
  const max0 = boar.max;
  for (let m = 0; m < 400; m++) { (w as any).tick += Math.ceil(G.cd / MV.STEP); boar.hp = boar.max; deer.hp = 9999; (w as any).petHits(boar, deer); (w as any).creatureHitsPet(deer, boar); }
  const half = SF.SK.growCaps(SPC.boar, false);
  same(boar.pet!.gr, half, 'an unbonded pet reaches half its limit and stops');
  assert.equal(boar.max, SPC.boar.hp + half.h);
  /* its blows are those of the grown species */
  const dv = (w as any).dv(boar); assert.equal(dv.atk, SPC.boar.atk! + half.a / 10); assert.equal(dv.hp, SPC.boar.hp + half.h);
  /* Animal Lore tells of it */
  const lr = loreReport(SF, 'boar', boar.d, boar.hp, boar.max, 100, 10, boar.pet!); assert.match(lr.grow!, /fighting \+4\.0.*\d+% of what it can learn.*until it bonds/);
  /* saved with the character and read back: it comes back grown, with its health */
  const rows = JSON.parse(JSON.stringify(w.savedPets(a))); same(rows[0].gr, half);
  const back = cleanRows(SF, SPC, rows); same(back[0].gr, half);
  const x = a.s.x, y = a.s.y; w.remove('Dorna'); const b = join(w, 'Dorna', x, y, rows, a.ch);
  const pb = w.livePets(b)[0]; assert.ok(pb); same(pb.pet!.gr, half); assert.equal(pb.max, SPC.boar.hp + half.h); assert.equal(pb.hp, rows[0].hp, 'and the health it was saved with');
});

test('only real fights teach: never another pet or a practice creature; growth survives stables, a restart and death as a spirit', () => {
  const { w, out, a, beast, p, k, toStable } = townScene();
  const boar = beast('boar'); checks(true, () => { w.pet('Dorna', { op: 'tame', nid: boar.nid }); ticks(w, SF.TAME.time + .2); }); ticks(w, PET_CD);
  const deer = beast('deer', 2.5); deer.held = (p as any).now + 60; checks(true, () => { w.pet('Dorna', { op: 'tame', nid: deer.nid }); ticks(w, SF.TAME.time + .2); });
  assert.ok(boar.pet && deer.pet); fixRng(w, .001);
  (w as any).petHits(boar, deer); (w as any).creatureHitsPet(deer, boar); assert.equal(boar.pet!.gr, undefined, 'a pet sparring with another pet learns nothing');
  const wild = foeBeside(p, boar, 'deer'); wild.practice = { owner: 'Dorna', key: 'x', soft: [1, 2], name: 'drill' } as any;
  (w as any).petHits(boar, wild); assert.equal(boar.pet!.gr, undefined, 'nor from a practice creature');
  wild.practice = undefined; (w as any).petHits(boar, wild); assert.equal(boar.pet!.gr!.a, 1, 'a wild deer teaches');
  assert.equal(petNews(out, a).filter(o => o.ph === 'grew').length, 1 + (boar.pet!.gr!.t ? 1 : 0));
  /* bonded: it carries on past half; through a stable and back */
  boar.pet!.bonded = true; boar.pet!.gr = { a: 70, d: 70, t: 150, h: 9 }; boar.max = SPC.boar.hp + 9; boar.hp = boar.max;
  const want = { a: 70, d: 70, t: 150, h: 9 };
  setGold(a.ch.pack, 500); toStable(); w.pet('Dorna', { op: 'release', nid: deer.nid });
  assert.equal(w.counter('Dorna', { op: 'open', at: k.nid }), null);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: boar.nid }), null); same(a.stabled![0].gr, want, 'the stable keeps it');
  const st = cleanStabled(SF, SPC, JSON.parse(JSON.stringify(w.savedPets(a)))); same(st[0].gr, want);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: a.stabled![0].id }), null);
  const out1 = w.livePets(a).find(c => c.type === 'boar')!; same(out1.pet!.gr, want); assert.equal(out1.max, SPC.boar.hp + 9, 'its toughness too');
  assert.match(String(SF.SK.growWords(out1.pet!.gr, SPC.boar, true, true)), /fighting \+7\.0/);
  /* it dies bonded: the spirit row keeps it and the revived pet has it */
  (w as any).petHurt(out1, 9999, null); const ghost = a.pets!.find(r => r.gh === 1)!; same(ghost.gr, want);
  setSkill(a, 'veterinary', 100); setSkill(a, 'animallore', 100); give(a, 'bandage', 1);
  fixRng(w, .01); checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, SF.SK.BOND.time + .3); });
  const rv = w.livePets(a).find(c => c.type === 'boar')!; assert.ok(rv, 'revived'); same(rv.pet!.gr, want); assert.equal(rv.max, SPC.boar.hp + 9);
  petsConsistent(w, a);
});
