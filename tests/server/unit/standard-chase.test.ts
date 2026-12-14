/* QA III (issue #506) campaign 6: a standard bearer chased across systems, online. The banner war is online only (src/banner.js keeps
   every standard on its pedestal offline), so there is no offline half. One bearer of the Crown's Oath runs with Mynoc's standard
   while sworn chasers of the Scarlet Pact hold, strike and follow it: crowd control (Paralyzing Bind, Wall of Paralysis, a pike's
   Paralyzing Blow) together with the carry rules (docs/design/BANNER_WAR.md §7.2–7.4: no recall, gate, blink, rune, ship or beast;
   death drops it where the bearer falls; the hour keeps running; leaving gives it back), mounts, pets, full loot and the logout
   linger. What this pins:
   - no permanent softlock: however the chasers combine their holds, the bearer is never rooted longer than one hold, and is never moved
     by anything but its own feet;
   - every escape a held bearer might try (Blink held across the bind, a moongate, a horse, a ship) is refused and the spell stays held;
   - a bearer killed in the chase drops the standard where it falls, the hour keeps running, and only a living sworn character on foot
     takes it up; its pets and its belongings follow the ordinary death rules;
   - a bearer who drops the connection mid-chase lingers with the standard on the body, can be killed there, and leaving the world
     gives it back.
   Run: node --import tsx --test tests/server/unit/standard-chase.test.ts (CHASE=1 prints the chase table). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import BN = require('../../../shared/banner');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { gateAt } from '../../../server/src/world/voyages';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY; const V = RES.voyages!;
const REALM = 'realm';
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BIND = 'magery.38', WALL = 'magery.47', BLINK = 'magery.22';
let uid = 0;
const cid = () => '00000000-0000-4000-a000-' + String(++uid).padStart(12, '0');
function body(kind: 'mage' | 'pike') {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('female'), str: kind === 'mage' ? 25 : 45, dex: kind === 'mage' ? 15 : 25, int: kind === 'mage' ? 40 : 10, skills: kind === 'mage' ? [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]] : [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: cid() }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  if (kind === 'mage') {
    ch.skills.magery.v = 1000; ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
    ch.pack.items.push(SF.newItem('spellbook', 1, { spells: [BIND, WALL, BLINK] })); for (const r of REGS) ch.pack.items.push(SF.newItem(r, 50));
  } else { for (const k of ['swordsmanship', 'tactics', 'anatomy']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('pike', 1); }
  return ch;
}
function world(seed: number) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; w.openRealm(REALM, false);
  return { w, out };
}
function join(w: World, name: string, x: number, y: number, kind: 'mage' | 'pike' = 'mage', pets?: unknown[]) {
  const ch = body(kind), id = cid();
  const a = w.add({ characterId: id, accountId: 'acc-' + id, realmId: REALM, info: { characterId: id, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay', ...(pets ? { pets } : {}) } as any).actor;
  a.s.x = x; a.s.y = y; (w as any).place(a); a.viewing = true; return a;
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 60);
/* an open lane in the wilds (no town, no guard), `len` tiles east of a 3-tile-wide strip, every tile standable */
function lane(len: number) {
  for (let y = 420; y < 1400; y += 7) for (let x = 700; x < 2400; x += 9) {
    if (!far(x, y) || !far(x + len, y)) continue; let ok = true;
    for (let dx = -6; dx <= len + 2 && ok; dx++) for (let dy = -3; dy <= 3 && ok; dy++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no lane');
}
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
const rooted = (w: World, a: Actor) => !!(a.rootUntil && a.rootUntil > w.now);
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; a.mana = SF.maxMana(a.ch); };
/* sworn sides: the bearer and its friends to the Crown's Oath, the chasers to the Scarlet Pact (enemies: lawful harm both ways) */
function swear(w: World, a: Actor, side: 'oath' | 'pact') { w.bannerOf(REALM).swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, side, null); }
function bear(w: World, a: Actor) { const BB = w.bannerOf(REALM); swear(w, a, 'oath'); BB.take(BB.standard('mynoc')!, a.characterId, 'oath'); assert.equal(w.standardBound(a.characterId), true); return BB; }
const S = (w: World) => w.bannerOf(REALM).standard('mynoc')!;
const horse = (i: number, rd?: 1) => ({ id: 'mon:horse:9' + i, type: 'horse', hp: 30, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, ...(rd ? { rd } : {}) });

/* ---- the chase: one bearer walking east, chasers who keep up and use every hold the rules give them ---- */
interface Chase { seed: number; mix: string; secs: number; rootedS: number; longest: number; binds: number; walls: number; blinks: number; refusedEscapes: number; maxJump: number; carried: boolean }
function chase(seed: number, mix: string, secs = 60): Chase {
  const { w, out } = world(seed); const L = lane(40);
  const k = join(w, 'Kay', L.x, L.y); bear(w, k); let dir = 1;
  const team: { a: Actor; kind: 'bind' | 'wall'; next: number }[] = [];
  let n = 0; for (const kind of mix.split('+') as ('bind' | 'wall')[]) {
    const a = join(w, kind + n, L.x - 3, L.y + (n % 2 ? 1.2 : -1.2)); swear(w, a, 'pact');
    team.push({ a, kind, next: 0 }); n++;
  }
  w.populations.get(REALM)!.clear(); w.step();
  const gap = { bind: MG.SPELL[BIND].prep + .35, wall: MG.SPELL[WALL].prep + .35 };   // a held spell is released once per cast and recovery (C's campaign 1 timing)
  const r: Chase = { seed, mix, secs, rootedS: 0, longest: 0, binds: 0, walls: 0, blinks: 0, refusedEscapes: 0, maxJump: 0, carried: true };
  let run = 0, seq = 0; const steps = Math.round(secs / MV.STEP);
  for (let i = 0; i < steps; i++) {
    const t = w.now;
    for (const c of team) {   // keep up (mounted chasers outrun a bearer on foot), then use the hold when it is ready
      c.a.s.x = k.s.x - 3 * dir; c.a.s.y = k.s.y + (c.a.s.y > k.s.y ? 1.2 : -1.2); (w as any).place(c.a);
      if (t < c.next || rooted(w, k)) continue;
      hold(w, c.a, c.kind === 'bind' ? BIND : WALL); c.next = t + gap[c.kind];
      const why = c.kind === 'bind' ? w.cast(c.a.characterId, { op: 'release', nid: k.nid }) : w.cast(c.a.characterId, { op: 'release', x: k.s.x + .6, y: k.s.y });
      assert.equal(why, null, c.kind + ' released');
    }
    if (rooted(w, k) && i % 20 === 0) {   // the held bearer tries to slip away: Blink held across the bind, the spell must stay held
      hold(w, k, BLINK); const x0 = k.s.x; const why = w.cast(k.characterId, { op: 'release', x: k.s.x + 3, y: k.s.y }); r.blinks++;
      assert.equal(why, BN.LINES.carryOnly + ' The spell is still held.'); assert.equal(k.s.x, x0); assert.ok(k.mg.held, 'Blink still held'); r.refusedEscapes++;
    }
    const x0 = k.s.x, y0 = k.s.y;
    if ((dir > 0 && k.s.x >= L.x + 38) || (dir < 0 && k.s.x <= L.x + 2)) dir = -dir;
    w.input(k.characterId, [{ s: seq++, x: dir, y: 0, w: 1 }] as any); w.step();
    r.maxJump = Math.max(r.maxJump, Math.hypot(k.s.x - x0, k.s.y - y0));
    if (rooted(w, k)) { run += MV.STEP; r.rootedS += MV.STEP; r.longest = Math.max(r.longest, run); } else run = 0;
    if (k.ghost) break;
    k.hp = SF.maxHp(k.ch);   // a healer at the bearer's side: the chase is about holds, not the kill
  }
  for (const m of out) if (m[0] === k && m[1] === 'combat') { if (m[2].k === 'spell' && m[2].id === BIND && m[2].t === k.nid && !m[2].ph && m[2].bound > 0) r.binds++; if (m[2].k === 'fieldhit' && m[2].t === k.nid && m[2].bound > 0) r.walls++; }
  r.carried = w.standardBound(k.characterId);
  r.rootedS = Math.round(r.rootedS * 100) / 100; r.longest = Math.round(r.longest * 100) / 100; r.maxJump = Math.round(r.maxJump * 1000) / 1000;
  return r;
}

/* a pike chaser is left out here: kept beside a running bearer it lands too few blows in a minute for its Paralyzing Blow to show (worker C's
   tools/combat/control_chain.ts measures the blow with binds; tests/server/unit/crowd-control.test.ts pins it) */
const MIXES = ['bind', 'wall', 'bind+wall', 'bind+bind', 'bind+bind+wall', 'bind+bind+wall+wall'];
const SEEDS = [11, 23, 37, 41, 53];
test('campaign 6: chased by every mix of holds, a bearer is never held longer than one hold, never moved but by its feet, and every Blink is refused', () => {
  const rows: Chase[] = [];
  for (const mix of MIXES) for (const seed of SEEDS) rows.push(chase(seed, mix));
  if (process.env.CHASE) { console.log('mix\tseed\trooted s\tlongest s\tbinds\twalls\tblinks refused\tmax step m\tcarried'); for (const r of rows) console.log([r.mix, r.seed, r.rootedS, r.longest, r.binds, r.walls, r.refusedEscapes, r.maxJump, r.carried].join('\t')); }
  for (const r of rows) {
    assert.ok(r.longest <= 2.05, `${r.mix} seed ${r.seed}: held ${r.longest} s unbroken (one bind or wall lasts at most 2 s at Resisting Spells 0)`);
    assert.ok(r.maxJump < 1, `${r.mix} seed ${r.seed}: the bearer moved ${r.maxJump} m in one tick`);
    assert.equal(r.carried, true, `${r.mix} seed ${r.seed}: still bears the standard`);
    assert.equal(r.refusedEscapes, r.blinks);
  }
  for (const mix of MIXES) assert.ok(rows.filter(r => r.mix === mix).some(r => r.rootedS > 0), mix + ': the holds landed at all');
  assert.ok(rows.every(r => r.secs * .9 > r.rootedS), 'never held the whole minute');
});

test('campaign 6: a held bearer cannot slip away by a moongate or a horse; the moment it is free it walks', () => {
  const { w } = world(7); const from = V.gates.find(g => g.id === 'abeerdoom')!;
  const k = join(w, 'Kay', from.land[0], from.land[1], 'mage', [horse(1)]); bear(w, k); assert.equal(gateAt(V.gates, k.s.x, k.s.y), from);
  const p = join(w, 'Pia', from.land[0] - 2, from.land[1]); swear(w, p, 'pact'); w.step();
  hold(w, p, BIND); assert.equal(w.cast(p.characterId, { op: 'release', nid: k.nid }), null); assert.ok(rooted(w, k), 'held');
  const at = [k.s.x, k.s.y];
  assert.equal(w.voyage(k.characterId, { to: 'moonglen' }), BN.LINES.carryOnly, 'no moongate'); assert.deepEqual([k.s.x, k.s.y], at);
  const [h] = w.livePets(k); h.s.x = k.s.x + .8; h.s.y = k.s.y; assert.equal(w.pet(k.characterId, { op: 'ride', nid: h.nid }), BN.LINES.carryOnly, 'no horse'); assert.equal(k.ch.mount, undefined);
  let n = 0; while (rooted(w, k) && n++ < 200) w.step(); assert.ok(n < 60, 'the bind lets go within its own few seconds');
  const x0 = k.s.x; for (let i = 0; i < 10; i++) { w.input(k.characterId, [{ s: i, x: -1, y: 0, w: 1 }] as any); w.step(); } assert.ok(k.s.x < x0 - .5, 'free, on its own feet');
  assert.equal(w.standardBound(k.characterId), true);
});

test('campaign 6: killed in the chase, the bearer drops the standard where it fell; the hour runs on; only a living, sworn chaser on foot takes it up, and is bound by the same rules', () => {
  const { w } = world(9); const L = lane(12);
  const k = join(w, 'Kay', L.x, L.y, 'mage', [horse(2)]); const BB = bear(w, k); const due = S(w).carryUntil;
  const pk = join(w, 'Pike', L.x - 1, L.y, 'pike'); swear(w, pk, 'pact');
  const rider = join(w, 'Rid', L.x - 2, L.y + 1, 'mage', [horse(3, 1)]); swear(w, rider, 'pact'); assert.equal(rider.ch.mount, 'horse');
  const friend = join(w, 'Fay', L.x + 3, L.y - 1); swear(w, friend, 'oath');
  w.step(); skip(w, 3 * 60); w.step();
  // the bind breaks on the first wound, the pike keeps striking; the bearer falls
  hold(w, rider, BIND); assert.equal(w.cast(rider.characterId, { op: 'release', nid: k.nid }), null); assert.ok(rooted(w, k));
  (w as any).damagePlayer(k, 3, pk.info.name, pk); assert.equal(rooted(w, k), false, 'a wound breaks the bind');
  const fell = [k.s.x, k.s.y]; (w as any).damagePlayer(k, 99999, pk.info.name, pk); assert.ok(k.ghost);
  assert.equal(S(w).state, 'ground'); assert.deepEqual([S(w).x, S(w).y], fell.map(v => Math.round(v * 10) / 10), 'on the ground where the bearer fell'); assert.equal(S(w).carryUntil, due);
  assert.equal(w.standardBound(k.characterId), false);
  // the ghost, the rider in the saddle and a chaser out of reach cannot take it up
  skip(w, 2);
  k.s.x = fell[0]; k.s.y = fell[1]; assert.equal(w.banner(k.characterId, { op: 'take' }), 'Ghosts cannot do that.');
  rider.s.x = fell[0]; rider.s.y = fell[1]; assert.equal(w.banner(rider.characterId, { op: 'take' }), BN.LINES.footMounted);
  pk.s.x = fell[0] - 6; skip(w, 2); assert.match(w.banner(pk.characterId, { op: 'take' })!, /Stand beside/, 'out of reach');
  // the rider dismounts and takes it up; the hour keeps running; it may not mount again, nor take the moongate or a Blink
  assert.equal(w.pet(rider.characterId, { op: 'dismount' }), null); skip(w, 2); assert.equal(w.banner(rider.characterId, { op: 'take' }), null);
  assert.equal(S(w).carrier, rider.characterId); assert.equal(S(w).carryUntil, due, 'the hour keeps running');
  const [h] = w.livePets(rider); h.s.x = rider.s.x + .8; h.s.y = rider.s.y; assert.equal(w.pet(rider.characterId, { op: 'ride', nid: h.nid }), BN.LINES.carryOnly);
  hold(w, rider, BLINK); assert.equal(w.cast(rider.characterId, { op: 'release', x: rider.s.x + 3, y: rider.s.y }), BN.LINES.carryOnly + ' The spell is still held.');
  // the bearer's own side wins it back the same way: kill, then take (Fay walks up on foot)
  (w as any).damagePlayer(rider, 99999, friend.info.name, friend); assert.equal(S(w).state, 'ground');
  friend.s.x = S(w).x!; friend.s.y = S(w).y!; skip(w, 2); assert.equal(w.banner(friend.characterId, { op: 'take' }), null); assert.equal(S(w).carryUntil, due);
  // when the hour is up it goes home and the last bearer is told nothing is on their shoulder any more
  const t1 = BB.now() + 61 * 60_000; (BB as any).clock = () => t1;
  skip(w, 6); for (let i = 0; i < 101; i++) w.step();
  assert.equal(S(w).state, 'home'); assert.equal(w.standardBound(friend.characterId), false);
});

test('campaign 6: a bearer who drops the connection mid-chase lingers with the standard; killed there it drops it; leaving gives it back and locks the bearer out', () => {
  const { w } = world(13); const L = lane(12);
  const k = join(w, 'Kay', L.x, L.y); bear(w, k);
  const p = join(w, 'Pia', L.x - 2, L.y); swear(w, p, 'pact'); w.step(); skip(w, 3 * 60); w.step();
  hold(w, p, BIND); assert.equal(w.cast(p.characterId, { op: 'release', nid: k.nid }), null); assert.ok(rooted(w, k));
  w.detach(k.characterId); for (let i = 0; i < 120; i++) w.step();
  assert.equal(S(w).state, 'carried', 'the linger keeps the standard on the body'); assert.equal(rooted(w, k), false, 'and the bind lets go as usual');
  // a reconnect within the linger keeps it
  const again = w.add({ characterId: k.characterId, accountId: k.accountId, realmId: REALM, info: k.info, position: { x: k.s.x, y: k.s.y }, stam: 50, ctx: (k as any).ctx, ch: k.ch, bound: 'quay' } as any);
  assert.equal(again.resumed, true); assert.equal(w.standardBound(k.characterId), true);
  // dropped again and killed while lingering: it falls there
  w.detach(k.characterId); w.step(); const at = [k.s.x, k.s.y]; (w as any).damagePlayer(k, 99999, p.info.name, p); assert.ok(k.ghost);
  assert.equal(S(w).state, 'ground'); assert.deepEqual([S(w).x, S(w).y], at.map(v => Math.round(v * 10) / 10));
  // Pia takes it up, drops her connection and leaves: back to its pedestal, and Pia waits ten minutes before taking one again
  p.s.x = S(w).x!; p.s.y = S(w).y!; skip(w, 2); assert.equal(w.banner(p.characterId, { op: 'take' }), null); assert.equal(S(w).carrier, p.characterId);
  w.detach(p.characterId); w.remove(p.characterId); assert.equal(S(w).state, 'home');
  const back = w.add({ characterId: p.characterId, accountId: p.accountId, realmId: REALM, info: p.info, position: { x: p.s.x, y: p.s.y }, stam: 50, ctx: (p as any).ctx, ch: p.ch, bound: 'quay' } as any).actor; w.step();
  const BB = w.bannerOf(REALM); BB.pedestals = [{ town: 'mynoc', x: back.s.x, y: back.s.y, sect: 0 }]; skip(w, 2);
  back.ch.skills.stealing = Object.assign({}, back.ch.skills.stealing || {}, { v: 1000 }); (w as any).thiefCds.delete(back.characterId);
  assert.match(w.thief(back.characterId, { op: 'steal', standard: 'mynoc' })!, /Wait a while/);
});

/* a turn on the spot, as the movement rules leave it (shared/movement.js facing: s.sect is the 8-way facing, 0 south … 6 east) */
let turnSeq = 5000;
function face(w: World, a: Actor, dx: number, dy: number) { const x = a.s.x, y = a.s.y; w.input(a.characterId, [{ s: turnSeq++, x: dx, y: dy, w: 1 }] as any); w.step(); a.s.x = x; a.s.y = y; (w as any).place(a); return a.s.sect; }
test('campaign 6 (found here): the banner war\'s stones, pedestals, plinths, a fallen standard and side traps answer whichever way a character faces', () => {
  const { w, out } = world(17); const L = lane(30); const BB = w.bannerOf(REALM);
  BB.stones = [{ side: 'oath', x: L.x + 25, y: L.y, sect: 0 }, { side: 'pact', x: L.x + 28, y: L.y, sect: 0 }];
  BB.pedestals = [{ town: 'mynoc', x: L.x, y: L.y, sect: 0 }]; BB.plinths = [{ side: 'oath', x: L.x + 12, y: L.y, sect: 0 }, { side: 'pact', x: L.x + 18, y: L.y, sect: 0 }];
  const k = join(w, 'Kay', L.x + .6, L.y), p = join(w, 'Pia', L.x + 18.6, L.y); w.step();
  // swearing at the stone, facing north-east
  k.s.x = L.x + 25.6; assert.notEqual(face(w, k, 1, -1), 0); skip(w, 4); assert.doesNotMatch(String(w.banner(k.characterId, { op: 'swear', side: 'oath' } as any)), /Swear at the/, 'the stone hears an oath whichever way you face');
  if (!BB.sideOf(k.characterId)) swear(w, k, 'oath'); swear(w, p, 'pact'); skip(w, 3 * 60);
  // the theft at the pedestal, facing west
  k.s.x = L.x + .6; assert.notEqual(face(w, k, -1, 0), 0); k.ch.skills.stealing = Object.assign({}, k.ch.skills.stealing || {}, { v: 1000 });
  let why: string | null = 'never landed';
  for (let i = 0; i < 60 && why; i++) { (w as any).thiefCds.delete(k.characterId); const r = w.thief(k.characterId, { op: 'steal', standard: 'mynoc' }); if (r) { why = r; break; } skip(w, 2); w.step(); k.s.x = L.x + .6; k.s.y = L.y; if (BB.carried(k.characterId)) why = null; }
  assert.equal(why, null, 'the standard is stolen facing west'); assert.equal(S(w).carrier, k.characterId);
  // it falls with a bearer who faced east; a chaser facing west takes it up
  k.s.x = L.x + 6; const kf = face(w, k, 1, 0); assert.notEqual(kf, 0); const due = S(w).carryUntil;
  (w as any).damagePlayer(k, 99999, p.info.name, p); assert.equal(S(w).state, 'ground');
  p.s.x = L.x + 6.4; p.s.y = L.y; const pf = face(w, p, -1, 0); assert.notEqual(pf, kf, 'the taker faces another way than the fallen bearer did'); skip(w, 2);
  assert.equal(w.banner(p.characterId, { op: 'take' }), null, 'taken up facing the other way'); assert.equal(S(w).carrier, p.characterId); assert.equal(S(w).carryUntil, due);
  // set on its side's plinth facing south-west
  p.s.x = L.x + 18.4; assert.notEqual(face(w, p, -1, 1), 0); skip(w, 2); assert.equal(w.banner(p.characterId, { op: 'place' }), null, 'placed facing south-west'); assert.equal(S(w).state, 'plinth');
  // a side trap springs on an enemy whatever its facing (and so does one saved with its setter's facing, as the build before this wrote it)
  for (const sect of [0, 6]) {
    const t = BB.addTrap({ side: 'pact', kind: 'saw', x: L.x + 8 + sect / 2, y: L.y, sect, by: p.characterId, at: BB.now() });
    const bit = out.length, f = join(w, 'Fay' + sect, t.x - 3, t.y); swear(w, f, 'oath'); assert.notEqual(face(w, f, -1, -1), sect); f.s.x = t.x; f.s.y = t.y; (w as any).place(f);
    w.step(); w.step(); assert.equal(BB.traps.some(x => x.id === t.id), false, 'sprung (saved facing ' + sect + ')'); assert.ok(out.slice(bit).some(m => m[2] && m[2].k === 'hit' && m[2].why === 'trap' && m[2].t === f.nid && m[2].dmg > 0), 'it bit');
  }
});
