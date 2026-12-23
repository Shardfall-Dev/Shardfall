/* BW-08b and BW-07, the banner war online: side traps (set by a sworn tinker for war marks and iron in a held town or the side's
   stronghold, at most 15 a side; they harm only the side's enemies; enemies see them by Detecting Hidden and disarm them by Remove
   Trap; held until the setter's own item write carries the row), the saved row version 4, the protocol, and spells, flasks and areas
   on a side's hired guards from its sworn enemies only (server/src/world/banner.ts, World; docs/design/BANNER_WAR.md). */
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
  CUR = w; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; w.onInventory = a => saved.push(a.characterId);
  return { w, out, saved };
}
function spot(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y) && !pop.prot(x, y) && !pop.prot(x + 2, y)) return { x, y };
  throw new Error('no spot');
}
import { buy } from '../../../server/src/world/economy';
import { stealPick } from '../../../server/src/world/theft';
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
let CUR: World;   // the test's world: at() puts a character in its grid cell, as walking does
const at = (a: Actor, p: { x: number; y: number }) => { a.s.x = p.x; a.s.y = p.y; (CUR as any).place(a); };
const cmd = (w: World, a: Actor, p: any) => { (w as any).bannerCds.delete(a.characterId); (w as any).bannerCds.delete('t|' + a.characterId); return w.banner(a.characterId, p); };
const journal = (w: World, op: string) => ((w.ledger as any).grounds.get('realm') || []).filter((e: any) => e.op === op);
/* a side of n members (Oa0 first, a tinker with marks and iron), the stones where the test stands, Mynoc held by the Oath */
function side(n = 2) {
  const env = world(), o = spot(env.w), { w } = env, W = war(w, o), list: Actor[] = [];
  for (let i = 0; i < n; i++) { const a = join(w, 'Oa' + i, o.x, o.y, person(true)); list.push(a); W.BB.swear({ id: a.characterId, acc: a.accountId, name: 'Oa' + i }, 'oath', null)!.at -= 4 * DAY; }
  w.step();
  W.BB.pedestals = [{ town: 'mynoc', x: o.x + 30, y: o.y, sect: 0 }];
  const S = W.BB.standard('mynoc')!; S.holder = 'oath'; S.heldUntil = W.at() + 3 * DAY;
  return Object.assign(env, W, { o, list });
}
function tinker(w: World, BB: any, a: Actor, marks = 5000) {
  a.ch.skills.tinkering.v = 900; BB.members.get(a.characterId)!.marks = marks;
  a.ch.pack.items.push(SF.newItem('ironbar', 40), SF.newItem('poison_greater', 2), SF.newItem('cinder', 2)); w.inventoryChanged(a, true);
}
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
/* an enemy of the Oath, sworn long enough to count, standing at p */
function enemy(env: ReturnType<typeof side>, name: string, p: { x: number; y: number }, ch = person(true)) {
  const e = join(env.w, name, p.x, p.y, ch); env.w.step(); env.BB.swear({ id: e.characterId, acc: e.accountId, name }, 'pact', null); env.move(3 * MIN); return e;
}

test('BW-08b the rules: where a trap may stand, the skill, the cap; how far an enemy sees one; the Remove Trap chance', () => {
  assert.match(BN.trapPlaceRefusal('saw', 'town', 0, 89)!, /Tinkering 90/);
  assert.match(BN.trapPlaceRefusal('saw', 'town', 15, 100)!, /15 traps/);
  assert.match(BN.trapPlaceRefusal('saw', null, 0, 100)!, /a town your side holds/);
  assert.equal(BN.trapPlaceRefusal('saw', 'town', 0, 90), null); assert.notEqual(BN.trapPlaceRefusal('saw', 'fort', 0, 90), null, 'saws and spikes are for towns');
  assert.equal(BN.trapPlaceRefusal('gas', 'fort', 0, 90), null); assert.notEqual(BN.trapPlaceRefusal('gas', 'town', 0, 90), null, 'gas only in the stronghold');
  assert.equal(BN.trapPlaceRefusal('explosion', 'town', 0, 90), null); assert.equal(BN.trapPlaceRefusal('explosion', 'fort', 0, 90), null);
  assert.equal(BN.trapSpotRange(49), 0); assert.equal(BN.trapSpotRange(100), 4);
  assert.equal(BN.trapRemoveChance(79), 0); assert.ok(BN.trapRemoveChance(80) >= .5); assert.ok(BN.trapRemoveChance(100) <= .95);
  for (let i = 0; i < 50; i++) { const d = BN.trapDamage('saw', Math.random); assert.ok(d >= 20 && d <= 35); }
  assert.equal(BN.trapDamage('gas', Math.random), 0);
});

test('BW-08b setting a trap: a sworn tinker, near a held standard or the stronghold; it costs marks, iron and its potion; spaced; only its side\'s', () => {
  const env = side(2), { w, BB, list, o, out } = env, [k, m] = list;
  const ped = { x: o.x + 30, y: o.y };
  at(k, { x: o.x + 30.5, y: o.y + 6 });
  assert.match(cmd(w, k, { op: 'trap', kind: 'saw' })!, /Tinkering 90/);
  tinker(w, BB, k);
  const marks0 = BB.members.get(k.characterId)!.marks, iron0 = count(k, 'ironbar');
  assert.equal(cmd(w, k, { op: 'trap', kind: 'saw' }), null);
  assert.equal(BB.members.get(k.characterId)!.marks, marks0 - BN.TRAPS.saw.marks); assert.equal(count(k, 'ironbar'), iron0 - BN.TRAPS.saw.iron);
  assert.equal(BB.traps.length, 1); assert.deepEqual([BB.traps[0].side, BB.traps[0].kind, BB.traps[0].by], ['oath', 'saw', k.characterId]);
  assert.equal(journal(w, 'banner.trap').length, 1); assert.equal(journal(w, 'banner.trap')[0].detail.marks, -1000);
  assert.ok(of(out, k, 'banner').some(x => /You set a saw trap/.test(x.msg || '')));
  assert.match(cmd(w, k, { op: 'trap', kind: 'spike' })!, /too close/);
  assert.match(cmd(w, k, { op: 'trap', kind: 'gas' })!, /stronghold|town|Set traps/, 'gas is for the stronghold');
  at(k, ped); assert.match(cmd(w, k, { op: 'trap', kind: 'spike' })!, /Not right at/);
  at(k, { x: o.x + 80, y: o.y + 80 }); assert.match(cmd(w, k, { op: 'trap', kind: 'explosion' })!, /Set traps in a town/);
  /* in the stronghold: gas takes a greater poison */
  at(k, { x: o.x + 6, y: o.y }); const gp = count(k, 'poison_greater');
  assert.equal(cmd(w, k, { op: 'trap', kind: 'gas' }), null); assert.equal(count(k, 'poison_greater'), gp - 1);
  /* not enough marks; an unsworn character; the cap */
  BB.members.get(k.characterId)!.marks = 10; at(k, { x: o.x + 12, y: o.y }); assert.match(cmd(w, k, { op: 'trap', kind: 'explosion' })!, /1500 war marks/);
  const un = join(w, 'Una', o.x + 12, o.y); w.step(); assert.match(cmd(w, un, { op: 'trap', kind: 'saw' })!, /Only a sworn member/);
  for (let i = BB.traps.length; i < BN.CFG.trapMax; i++) BB.addTrap({ side: 'oath', kind: 'spike', x: o.x - 200 - 4 * i, y: o.y, sect: 0, by: m.characterId, at: BB.now() });
  BB.members.get(k.characterId)!.marks = 5000; assert.match(cmd(w, k, { op: 'trap', kind: 'explosion' })!, /15 traps/);
  assert.equal(BB.trapsOf('pact').length, 0);
});

test('BW-08b a trap is atomic: marks and the new trap are held until the setter\'s own item write carries the banner row', () => {
  const env = side(2), { w, BB, list, o } = env, [k, m] = list; tinker(w, BB, k, 3000);
  at(k, { x: o.x + 30, y: o.y + 5 }); assert.equal(cmd(w, k, { op: 'trap', kind: 'saw' }), null);
  const marksIn = (row: any) => row.members.find((x: any) => x.id === k.characterId).marks;
  assert.equal(w.bannerDue(k.characterId), true);
  assert.equal(marksIn(BB.pack()), 3000); assert.equal(BB.pack().traps.length, 0, 'a world save writes neither the debit nor the trap');
  assert.equal(BB.pack(m.characterId).traps.length, 0, 'nor another character\'s write');
  const mine = BB.pack(k.characterId); assert.equal(marksIn(mine), 2000); assert.equal(mine.traps.length, 1, 'the setter\'s own write holds both');
  w.bannerWritten(k.characterId, true); assert.equal(w.bannerDue(k.characterId), false);
  assert.equal(BB.pack().traps.length, 1); assert.equal(BB.traps[0].pending, undefined);
});

test('BW-08b an enemy springs it: a saw hurts the one who stepped on it; gas poisons every enemy near; the setter\'s side and the unsworn walk over them', () => {
  const env = side(2), { w, BB, list, o, out } = env, [k, m] = list; tinker(w, BB, k);
  const p = { x: o.x + 30, y: o.y + 6 }; at(k, p); assert.equal(cmd(w, k, { op: 'trap', kind: 'saw' }), null); w.bannerWritten(k.characterId, true);
  at(k, { x: o.x, y: o.y });
  /* its own side and an unsworn traveller: nothing */
  at(m, p); const un = join(w, 'Una', p.x, p.y), unHp = un.hp; for (let i = 0; i < 6; i++) w.step();
  assert.equal(BB.traps.length, 1); assert.equal(un.hp, unHp);
  at(m, { x: o.x, y: o.y }); at(un, { x: o.x - 10, y: o.y });
  const e = enemy(env, 'Pat', { x: p.x + 5, y: p.y }); const hp0 = e.hp;
  at(e, p); for (let i = 0; i < 4 && BB.traps.length; i++) w.step();
  assert.equal(BB.traps.length, 0, 'spent'); assert.ok(e.hp < hp0 && hp0 - e.hp >= 20 && hp0 - e.hp <= 35, 'a saw: 20 to 35 (' + (hp0 - e.hp) + ')');
  assert.ok(of(out, e, 'banner').some(x => /You set off a saw trap/.test(x.msg || ''))); assert.ok(of(out, k, 'banner').some(x => /A saw trap of your side was sprung/.test(x.msg || '')));
  assert.equal(journal(w, 'banner.trap_sprung').length, 1);
  /* gas in the stronghold: every enemy within 2 m is poisoned */
  at(k, { x: o.x + 6, y: o.y }); assert.equal(cmd(w, k, { op: 'trap', kind: 'gas' }), null); w.bannerWritten(k.characterId, true); at(k, o);
  const f = enemy(env, 'Fen', { x: o.x + 7.5, y: o.y });
  at(e, { x: o.x + 6, y: o.y }); for (let i = 0; i < 4 && BB.traps.length; i++) w.step();
  assert.equal(BB.traps.length, 0); const poisoned = (a: Actor) => !!(w as any).useOf(a.characterId).poison;
  assert.ok(poisoned(e), 'the one who stepped on it'); assert.ok(poisoned(f), 'and the enemy beside him'); assert.ok(!poisoned(k));
});

test('BW-08b seeing and disarming: its side always sees it; an enemy only by Detecting Hidden; Remove Trap disarms it or sets it off; the setter takes it up', () => {
  const env = side(2), { w, BB, list, o, out } = env, [k, m] = list; tinker(w, BB, k);
  const p = { x: o.x + 30, y: o.y + 6 }; at(k, p); assert.equal(cmd(w, k, { op: 'trap', kind: 'spike' }), null); w.bannerWritten(k.characterId, true);
  const tid = BB.traps[0].id; at(k, { x: p.x + 1, y: p.y });
  const lists = (a: Actor) => of(out, a, 'btraps').map(x => x.list);
  assert.ok(lists(k).some(l => l.some((t: any) => t.id === tid && t.mine)), 'the setter sees his trap');
  const e = enemy(env, 'Pat', { x: p.x + 1.2, y: p.y }); e.ch.skills.detectinghidden.v = 0; e.ch.skills.removetrap.v = 1000;
  (w as any).trapsTell('realm', true);
  assert.ok(!lists(e).some(l => l.some((t: any) => t.id === tid)), 'an enemy without Detecting Hidden sees nothing');
  assert.match(cmd(w, e, { op: 'disarm', trap: tid })!, /no trap there that you can see/);
  e.ch.skills.detectinghidden.v = 1000; (w as any).trapsTell('realm', true);
  assert.ok(lists(e).some(l => l.some((t: any) => t.id === tid && !t.mine)), 'Detecting Hidden 100 sees it within 4 m');
  (w as any).crng = () => 0; assert.equal(cmd(w, e, { op: 'disarm', trap: tid }), null);
  assert.equal(BB.traps.length, 0); assert.equal(journal(w, 'banner.trap_disarmed').length, 1);
  /* a failed attempt sets it off on him */
  at(k, p); assert.equal(cmd(w, k, { op: 'trap', kind: 'spike' }), null); at(k, { x: p.x + 1, y: p.y });
  const hp0 = e.hp; (w as any).crng = () => .99; assert.equal(cmd(w, e, { op: 'disarm', trap: BB.traps[0].id }), null);
  assert.equal(BB.traps.length, 0); assert.ok(e.hp < hp0, 'sprung on the one who failed');
  /* the setter (or the commander) takes his own up; another member may not */
  at(k, p); assert.equal(cmd(w, k, { op: 'trap', kind: 'spike' }), null); at(m, { x: p.x + 1, y: p.y }); at(k, { x: p.x - 1, y: p.y });
  assert.match(cmd(w, m, { op: 'disarm', trap: BB.traps[0].id })!, /Only the one who set it/);
  assert.equal(cmd(w, k, { op: 'disarm', trap: BB.traps[0].id }), null); assert.equal(BB.traps.length, 0); assert.equal(journal(w, 'banner.trap_gone').length, 1);
});

test('BW-08b the saved row, version 4: traps come back; malformed ones are dropped; the living system takes 1 to 4', () => {
  const env = side(1), { BB, list, o } = env, [k] = list;
  BB.addTrap({ side: 'oath', kind: 'saw', x: o.x + 1, y: o.y, sect: 0, by: k.characterId, at: BB.now() });
  BB.addTrap({ side: 'pact', kind: 'explosion', x: o.x + 5, y: o.y, sect: 0, by: k.characterId, at: BB.now() });
  const row = JSON.parse(JSON.stringify(BB.pack()));
  const B2 = new Banner(() => BB.now()); B2.unpack(row);
  assert.deepEqual(B2.traps.map(t => [t.id, t.side, t.kind]), BB.traps.map(t => [t.id, t.side, t.kind]));
  const t3 = B2.addTrap({ side: 'oath', kind: 'spike', x: 0, y: 0, sect: 0, by: k.characterId, at: 1 }); assert.ok(t3.id > Math.max(...BB.traps.map(t => t.id)), 'ids never repeat');
  row.traps.push({ id: 99, side: 'oath', kind: 'boulder', x: 1, y: 1, sect: 0, by: k.characterId, at: 1 }, { id: 98, side: 'x', kind: 'saw', x: 1, y: 1, sect: 0, by: k.characterId, at: 1 }, { id: 97, side: 'oath', kind: 'saw', x: 'a', y: 1, sect: 0, by: 'nobody', at: 1 });
  const B3 = new Banner(() => BB.now()); B3.unpack(row); assert.equal(B3.traps.length, 2);
  const B4 = new Banner(() => BB.now()); B4.unpack({ members: [] }); assert.deepEqual(B4.traps, []);
  const sys = bannerSystem(() => B4); assert.equal(sys.version, 4); sys.restore({ version: 4, data: row }); assert.equal(B4.traps.length, 2);
});

test('BW-08b protocol: trap takes a kind, disarm a trap id', () => {
  const v = (p: any) => { const r = (P as any).parseClient(P.encode('banner', p)); return r.ok ? null : r.message; };
  for (const p of [{ op: 'trap', kind: 'saw' }, { op: 'trap', kind: 'explosion' }, { op: 'disarm', trap: 3 }]) assert.equal(v(p), null, JSON.stringify(p));
  for (const p of [{ op: 'trap' }, { op: 'trap', kind: 'boulder' }, { op: 'trap', kind: 'saw', town: 'mynoc' }, { op: 'disarm', trap: 0 }, { op: 'disarm', trap: 1.5 }, { op: 'disarm' }, { op: 'view', kind: 'saw' }, { op: 'stand', trap: 2 }]) assert.notEqual(v(p), null, JSON.stringify(p));
});

/* spells on hired guards (BW-07 follow-up) */
function guardScene() {
  const env = side(2), { w, BB, move } = env;
  BB.towns.get('mynoc')!.guards = 2; (w as any).bannerGuardsSync('realm');
  const guards = () => [...(w as any).bannerGuards.values()].flatMap((g: any) => g.w.list);
  const g = guards()[0]; const mageCh = () => { const ch = person(true); ch.skills.magery.v = 1000; ch.skills.evaluatingintelligence.v = 1000; ch.int = 100; return ch; };
  const pa = join(w, 'Pat', g.s.x + 4, g.s.y, mageCh()), un = join(w, 'Una', g.s.x + 4, g.s.y + .5, mageCh()); w.step();
  BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null); move(3 * MIN);
  pa.hp = un.hp = 1e6;
  return Object.assign(env, { g, guards, pa, un });
}
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0; };
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };

test('BW-07 spells on a hired guard: a bolt from a sworn enemy lands (his Resisting Spells); anyone else\'s stays held; spells that do not harm stay held', () => {
  const env = guardScene(), { w, g, pa, un, list } = env, [k] = list;
  hold(w, un, 'magery.42'); assert.match(w.cast(un.characterId, { op: 'release', nid: g.nid })!, /Only the sworn enemies/); assert.ok(un.mg.held, 'still held');
  hold(w, k, 'magery.42'); assert.match(w.cast(k.characterId, { op: 'release', nid: g.nid })!, /Only the sworn enemies/, 'not his own side');
  hold(w, pa, 'magery.20'); assert.match(w.cast(pa.characterId, { op: 'release', nid: g.nid })!, /no hold on a guard/); assert.ok(pa.mg.held);
  hold(w, pa, 'magery.42'); const hp0 = g.hp;
  assert.equal(w.cast(pa.characterId, { op: 'release', nid: g.nid }), null); assert.equal(pa.mg.held, null);
  steps(w, Math.ceil(1.2 / MV.STEP)); assert.ok(g.hp < hp0, 'the bolt lands: ' + hp0 + ' -> ' + g.hp);
  assert.equal(g.foe, pa.characterId, 'he turns on the caster');
});

test('BW-07 areas and flasks reach hired guards only from their side\'s sworn enemies; a fallen guard is one fewer at the standard', () => {
  const env = guardScene(), { w, BB, g, pa, un, guards } = env;
  const hp0 = g.hp;
  hold(w, un, 'magery.55'); w.cast(un.characterId, { op: 'release', x: g.s.x, y: g.s.y } as any); w.cast(un.characterId, { op: 'release', nid: un.nid }); steps(w, Math.ceil(1.2 / MV.STEP));
  assert.equal(g.hp, hp0, 'an unsworn meteor shower passes him by');
  /* a cinder flask: the server's flask step with the enemy as thrower */
  const f = { x: g.s.x, y: g.s.y, r: 2, dmg: 30, at: 0 };
  for (const h of (w as any).sideGuardsNear(un, f.x, f.y, f.r)) (w as any).guardHurt(un, h, f.dmg, { k: 'hit', why: 'flask' });
  assert.equal(g.hp, hp0, 'not from the unsworn');
  const hs = (w as any).sideGuardsNear(pa, f.x, f.y, f.r); assert.ok(hs.some((h: any) => h.g === g));
  for (const h of hs) (w as any).guardHurt(pa, h, f.dmg, { k: 'hit', why: 'flask' });
  assert.equal(g.hp, hp0 - 30);
  g.hp = 1; for (const h of (w as any).sideGuardsNear(pa, g.s.x, g.s.y, 1)) (w as any).guardHurt(pa, h, 5, { k: 'hit', why: 'flask' });
  assert.ok(!guards().includes(g), 'he falls'); assert.equal(BB.towns.get('mynoc')!.guards, 1); assert.equal(journal(w, 'banner.guard_slain').length, 1);
});
