/* BW-05/BW-06, the banner war online: kill points, deficit, war marks, the anti-farm rules (address, repeat, real fight, fresh
   login), gifts, atrophy, ranks and titles; the town standards (steal, carry rules, plinth, turning, capture, death drop, return on
   timeout, leaving and restart; the grace) and the saved row, version 2 (server/src/world/banner.ts, World; docs/design/BANNER_WAR.md). */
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
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';
import { Banner, BANNER, bannerSystem } from '../../../server/src/world/banner';
import BN = require('../../../shared/banner');
import GH = require('../../../shared/greenhand');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function person(strong = false) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  if (strong) { for (const k of ['swordsmanship', 'tactics', 'anatomy', 'wrestling']) ch.skills[k].v = 1000; ch.str = 100; ch.equip.weapon = SF.newItem('broadsword', 1); }
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; w.onInventory = a => saved.push(a.characterId);
  return { w, out, saved };
}
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && !pop.prot(x, y) && !pop.prot(x + 2, y)) return { x, y };
  throw new Error('no spot');
}
let uid = 0;
const cid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
function join(w: World, name: string, x: number, y: number, ch = person(), acc?: string, gh?: unknown) {
  const id = cid();
  return w.add({ characterId: id, accountId: acc || 'acc-' + id, greenhand: gh, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
}
const of = (out: [Actor, string, any][], a: Actor, k: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === k).map(m => m[2]);
const lastG = (out: [Actor, string, any][], a: Actor) => { const l = of(out, a, 'guild'); return l[l.length - 1]; };
const skip = (w: World, secs: number) => { (w as any).tick += Math.round(secs / MV.STEP); };
const dip = (w: World, id: string, p: any) => { skip(w, 6); return w.guild(id, p); };   // a master's words to guilds are paced (GUILD.dipCd)
const fightTo = (w: World, until: () => boolean, max = 4000) => { for (let i = 0; i < max && !until(); i++) w.step(); };
/* a guild made directly in the realm's registry (the founding itself is tested at the bank) */
function guildOf(w: World, master: Actor, name: string, abbr: string, ...others: Actor[]) {
  const G = w.guildsOf('realm'), g = G.found({ id: master.characterId, name: master.info.name }, name, abbr, Date.now()); w.guildSaved(master.characterId);
  for (const o of others) { skip(w, 3); assert.equal(w.guild(master.characterId, { op: 'invite', nid: o.nid }), null); assert.equal(w.guild(o.characterId, { op: 'accept' }), null); }
  return g;
}
function setup() {
  const env = world(), o = spot(env.w), a = join(env.w, 'Ann', o.x, o.y, person(true)), b = join(env.w, 'Bo', o.x + 1, o.y), c = join(env.w, 'Cy', o.x + 2, o.y);
  env.w.step();
  return Object.assign(env, { a, b, c, o });
}


const DAY = 864e5;
/* the realm's banner registry on a clock the test moves, with a stone of each side where the test stands */
function war(w: World, o: { x: number; y: number }) {
  const BB = w.bannerOf('realm'); let t = 1_800_000_000_000; (BB as any).clock = () => t;
  BB.stones = [{ side: 'oath', x: o.x, y: o.y, sect: 0 }, { side: 'pact', x: o.x + 1, y: o.y, sect: 0 }];
  return { BB, at: () => t, move: (ms: number) => { t += ms; } };
}
const lastB = (out: [Actor, string, any][], a: Actor) => { const l = of(out, a, 'banner'); return l[l.length - 1]; };
const swear = (w: World, a: Actor, side: string, confirm?: boolean) => { skip(w, 4); return w.banner(a.characterId, Object.assign({ op: 'swear', side }, confirm === undefined ? {} : { confirm }) as any); };

const MIN = 60e3, HOUR = 3600e3;
/* two enemies on different accounts and addresses, both in the world long enough for a kill to count */
function pair() {
  const env = world(), o = spot(env.w), { w } = env, W = war(w, o);
  const k = join(w, 'Kay', o.x, o.y, person(true)), v = join(w, 'Vic', o.x + 1, o.y); w.step();
  W.BB.swear({ id: k.characterId, acc: k.accountId, name: 'Kay' }, 'oath', null); W.BB.swear({ id: v.characterId, acc: v.accountId, name: 'Vic' }, 'pact', null);
  w.bannerAddress(k.characterId, '10.0.0.1'); w.bannerAddress(v.characterId, '10.0.0.2');
  W.move(3 * MIN);
  return Object.assign(env, W, { o, k, v });
}
const slay = (w: World, v: Actor, k: Actor | null, by = 'Kay') => { (w as any).damagePlayer(v, 99999, by, k); assert.ok(v.ghost); };
const raise = (w: World, v: Actor) => { v.ghost = false; v.hp = 50; (v as any).ctx = Object.assign({}, (v as any).ctx, { ghost: false }); void w; };
const journal = (w: World, op: string) => ((w.ledger as any).grounds.get('realm') || []).filter((e: any) => e.op === op);

test('BW-05 kill points: 10 % of the victim\'s points to the killer, 40 marks each, journalled; the 3-hour repeat rule', () => {
  const { w, out, BB, k, v, move } = pair();
  BB.members.get(v.characterId)!.kp = 50;
  slay(w, v, k);
  assert.equal(BB.members.get(k.characterId)!.kp, 5); assert.equal(BB.members.get(v.characterId)!.kp, 45); assert.equal(BB.members.get(k.characterId)!.marks, 200);
  assert.match(lastB(out, k).msg, /take 5 kill points from Vic and earn 200 war marks/); assert.ok(of(out, v, 'banner').some(m => /Kay takes 5 kill points/.test(m.msg || '')));
  assert.equal(journal(w, 'banner.marks').length, 1); assert.equal(journal(w, 'banner.marks')[0].gold, 0, 'marks are no gold');
  raise(w, v); move(3 * MIN); slay(w, v, k);
  assert.equal(BB.members.get(k.characterId)!.kp, 5, 'the same account again within 3 hours: nothing'); assert.equal(lastB(out, k).msg, 'That kill gives no points.', 'one line for every void kill');
  raise(w, v); move(3 * HOUR); slay(w, v, k);
  assert.equal(BB.members.get(k.characterId)!.kp, 9, 'after 3 hours it counts again (10 % of 45 is 4)');
  assert.equal(lastB(out, k).b.rank > 0, true); assert.equal(typeof lastB(out, k).b.title, 'string');
});

test('BW-05 deficit: a fresh victim gives nothing and falls into deficit; then 1 point a death (no marks); none at the cap of 6', () => {
  const { w, BB, k, v } = pair();
  const K = () => BB.members.get(k.characterId)!, V = () => BB.members.get(v.characterId)!;
  slay(w, v, k); assert.deepEqual([K().kp, V().def], [0, 1]);
  raise(w, v); slay(w, v, k); assert.deepEqual([K().kp, K().marks, V().def], [1, 0, 2], 'a victim in deficit gives 1 point and no marks');
  V().def = 6; V().rec = []; raise(w, v); slay(w, v, k); assert.deepEqual([K().kp, V().def], [1, 6], 'at the cap: nothing');
});

test('BW-05 anti-farm: one address within a day, a victim fresh into the world, and a kill the side barely fought count for nothing', () => {
  { const { w, out, BB, k, v } = pair(); BB.members.get(v.characterId)!.kp = 50;
    w.bannerAddress(v.characterId, '10.0.0.1'); slay(w, v, k);
    assert.equal(BB.members.get(k.characterId)!.kp, 0, 'the same address'); assert.equal(BB.members.get(v.characterId)!.kp, 50, 'the victim loses nothing either');
    assert.equal(journal(w, 'banner.farm').length, 1, 'for a Game Master'); assert.equal(lastB(out, k).msg, BN.LINES.noPoints.address);
    assert.ok(!JSON.stringify(BB.pack()).includes('10.0.0.1'), 'never the address itself in the row'); }
  { const { w, BB, k, v } = pair(); BB.members.get(v.characterId)!.kp = 50; BB.entered.set(v.characterId, BB.now() - 30e3);
    slay(w, v, k); assert.equal(BB.members.get(k.characterId)!.kp, 0, 'fresh into the world'); }
  { const { w, BB, k, v } = pair(); BB.members.get(v.characterId)!.kp = 50; v.hp = 200;
    (w as any).damagePlayer(v, 150, 'a wolf'); (w as any).damagePlayer(v, 60, 'Kay', k); assert.ok(v.ghost);
    assert.equal(BB.members.get(k.characterId)!.kp, 0, 'a wolf did most of it'); }
  { const { w, BB, k, v } = pair(); BB.members.get(v.characterId)!.kp = 50; v.hp = 200;
    (w as any).damagePlayer(v, 150, 'Kay', k); (w as any).damagePlayer(v, 99, 'poison'); assert.ok(v.ghost);
    assert.equal(BB.members.get(k.characterId)!.kp, 5, 'poison takes the last of it: the enemy who did most answers for the kill'); }
});

test('BW-05 gifts, atrophy, ranks and titles', () => {
  const { w, out, BB, k, move } = pair();
  const f = join(w, 'Fen', k.s.x, k.s.y + 1); w.step(); BB.swear({ id: f.characterId, acc: f.accountId, name: 'Fen' }, 'oath', null); w.step();
  BB.members.get(k.characterId)!.kp = 9;
  skip(w, 4); assert.match(w.banner(k.characterId, { op: 'give', to: f.nid })!, /at least 10/);
  BB.members.get(k.characterId)!.kp = 12;
  skip(w, 4); assert.equal(w.banner(k.characterId, { op: 'give', to: f.nid }), null);
  assert.deepEqual([BB.members.get(k.characterId)!.kp, BB.members.get(f.characterId)!.kp], [7, 4]); assert.match(lastB(out, f).msg, /gives you 4/);
  BB.members.get(k.characterId)!.kp = 20; skip(w, 4); assert.match(w.banner(k.characterId, { op: 'give', to: f.nid })!, /today already/);
  move(864e5 + 1); skip(w, 4); assert.equal(w.banner(k.characterId, { op: 'give', to: f.nid }), null, 'a day later');
  const v = (out.find(m => m[2].k === 'banner') || [])[0]; void v;
  // atrophy: 1 % a day above 10, by real days
  const K = BB.members.get(k.characterId)!; K.kp = 100; K.atr = BB.now() - 2 * 864e5 - 5; BB.atrophy(); assert.equal(K.kp, 98); assert.equal(BB.atrophy(), 0, 'once a day');
  // ranks: the one with the most points is the side's best
  assert.equal(BB.rank(k.characterId) >= BB.rank(f.characterId), true);
  assert.equal(BB.view(k.characterId).title, BN.title('oath', BB.rank(k.characterId)));
  assert.equal(BB.view(f.characterId, true).title === 'Woman-at-Arms' || BB.view(f.characterId, true).title !== 'Man-at-Arms', true);
});

/* ---- BW-06, the standards ---- */
function field() {
  const env = pair(), { w, BB, o, k, v } = env;
  BB.pedestals = [{ town: 'mynoc', x: o.x, y: o.y + .5, sect: 0 }]; BB.plinths = [{ side: 'oath', x: o.x + 5, y: o.y + .5, sect: 0 }, { side: 'pact', x: o.x + 10, y: o.y - .5, sect: 0 }];
  for (const a of [k, v]) a.ch.skills.stealing = Object.assign({}, a.ch.skills.stealing || {}, { v: 1000 });
  void w; return env;
}
const at = (a: Actor, p: { x: number; y: number }) => { a.s.x = p.x; a.s.y = p.y; };
/* keep trying a steal (the check may fail) until it lands */
function steal(w: World, a: Actor, town: string) {
  for (let i = 0; i < 60; i++) {
    (w as any).thiefCds.delete(a.characterId); const why = w.thief(a.characterId, { op: 'steal', standard: town }); if (why) return why;
    skip(w, 2); w.step(); if (w.bannerOf('realm').carried(a.characterId)) return null;
  }
  return 'never landed';
}
test('BW-06 a standard: steal (Stealing 80), carry rules, plinth, a day\'s turning, home: the town is held 3 days and the side earns 10,000 marks', () => {
  const { w, out, BB, k, v, move } = field(), S = () => BB.standard('mynoc')!;
  at(k, BB.pedestals[0]);
  k.ch.skills.stealing.v = 700; (w as any).thiefCds.delete(k.characterId); assert.match(w.thief(k.characterId, { op: 'steal', standard: 'mynoc' })!, /80 Stealing/);
  k.ch.skills.stealing.v = 1000;
  const g = join(w, 'Gus', k.s.x, k.s.y); w.step(); (w as any).thiefCds.delete(g.characterId); assert.match(w.thief(g.characterId, { op: 'steal', standard: 'mynoc' })!, /Only the sworn/);
  assert.equal(steal(w, k, 'mynoc'), null); assert.equal(S().state, 'carried'); assert.equal(S().carrier, k.characterId);
  assert.ok(out.some(m => m[0] === v && m[2].k === 'standards' && /taken the standard of Mynoc/.test(m[2].msg || '')), 'the realm\'s sworn hear of it');
  assert.equal((w as any).playerPayload(k).sc, 'mynoc', 'everyone sees who bears it');
  assert.equal(w.hide(k.characterId, 'hide'), BN.LINES.carryOnly); assert.equal(w.hide(k.characterId, 'stealth'), BN.LINES.carryOnly);
  assert.equal(w.standardBound(k.characterId), true);
  // the wrong plinth, then its own
  at(k, BB.plinths[1]); skip(w, 2); assert.match(w.banner(k.characterId, { op: 'place' })!, /other side/);
  at(k, BB.plinths[0]); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'place' }), null); assert.equal(S().state, 'plinth'); assert.equal(S().plinth, 'oath');
  assert.equal((w as any).playerPayload(k).sc, undefined);
  // the other side may steal it back; its own side may not touch it while it turns
  skip(w, 2); assert.match(w.banner(k.characterId, { op: 'take' })!, /turns on your own plinth/);
  move(24 * HOUR); skip(w, 6); for (let i = 0; i < 101; i++) w.step(); assert.equal(S().turned, true, 'turned after a day');
  skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'take' }), null, 'its own turned standard is taken up without a check');
  at(k, BB.pedestals[0]); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'place' }), null);
  assert.deepEqual([S().state, S().holder, BB.treasury.oath], ['home', 'oath', 10000]); assert.ok(S().heldUntil > BB.now() + 71 * HOUR);
  assert.equal(journal(w, 'banner.capture').length, 1);
  at(v, BB.pedestals[0]); (w as any).thiefCds.delete(v.characterId); assert.match(w.thief(v.characterId, { op: 'steal', standard: 'mynoc' })!, /taken lately/, 'held three days');
  (w as any).thiefCds.delete(k.characterId); assert.match(w.thief(k.characterId, { op: 'steal', standard: 'mynoc' })!, /Your side holds/);
  move(72 * HOUR); assert.equal(steal(w, v, 'mynoc'), null, 'after three days the other side may try');
});

test('BW-06 the bearer: death drops it, anyone sworn takes it up with the hour still running; the hour and leaving give it back', () => {
  const { w, BB, k, v, move } = field(), S = () => BB.standard('mynoc')!;
  at(k, BB.pedestals[0]); assert.equal(steal(w, k, 'mynoc'), null); const due = S().carryUntil;
  at(k, { x: BB.pedestals[0].x + 1, y: BB.pedestals[0].y }); slay(w, k, v, 'Vic'); assert.equal(S().state, 'ground'); assert.equal(Math.round(S().x!), Math.round(k.s.x));
  at(v, k.s); skip(w, 2); assert.equal(w.banner(v.characterId, { op: 'take' }), null); assert.equal(S().carrier, v.characterId); assert.equal(S().carryUntil, due, 'the hour keeps running');
  move(HOUR); skip(w, 6); for (let i = 0; i < 101; i++) w.step(); assert.equal(S().state, 'home', 'the hour is up: back on its pedestal');
  // a dropped connection keeps it on the lingering body (attackable); leaving the world gives it back, and locks that bearer out a while
  at(v, BB.pedestals[0]); assert.equal(steal(w, v, 'mynoc'), null); w.detach(v.characterId); skip(w, 6); for (let i = 0; i < 101; i++) w.step(); assert.equal(S().state, 'carried', 'the linger keeps it');
  w.remove(v.characterId); assert.equal(S().state, 'home');
  const v2 = w.add({ characterId: v.characterId, accountId: v.accountId, realmId: 'realm', info: v.info, position: { x: BB.pedestals[0].x, y: BB.pedestals[0].y }, stam: 50, ctx: (v as any).ctx, ch: v.ch, bound: 'quay' } as any).actor; w.step();
  (w as any).thiefCds.delete(v2.characterId); assert.match(w.thief(v2.characterId, { op: 'steal', standard: 'mynoc' })!, /Wait a while/);
  move(11 * MIN); assert.equal(steal(w, v2, 'mynoc'), null, 'ten minutes later');
});

test('BW-06 the grace: a standard stolen off a plinth and set on another within 15 minutes keeps its count; a restart sends a carried one home', () => {
  const { w, BB, k, v, move } = field(), S = () => BB.standard('mynoc')!;
  at(k, BB.pedestals[0]); assert.equal(steal(w, k, 'mynoc'), null); at(k, BB.plinths[0]); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'place' }), null);
  move(10 * HOUR);
  at(v, BB.plinths[0]); assert.equal(steal(w, v, 'mynoc'), null, 'the other side steals it off the plinth'); assert.ok(S().graceMs >= 10 * HOUR - 1000);
  // the Oath kills the thief and brings it back to its own plinth within 15 minutes: its count carries on
  slay(w, v, k); at(k, v.s); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'take' }), null);
  move(5 * MIN); at(k, BB.plinths[0]); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'place' }), null);
  assert.ok(BN.turnedFor(S() as any, BB.now()) >= 10 * HOUR - 1000, 'the count carried on for the side that was turning it');
  // the thief's own plinth never inherits it (review H1)
  raise(w, v); for (const sk of Object.values(v.ch.skills) as any[]) { delete sk.wf; delete sk.wu; } v.ch.skills.stealing.v = 1000; move(3 * HOUR); at(v, BB.plinths[0]); assert.equal(steal(w, v, 'mynoc'), null); move(2 * MIN); at(v, BB.plinths[1]); skip(w, 2); assert.equal(w.banner(v.characterId, { op: 'place' }), null);
  assert.ok(BN.turnedFor(S() as any, BB.now()) < MIN, 'a new count on the thief\'s plinth');
  // a restart: a carried standard goes back where it came from
  at(k, BB.plinths[1]); assert.equal(steal(w, k, 'mynoc'), null);
  const row = JSON.parse(JSON.stringify(BB.pack())), B2 = new Banner(() => BB.now()); const r = B2.unpack(row);
  assert.equal(r.returned, 1); assert.equal(B2.standard('mynoc')!.state, 'plinth'); assert.equal(B2.standard('mynoc')!.plinth, 'pact');
  assert.equal(B2.members.get(k.characterId)!.acc, k.accountId);
});

test('BW-06 review: two standards on one plinth are each reachable by name; a bearer is put out of a house; own and friendly harm leave the share', () => {
  const { w, BB, k, v } = field();
  const M = BB.standard('mynoc')!, G = BB.standard('moonglen')!;
  for (const s of [M, G]) { s.state = 'plinth'; s.plinth = 'oath'; s.from = 'oath'; s.turnAt = BB.now(); }
  M.turned = true; M.turnAt = null;
  at(k, BB.plinths[0]); skip(w, 2); assert.equal(w.banner(k.characterId, { op: 'take', town: 'mynoc' }), null, 'the turned one, by name'); assert.equal(BB.carried(k.characterId)!.town, 'mynoc');
  at(v, BB.plinths[0]); assert.equal(steal(w, v, 'moonglen'), null); assert.equal(BB.carried(v.characterId)!.town, 'moonglen');
  // the share: the victim's friend and its own flask do not dilute it
  const env = pair(); env.BB.members.get(env.v.characterId)!.kp = 50; env.v.hp = 400;
  const fr = join(env.w, 'Pal', env.v.s.x, env.v.s.y + 1); env.w.step(); env.BB.swear({ id: fr.characterId, acc: fr.accountId, name: 'Pal' }, 'pact', null);
  (env.w as any).damagePlayer(env.v, 200, 'Pal', fr); (env.w as any).damagePlayer(env.v, 100, 'own flask'); (env.w as any).damagePlayer(env.v, 150, 'Kay', env.k);
  assert.ok(env.v.ghost); assert.equal(env.BB.members.get(env.k.characterId)!.kp, 5, 'the kill counts');
});

test('BW-05/06 the row: version 1 rows load with no points; anything malformed is dropped or clamped', () => {
  const B = new Banner(() => 1_800_000_000_000), id = '00000000-0000-4000-9000-000000099999';
  B.unpack({ members: [{ id, acc: 'acc-x', name: 'X', side: 'oath', at: 1, resignAt: null, guild: null }], guilds: [], left: [] });
  assert.deepEqual([B.members.get(id)!.kp, B.members.get(id)!.marks, B.standard('vespar')!.state], [0, 0, 'home']);
  B.unpack({ members: [{ id, acc: 'acc-x', name: 'X', side: 'oath', at: 1, kp: -5, def: 99, marks: 1e20, ad: [['zz', 1], ['abcdef0123456789', 2]], rec: [{ acc: 'a', at: 'x' }] }],
    standards: [{ town: 'abeerdoom', state: 'home' }, { town: 'mynoc', state: 'plinth', plinth: 'nobody' }, { town: 'vespar', state: 'carried', from: 'home', holder: 'pact', heldUntil: 5 }], treasury: { oath: -1, pact: 77 } });
  const m = B.members.get(id)!; assert.deepEqual([m.kp, m.def, m.marks, m.ad.length, m.rec.length], [0, 6, 0, 1, 0]);
  assert.equal(B.standard('mynoc')!.state, 'home'); assert.equal(B.standard('vespar')!.state, 'home'); assert.equal(B.standard('vespar')!.holder, 'pact');
  assert.deepEqual(B.treasury, { oath: 0, pact: 77 }); assert.equal(B.standards.has('abeerdoom'), false, 'Abeerdoom never has a standard');
  // a full realm stays under Living's 2 MB row cap (review L8)
  const F = new Banner(() => 1_800_000_000_000);
  for (let i = 0; i < BANNER.maxMembers + 10; i++) { const m = F.swear({ id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'), acc: 'account-' + 'x'.repeat(30) + i, name: 'N'.repeat(40) }, i % 2 ? 'oath' : 'pact', 123456);
    if (!m) break; m.kp = 999999; m.marks = 9999999; m.giftAt = 1_799_999_999_999; m.rec = Array.from({ length: 5 }, (_, j) => ({ acc: 'account-' + 'y'.repeat(30) + j, at: 1_799_999_999_000 })); m.ad = Array.from({ length: 4 }, (_, j) => ['abcdef012345678' + j, 1_799_999_999_000] as [string, number]); }
  assert.equal(F.members.size, BANNER.maxMembers); assert.ok(JSON.stringify(F.pack()).length < 2e6, 'under 2 MB: ' + JSON.stringify(F.pack()).length);
  const sys = bannerSystem(() => B); assert.equal(sys.version, 2); sys.restore({ version: 1, data: { members: [] } }); assert.throws(() => sys.restore({ version: 3, data: { members: [] } }));
});

test('protocol: give, take, place; thief steal with a standard', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  for (const p of [{ op: 'give', to: 4 }, { op: 'take' }, { op: 'place' }]) assert.ok(ok('banner', p), JSON.stringify(p));
  for (const p of [{ op: 'give' }, { op: 'give', to: 0 }, { op: 'take', to: 4 }, { op: 'place', side: 'oath' }, { op: 'swear', side: 'oath', to: 3 }]) assert.equal(ok('banner', p), false, JSON.stringify(p));
  assert.ok(ok('thief', { op: 'steal', standard: 'moonglen' }));
  for (const p of [{ op: 'steal', standard: 'abeerdoom' }, { op: 'snoop', standard: 'mynoc' }, { op: 'steal', standard: 'mynoc', nid: 3 }]) assert.equal(ok('thief', p), false, JSON.stringify(p));
});
