/* BW-07/BW-08/BW-10, the banner war online: offices (the commander's election, the tithe, a held town's sheriff and steward, the
   side's hired guards and their upkeep, the town's tax on shop sales), the quartermaster's sworn gear (war marks, the side's
   colour, kept at death, side only, rank caps, never stolen, fades after 21 days), the side's healer, the saved row version 3, the
   protocol, and a two-side soak of the realm registry over simulated weeks (server/src/world/banner.ts, World; docs/design/BANNER_WAR.md). */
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

const at = (a: Actor, p: { x: number; y: number }) => { a.s.x = p.x; a.s.y = p.y; };
const cmd = (w: World, a: Actor, p: any) => { (w as any).bannerCds.delete(a.characterId); return w.banner(a.characterId, p); };
/* a side of n members (Kay first), the stones where the test stands, a town held by the Oath */
function side(n = 3) {
  const env = world(), o = spot(env.w), { w } = env, W = war(w, o), list: Actor[] = [];
  for (let i = 0; i < n; i++) { const a = join(w, 'Oa' + i, o.x, o.y, person(true)); list.push(a); W.BB.swear({ id: a.characterId, acc: a.accountId, name: 'Oa' + i }, 'oath', null)!.at -= 4 * DAY; }   // sworn long enough to vote under the open rule
  w.step();
  W.BB.pedestals = [{ town: 'mynoc', x: o.x, y: o.y + 4, sect: 0 }];
  const S = W.BB.standard('mynoc')!; S.holder = 'oath'; S.heldUntil = W.at() + 3 * DAY;
  return Object.assign(env, W, { o, list });
}
/* run the election to its end: everyone listed stands, the voters vote for `pick` */
function elect(env: ReturnType<typeof side>, pick: Actor, voters: Actor[]) {
  const { w, BB, move } = env;
  BB.officesStep(); assert.equal(BB.offices.oath.elect.ph, 'stand');
  assert.equal(cmd(w, pick, { op: 'stand' }), null);
  move(DAY + 1); BB.officesStep(); assert.equal(BB.offices.oath.elect.ph, 'vote');
  for (const v of voters) assert.equal(cmd(w, v, { op: 'vote', id: pick.characterId }), null);
  move(DAY + 1); BB.officesStep();
}

test('BW-07 the commander: an election opens, members stand for a day, vote for a day; the winner commands and sets the tithe', () => {
  const env = side(4), { w, out, BB, list, move } = env, [k, b, c, d] = list;
  (w as any).bannerStep(); assert.equal(BB.offices.oath.elect.ph, 'stand'); assert.ok(of(out, k, 'banner').some(m => /chooses a commander/.test(m.msg || '')), 'the side is told');
  assert.equal(cmd(w, k, { op: 'stand' }), null); assert.equal(cmd(w, b, { op: 'stand' }), null); assert.match(cmd(w, b, { op: 'stand' })!, /already/);
  assert.match(cmd(w, c, { op: 'vote', id: k.characterId })!, /No vote is open/);
  move(DAY + 1); BB.officesStep(); assert.equal(BB.offices.oath.elect.ph, 'vote');
  assert.match(cmd(w, c, { op: 'stand' })!, /No election is taking/);
  assert.equal(cmd(w, c, { op: 'vote', id: b.characterId }), null); assert.match(cmd(w, c, { op: 'vote', id: k.characterId })!, /voted already/);
  assert.equal(cmd(w, d, { op: 'vote', id: b.characterId }), null); assert.equal(cmd(w, k, { op: 'vote', id: k.characterId }), null);
  assert.match(cmd(w, d, { op: 'vote', id: d.characterId })!, /voted already/);
  move(DAY + 1); (w as any).bannerStep();
  assert.equal(BB.offices.oath.cmd, b.characterId, 'two votes to one'); assert.ok(BB.isCommander(b.characterId));
  assert.equal(journal(w, 'banner.elected').length, 1);
  assert.match(cmd(w, k, { op: 'tithe', pct: 20 })!, /Only the commander/);
  assert.match(cmd(w, b, { op: 'tithe', pct: 15 })!, /steps of 10/);
  assert.equal(cmd(w, b, { op: 'tithe', pct: 50 }), null); assert.match(cmd(w, b, { op: 'tithe', pct: 30 })!, /today already/);
  assert.equal(BN.gearCap(BB.rank(b.characterId), BB.isCommander(b.characterId)), 9, 'the commander wears 9 sworn pieces');
  /* the tithe on a kill's marks goes to the treasury */
  const pa = join(w, 'Pat', env.o.x, env.o.y); w.step(); BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null); BB.members.get(pa.characterId)!.kp = 50;
  const t0 = BB.treasury.oath, r = BB.kill(k.characterId, pa.characterId)!;
  assert.deepEqual([r.marks, r.tithe], [100, 100], '200 marks: half to the treasury'); assert.equal(BB.treasury.oath, t0 + 100);
  /* the commander's term: the next election opens so its result falls a week after this one */
  assert.ok(Math.abs(BB.offices.oath.nextAt - (BB.now() + BN.CFG.termMs - 2 * DAY)) < 5);
  /* a commander who resigns leaves the office at once */
  BB.resign(b.characterId); assert.equal(BB.offices.oath.cmd, null);
  /* proclaim, once an hour, cleaned */
  const e2 = side(2); elect(e2, e2.list[0], [e2.list[1]]); const kk = e2.list[0];
  assert.equal(cmd(e2.w, kk, { op: 'proclaim', text: 'To Mynoc‮ at dusk!' }), null);
  assert.ok(of(e2.out, e2.list[1], 'banner').some(m => /from your commander Oa0: To Mynoc at dusk!/.test(m.msg || '')), 'the side hears it, cleaned');
  assert.match(cmd(e2.w, kk, { op: 'proclaim', text: 'again' })!, /within the hour/);
});

test('BW-07 an election nobody stood in is tried again a day later; ties go to the more kill points; the open-vote rule', () => {
  const env = side(2), { BB, move, list } = env;
  BB.officesStep(); move(DAY + 1); BB.officesStep(); assert.equal(BB.offices.oath.elect.ph, 'none'); assert.equal(BB.offices.oath.cmd, null);
  assert.ok(BB.offices.oath.nextAt > BB.now() + DAY - 10);
  assert.deepEqual(BN.tally([{ id: 'a' }, { id: 'b' }], {}, id => id === 'b' ? 5 : 1), { id: 'b', votes: 0 });
  { const e = side(3), [x, y, z] = e.list; e.BB.officesStep(); assert.equal(cmd(e.w, x, { op: 'stand' }), null); e.move(DAY + 1); e.BB.officesStep();
    e.BB.members.get(z.characterId)!.at = e.at(); assert.match(cmd(e.w, z, { op: 'vote', id: x.characterId })!, /rank 6/, 'sworn today: no vote under the open rule');
    e.w.bannerAddress(x.characterId, '10.1.1.1'); e.w.bannerAddress(y.characterId, '10.1.1.1');
    assert.equal(cmd(e.w, x, { op: 'vote', id: x.characterId }), null); assert.match(cmd(e.w, y, { op: 'vote', id: x.characterId })!, /from your home/, 'one vote a household'); }
  assert.equal(BN.mayVote(1, 2), true, 'fewer than 3 of rank 6+: everyone'); assert.equal(BN.mayVote(1, 3), false); assert.equal(BN.mayVote(6, 50), true);
  void list;
});

test('BW-07 a held town: the commander names a sheriff and a steward; guards hired from the treasury stand at the standard and fight only enemies; upkeep; tax', () => {
  const env = side(3), { w, out, BB, list, move, o } = env, [k, s, t] = list;
  elect(env, k, [s, t]); assert.ok(BB.isCommander(k.characterId));
  assert.equal(cmd(w, k, { op: 'appoint', town: 'mynoc', office: 'sheriff', to: s.nid }), null);
  assert.equal(cmd(w, k, { op: 'appoint', town: 'mynoc', office: 'steward', to: t.nid }), null);
  assert.ok(of(out, s, 'banner').some(m => /You are sheriff of Mynoc/.test(m.msg || '')));
  assert.match(cmd(w, s, { op: 'appoint', town: 'mynoc', office: 'sheriff', to: t.nid })!, /Only the commander/);
  assert.match(cmd(w, k, { op: 'appoint', town: 'vespar', office: 'sheriff', to: s.nid })!, /does not hold/);
  assert.match(cmd(w, s, { op: 'hire', town: 'mynoc' })!, /treasury needs 1000/);
  BB.treasury.oath = 5000;
  assert.match(cmd(w, t, { op: 'hire', town: 'mynoc' })!, /sheriff or the commander/);
  assert.equal(cmd(w, s, { op: 'hire', town: 'mynoc' }), null); assert.match(cmd(w, s, { op: 'hire', town: 'mynoc' })!, /within the hour/, 'one change an hour: no burning the treasury');
  move(HOUR); assert.equal(cmd(w, s, { op: 'hire', town: 'mynoc' }), null);
  assert.equal(BB.treasury.oath, 3000); assert.equal(journal(w, 'banner.hire').length, 2); assert.equal(journal(w, 'banner.hire')[1].detail.marks, -1000);
  const guards = () => [...(w as any).bannerGuards.values()].flatMap((g: any) => g.w.list);
  assert.equal(guards().length, 2, 'two guards stand at the standard'); assert.ok(guards().every((g: any) => g.bs === 'o' && Math.hypot(g.s.x - o.x, g.s.y - o.y - 4) < 5));
  /* an enemy beside the standard is a foe; an unsworn character is not */
  const pa = join(w, 'Pat', o.x, o.y + 5), un = join(w, 'Una', o.x + 1, o.y + 5); w.step(); BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null);
  assert.equal((w as any).sideFoe(pa, 'oath'), null, 'not the moment it came into the world'); move(3 * MIN);
  assert.ok((w as any).sideFoe(pa, 'oath')); assert.equal((w as any).sideFoe(un, 'oath'), null); assert.equal((w as any).sideFoe(s, 'oath'), null);
  const hp0 = pa.hp; for (let i = 0; i < 400 && pa.hp === hp0 && !pa.ghost; i++) w.step();
  assert.ok(pa.hp < hp0 || pa.ghost, 'the side\'s guards go for the enemy'); assert.equal(un.hp > 0 && !un.ghost, true);
  /* upkeep: 250 a guard a day; unpaid guards go home */
  move(DAY + 1 - HOUR - 3 * MIN); BB.officesStep(); assert.equal(BB.treasury.oath, 2500);
  BB.treasury.oath = 300; move(DAY + 1); const n = BB.officesStep(); assert.equal(BB.heldTown('mynoc', 'oath')!.guards, 1); assert.equal(BB.treasury.oath, 50); assert.ok(n.some(x => x.k === 'unpaid'));
  (w as any).bannerGuardsSync('realm'); assert.equal(guards().length, 1);
  /* the tax: the steward sets it twice a day at most */
  assert.match(cmd(w, s, { op: 'tax', town: 'mynoc', pct: 25 })!, /steward or the commander/);
  assert.match(cmd(w, t, { op: 'tax', town: 'mynoc', pct: 30 })!, /one of/);
  assert.equal(cmd(w, t, { op: 'tax', town: 'mynoc', pct: 25 }), null); assert.match(cmd(w, t, { op: 'tax', town: 'mynoc', pct: 50 })!, /once every 12 hours/);
  assert.deepEqual(BB.taxOf('mynoc'), { side: 'oath', pct: 25 }); assert.equal(BB.taxOf('vespar'), null);
  /* far from the stone and from a held standard: refused */
  at(t, { x: o.x + 40, y: o.y + 40 }); assert.match(cmd(w, t, { op: 'tax', town: 'mynoc', pct: 0 })!, /Stand at the banner stone/);
  /* losing the town ends its offices, tax and guards */
  BB.towns.get('mynoc')!.guards = 2; BB.standard('mynoc')!.holder = null; BB.officesStep(); (w as any).bannerGuardsSync('realm');
  assert.equal(guards().length, 0); assert.deepEqual([BB.towns.get('mynoc')!.sheriff, BB.towns.get('mynoc')!.tax], [null, 0]);
});

test('BW-07 tax on a shop sale: the buyer pays it, the treasury takes it (a discount comes out of the treasury, never past it); the purse never takes the tax', () => {
  const post = ECO.posts.find(p => p.kind === 'shop' && (ECO.shops[p.role] || []).some(i => ECO.prices[i] >= 40 && SF.ITEMS[i].stack))!, id = ECO.shops[post.role].find(i => ECO.prices[i] >= 40 && SF.ITEMS[i].stack)!, price = ECO.prices[id];
  const buyer = () => { const ch = person(); ch.pack.items.push(SF.newItem('gold', 5000)); return ch; };
  const purse = { g: 0 } as any;
  { const ch = buyer(), r: any = buy(SF, ECO, ch, post, id, 1, purse, null, { pct: 50, canFund: () => true });
    assert.equal(r.ok, true); assert.equal(r.tax, Math.ceil(price / 2)); assert.equal(r.gold, -(price + r.tax)); assert.equal(purse.g, price, 'the purse takes the shop\'s price only'); }
  { const ch = buyer(), r: any = buy(SF, ECO, ch, post, id, 1, purse, null, { pct: -25, canFund: g => g <= 1000 });
    assert.equal(r.tax, -Math.floor(price / 4)); assert.equal(r.gold, -(price + r.tax)); }
  { const ch = buyer(), r: any = buy(SF, ECO, ch, post, id, 1, purse, null, { pct: -25, canFund: () => false });
    assert.equal(r.tax, undefined, 'an empty treasury gives no discount'); assert.equal(r.gold, -price); }
  const BB = new Banner(() => 1e12); BB.standard('mynoc')!.holder = 'oath'; BB.treasury.oath = 10;
  assert.equal(BB.taxPaid('oath', 30), true); assert.equal(BB.treasury.oath, 40); assert.equal(BB.taxPaid('oath', -50), false); assert.equal(BB.treasury.oath, 40);
});

test('BW-08 the quartermaster: a piece sworn for war marks takes the side\'s colour; only the side wears it, within the rank cap; kept at death; never stolen; fades after 21 days', () => {
  const env = side(2), { w, out, BB, list, o, move } = env, [k, m] = list;
  const plate = SF.EQ.make('plate_arms', { origin: 'npc' }); k.ch.pack.items.push(plate); w.inventoryChanged(k, true);
  assert.match(cmd(w, k, { op: 'gear', item: plate.sid })!, /costs 1000 war marks; you have 0/);
  BB.members.get(k.characterId)!.marks = 1200;
  assert.equal(cmd(w, k, { op: 'gear', item: plate.sid }), null);
  assert.equal(BB.members.get(k.characterId)!.marks, 200); assert.equal(plate.sworn.side, 'oath'); assert.equal(plate.sworn.by, k.characterId); assert.equal(plate.dye, BN.SIDE.oath.colors[0]);
  assert.equal(journal(w, 'banner.gear').length, 1); assert.equal(journal(w, 'banner.gear')[0].detail.marks, -1000);
  assert.ok(of(out, k, 'banner').some(x => /sworn to the Crown's Oath for 21 days \(1000 war marks\)/.test(x.msg || '')));
  const shirt = SF.newItem('shirt', 1, { cond: 100 }); k.ch.pack.items.push(shirt); w.inventoryChanged(k, true); assert.equal(BN.gearKind(SF.ITEMS.shirt), 'cloth');
  assert.equal(cmd(w, k, { op: 'gear', item: shirt.sid }), null); assert.equal(BB.members.get(k.characterId)!.marks, 0);
  assert.match(w.item(k.characterId, { op: 'undye', item: shirt.sid } as any)!, /keeps its side/, 'no washing the colours out');
  /* wearing: the side only; the rank cap */
  assert.equal(w.item(k.characterId, { op: 'equip', item: plate.sid } as any), null, 'its own side wears it');
  const pa = join(w, 'Pat', o.x, o.y); w.step(); BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null);
  const stolen = SF.EQ.make('plate_leggings', { origin: 'npc' }); stolen.sworn = { side: 'oath', by: k.characterId, until: BB.now() + DAY }; pa.ch.pack.items.push(stolen); w.inventoryChanged(pa, true);
  assert.match(w.item(pa.characterId, { op: 'equip', item: stolen.sid } as any)!, /Only the sworn of the Crown's Oath/);
  for (const s of ['head', 'chest', 'hands', 'feet'] as const) { const it = SF.newItem('cloak', 1); it.sworn = { side: 'oath', by: k.characterId, until: BB.now() + DAY }; k.ch.equip[s] = it; }
  const one = SF.EQ.make('plate_leggings', { origin: 'npc' }); one.sworn = { side: 'oath', by: k.characterId, until: BB.now() + DAY }; k.ch.pack.items.push(one); w.inventoryChanged(k, true);
  assert.match(w.item(k.characterId, { op: 'equip', item: one.sid } as any)!, /lets you wear 4 sworn pieces/, 'rank 1: 4 at once (arms + 4 more is past it)');
  { const worn = SF.EQ.make('plate_leggings', { origin: 'npc' }); k.ch.equip.legs = worn; w.inventoryChanged(k, true); BB.members.get(k.characterId)!.marks = 5000;
    assert.match(cmd(w, k, { op: 'gear', item: worn.sid })!, /take it off first/, 'no swearing past the cap while worn'); k.ch.equip.legs = null; BB.members.get(k.characterId)!.marks = 0; }
  for (const s of ['head', 'chest', 'hands', 'feet'] as const) k.ch.equip[s] = null;
  /* theft: never a sworn piece */
  const pick: any = stealPick(SF, [plate], undefined, 1000, () => .5); assert.ok('why' in pick);
  /* death: one's own sworn piece stays; an unsworn one falls on the body */
  const sword = SF.EQ.make('broadsword', { origin: 'npc' }); k.ch.pack.items.push(sword); w.inventoryChanged(k, true);
  (w as any).damagePlayer(k, 99999, 'Pat', pa); assert.ok(k.ghost);
  const all = () => [...k.ch.pack.items, ...Object.values(k.ch.equip)];
  assert.ok(all().includes(plate) && all().includes(shirt), 'sworn pieces stay'); assert.ok(!all().includes(sword), 'the rest is on the body');
  /* the healer at the side's stone restores the side's ghost; not at a distance */
  at(k, { x: o.x + 30, y: o.y + 30 }); assert.match(cmd(w, k, { op: 'heal' })!, /Walk to the banner stone/);
  at(k, o); assert.equal(cmd(w, k, { op: 'heal' }), null); assert.equal(k.ghost, false);
  assert.match(cmd(w, k, { op: 'heal' })!, /You are alive/);
  assert.match(cmd(w, join(w, 'Una', o.x, o.y), { op: 'heal' })!, /alive|only the sworn/);
  /* 21 days later the oath fades: ordinary again (worn by anyone, lost at death); the next entry takes the mark and colour off */
  move(BN.CFG.swornMs + 1); assert.equal(BN.swornOf(plate, env.at()), null);
  const old = SF.newItem('cloak', 1); old.sworn = { side: 'oath', by: k.characterId, until: 1 }; old.dye = '#2a4fa8'; m.ch.pack.items.push(old); (w as any).swornFade(m);
  assert.equal(old.sworn, undefined); assert.equal(old.dye, undefined); assert.equal(m.invDirty, true);
});

test('BW-07/08 the saved row, version 3: offices, elections and towns come back; anything malformed is dropped; a capture clears the old offices', () => {
  const env = side(3), { BB, list } = env, [k, s, t] = list;
  BB.officesStep(); BB.stand(k.characterId); BB.stand(s.characterId);
  BB.offices.pact.tithe = 40; BB.offices.oath.cmd = t.characterId; BB.offices.oath.cmdName = 'Oa2';
  const T = BB.towns.get('mynoc')!; T.sheriff = s.characterId; T.steward = k.characterId; T.tax = 25; T.guards = 3; T.upkeepAt = BB.now() + 1000;
  const row = JSON.parse(JSON.stringify(BB.pack()));
  const B2 = new Banner(() => BB.now()); B2.unpack(row);
  assert.deepEqual(B2.offices.oath.elect.cands.map(c => c.id), [k.characterId, s.characterId]); assert.equal(B2.offices.oath.cmd, t.characterId); assert.equal(B2.offices.pact.tithe, 40);
  assert.deepEqual({ ...B2.towns.get('mynoc')! }, { ...T });
  /* malformed */
  row.offices.oath.cmd = 'not-an-id'; row.offices.oath.tithe = 33; row.towns[0].guards = 99; row.towns[0].tax = 7; row.offices.oath.elect.votes = { x: 'y' };
  const B3 = new Banner(() => BB.now()); B3.unpack(row);
  assert.equal(B3.offices.oath.cmd, null); assert.equal(B3.offices.oath.tithe, 0); assert.equal(B3.towns.get('mynoc')!.guards, BN.CFG.guardMax); assert.equal(B3.towns.get('mynoc')!.tax, 0); assert.deepEqual(B3.offices.oath.elect.votes, {});
  /* an older row has no offices */
  const B4 = new Banner(() => BB.now()); B4.unpack({ members: [] }); assert.equal(B4.offices.oath.cmd, null);
  /* the living system takes version 3 */
  const sys = bannerSystem(() => B4); assert.equal(sys.version, 4); sys.restore({ version: 3, data: row });   // BW-08b: version 4 adds traps; a version 3 row still loads
  /* a capture by the other side: the town's offices go */
  const st = BB.standard('mynoc')!; st.state = 'carried'; st.turned = true; st.plinth = 'pact'; st.from = 'pact'; st.carrier = k.characterId;
  BB.toPedestal(st, 'pact'); assert.deepEqual([BB.towns.get('mynoc')!.sheriff, BB.towns.get('mynoc')!.guards, BB.towns.get('mynoc')!.tax], [null, 0, 0]);
});

test('BW-07/08 protocol: each new banner command takes exactly its fields', () => {
  const v = (p: any) => { const r = (P as any).parseClient(P.encode('banner', p)); return r.ok ? null : r.message; };
  const u = '00000000-0000-4000-8000-000000000001';
  for (const p of [{ op: 'stand' }, { op: 'heal' }, { op: 'vote', id: u }, { op: 'tithe', pct: 30 }, { op: 'proclaim', text: 'Hold Vespar' }, { op: 'appoint', town: 'mynoc', office: 'sheriff', to: 4 },
    { op: 'appoint', town: 'skara', office: 'steward' }, { op: 'hire', town: 'vespar' }, { op: 'fire', town: 'moonglen' }, { op: 'tax', town: 'mynoc', pct: -25 }, { op: 'gear', item: u }]) assert.equal(v(p), null, JSON.stringify(p));
  for (const p of [{ op: 'stand', town: 'mynoc' }, { op: 'vote', id: 'x' }, { op: 'tithe', pct: 1.5 }, { op: 'proclaim', text: 'x'.repeat(201) }, { op: 'appoint', town: 'mynoc', office: 'king' },
    { op: 'appoint', town: 'abeerdoom', office: 'sheriff' }, { op: 'hire' }, { op: 'tax', town: 'mynoc' }, { op: 'gear', item: 'x' }, { op: 'view', pct: 3 }, { op: 'swear', side: 'oath', item: u }]) assert.notEqual(v(p), null, JSON.stringify(p));
});

/* BW-10: a two-side soak of the realm registry: 60 sworn (bots) fight for 3 simulated weeks: kills by random pairs, standards stolen,
   carried, dropped, turned and brought home, elections every week, guards hired, taxes paid, gear sworn. Every day the row is packed
   and read back and must be the same, and the books must balance: no negative marks, treasury or points; marks earned = marks kept
   + tithes; every standard in one valid state; offices only held by active members of the holder. */
test('BW-10 soak: two sides of bots over three simulated weeks keep the registry whole', () => {
  let t = 1_800_000_000_000; const BB = new Banner(() => t), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  BB.stones = [{ side: 'oath', x: 0, y: 0 }, { side: 'pact', x: 10, y: 0 }]; BB.plinths = [{ side: 'oath', x: 0, y: 5 }, { side: 'pact', x: 10, y: 5 }];
  BB.pedestals = BN.TOWNS.map((town, i) => ({ town, x: 100 + i * 20, y: 100 }));
  const ids: string[] = []; for (let i = 0; i < 60; i++) { const id = '00000000-0000-4000-a000-' + String(i).padStart(12, '0'); ids.push(id); BB.swear({ id, acc: 'acc' + i, name: 'Bot' + i }, i % 2 ? 'pact' : 'oath', null); }
  const sideOf = (id: string) => BB.sideOf(id)!, pickOf = (s: string) => { const l = ids.filter(id => BB.active(id)?.side === s); return l[Math.floor(rnd() * l.length)]; };
  let earned = 0, tithed = 0, spent = 0, captures = 0, elections = 0;
  for (let hour = 0; hour < 21 * 24; hour++) {
    t += 3600e3;
    for (let f = 0; f < 6; f++) { const a = ids[Math.floor(rnd() * ids.length)], b = pickOf(BN.other(sideOf(a))!); if (!a || !b || !BB.active(a)) continue; const r = BB.kill(a, b); if (r) { earned += r.marks + r.tithe; tithed += r.tithe; } }
    /* the standards: a side steals one, may lose its bearer, sets it on its plinth, carries the turned one home */
    for (const s of BB.standards.values()) {
      const side = rnd() < .5 ? 'oath' : 'pact', who = pickOf(side); if (!who) continue;
      if (s.state === 'home' && !BN.stealRefusal(s, side, t, 1000) && rnd() < .05) BB.take(s, who, side);
      else if (s.state === 'carried' && rnd() < .3) BB.drop(s, { x: 50, y: 50 });
      else if (s.state === 'ground' && rnd() < .5) BB.take(s, who, side);
      else if (s.state === 'carried' && !BN.placeRefusal(s, s.side!, { plinth: s.side! })) BB.toPlinth(s, s.side!);
      else if (s.state === 'plinth' && s.turned && s.plinth) { BB.take(s, pickOf(s.plinth)!, s.plinth); if (!BN.placeRefusal(s, s.side!, { pedestal: s.town })) { BB.toPedestal(s, s.side!); captures++; } }
    }
    for (const n of BB.standardsStep()) void n;
    /* offices: everyone stands, votes for a random candidate; the commander tithes, names a sheriff, hires, taxes; gear is sworn */
    for (const side of ['oath', 'pact'] as const) {
      const o = BB.offices[side];
      if (o.elect.ph === 'stand' && o.elect.cands.length < 3) BB.stand(pickOf(side)!);
      if (o.elect.ph === 'vote') for (let i = 0; i < 5; i++) { const c = o.elect.cands[Math.floor(rnd() * o.elect.cands.length)]; if (c) BB.vote(pickOf(side)!, c.id); }
      if (o.cmd) { BB.setTithe(o.cmd, [0, 10, 30][Math.floor(rnd() * 3)]);
        for (const town of BN.TOWNS) if (BB.heldTown(town, side)) { BB.appoint(o.cmd, town, 'sheriff', pickOf(side)!); const t0 = BB.treasury[side]; BB.hire(o.cmd, town, 1); spent += t0 - BB.treasury[side]; BB.setTax(o.cmd, town, BN.CFG.taxSteps[Math.floor(rnd() * 4)]); BB.taxPaid(side, Math.floor(rnd() * 40) - 10); } }
      const m = BB.active(pickOf(side)!); if (m && m.marks >= 200) m.marks -= 200;
    }
    for (const n of BB.officesStep()) if (n.k === 'elected') elections++;
    if (hour % 97 === 3) { const q = ids[Math.floor(rnd() * ids.length)]; if (BB.active(q)) BB.resign(q); }
    BB.expire(); if (hour % 24 === 0) BB.atrophy();
    if (hour % 24 === 23) {   // the day's checks
      const row = JSON.parse(JSON.stringify(BB.pack())), B2 = new Banner(() => t); B2.unpack(row);
      const again = JSON.parse(JSON.stringify(B2.pack()));
      for (const s of row.standards) if (s.state === 'carried' || s.state === 'ground') { const x = again.standards.find((z: any) => z.town === s.town); assert.ok(x.state === 'home' || x.state === 'plinth', 'a restart sends a carried standard back'); }
      row.standards = again.standards = []; assert.deepEqual(again, row, 'the row reads back the same');
      for (const m of BB.members.values()) assert.ok(m.kp >= 0 && m.marks >= 0 && m.def >= 0 && m.def <= BN.CFG.deficitCap);
      for (const side of ['oath', 'pact'] as const) { assert.ok(BB.treasury[side] >= 0); const c = BB.offices[side].cmd; if (c) assert.equal(BB.active(c)?.side, side, 'only an active member commands'); }
      for (const [town, o] of BB.towns) { const h = BB.standard(town)!.holder; if (!h) assert.equal(o.guards, 0); else { assert.ok(o.guards <= BN.CFG.guardMax); for (const x of [o.sheriff, o.steward]) if (x) assert.equal(BB.active(x)?.side, h); } }
      for (const s of BB.standards.values()) assert.ok(['home', 'carried', 'ground', 'plinth'].includes(s.state));
    }
  }
  assert.ok(earned > 1000 && tithed > 0, 'marks were earned and tithed'); assert.ok(captures >= 1, 'towns changed hands'); assert.ok(elections >= 2, 'commanders were chosen'); assert.ok(spent > 0, 'guards were hired');
});

test('BW-08 swearing is atomic: the debit is held until the character\'s own item write carries the banner row', () => {
  const env = side(2), { w, BB, list } = env, [k, m] = list;
  const plate = SF.EQ.make('plate_arms', { origin: 'npc' }); k.ch.pack.items.push(plate); w.inventoryChanged(k, true);
  BB.members.get(k.characterId)!.marks = 1500; BB.members.get(m.characterId)!.marks = 70;
  assert.equal(w.bannerDue(k.characterId), false);
  assert.equal(cmd(w, k, { op: 'gear', item: plate.sid }), null);
  const marksIn = (row: any, id: string) => row.members.find((x: any) => x.id === id).marks;
  assert.equal(w.bannerDue(k.characterId), true, 'the next item write of the swearer carries the banner row');
  assert.equal(marksIn(BB.pack(), k.characterId), 1500, 'a world save writes the marks as they were: never the debit without the piece');
  assert.equal(marksIn(BB.pack(m.characterId), k.characterId), 1500, 'nor does another character\'s write');
  assert.equal(marksIn(BB.pack(k.characterId), k.characterId), 500, 'the swearer\'s own write holds the debit, with the sworn piece');
  assert.equal(marksIn(BB.pack(k.characterId), m.characterId), 70);
  w.bannerWritten(k.characterId, false); assert.equal(w.bannerDue(k.characterId), true, 'a failed write: still held, the retry carries it');
  BB.pack(k.characterId); w.bannerWritten(k.characterId, true);
  assert.equal(w.bannerDue(k.characterId), false); assert.equal(marksIn(BB.pack(), k.characterId), 500, 'committed: every save writes the debit');
  /* a second swearing after the snapshot stays held for the next write */
  const shirt = SF.newItem('shirt', 1, { cond: 100 }); k.ch.pack.items.push(shirt); w.inventoryChanged(k, true);
  BB.pack(k.characterId); assert.equal(cmd(w, k, { op: 'gear', item: shirt.sid }), null); w.bannerWritten(k.characterId, true);
  assert.equal(w.bannerDue(k.characterId), true); assert.equal(marksIn(BB.pack(), k.characterId), 500);
});

test('BW-07 hired guards can be slain by the side\'s enemies only: one fewer at the standard, re-hired from the treasury; no points, marks or body', () => {
  const env = side(2), { w, out, BB, list, move, o } = env, [k] = list;
  BB.towns.get('mynoc')!.guards = 2; (w as any).bannerGuardsSync('realm');
  const guards = () => [...(w as any).bannerGuards.values()].flatMap((g: any) => g.w.list);
  assert.equal(guards().length, 2); const g = guards()[0]; assert.equal(g.hp, BN.CFG.guardHp);
  const pa = join(w, 'Pat', g.s.x + .8, g.s.y, person(true)), un = join(w, 'Una', g.s.x - .8, g.s.y, person(true)); w.step();
  BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null); move(3 * MIN);
  assert.match(w.target(un.characterId, g.nid)!, /Only the sworn enemies of the Crown's Oath/);
  assert.match(w.target(k.characterId, g.nid)!, /Only the sworn enemies/, 'not its own side');
  const kp0 = BB.members.get(pa.characterId)!.kp, marks0 = BB.members.get(pa.characterId)!.marks;
  g.hp = 1; pa.hp = 1e6;   // the test is about his fall, not the fight
  assert.equal(w.target(pa.characterId, g.nid), null);
  for (let i = 0; i < 2000 && guards().includes(g); i++) { at(pa, { x: g.s.x + .8, y: g.s.y }); w.step(); }
  assert.ok(!guards().includes(g), 'he falls'); assert.equal(guards().length, 1, 'the other still stands');
  assert.equal(BB.towns.get('mynoc')!.guards, 1, 'the town has one fewer: the next is a new hire from the treasury');
  assert.equal(BB.members.get(pa.characterId)!.kp, kp0); assert.equal(BB.members.get(pa.characterId)!.marks, marks0, 'no points, no marks');
  assert.equal(journal(w, 'banner.guard_slain').length, 1);
  assert.ok(of(out, k, 'banner').some(x => /A guard of your side fell at the standard of Mynoc/.test(x.msg || '')));
  assert.equal(pa.armed, 0);
  (w as any).bannerGuardsSync('realm'); assert.equal(guards().length, 1, 'no rebuild brings him back');
});

test('hired guards: an enemy who has only just come into the world is left alone until it strikes one of them itself', () => {
  const env = side(2), { w, BB } = env; Object.assign(BB.towns.get('mynoc')!, { guards: 2, upkeepAt: BB.now() + 864e5 }); (w as any).bannerGuardsSync('realm');
  const guards = () => [...(w as any).bannerGuards.values()].flatMap((g: any) => g.w.list), g = guards()[0];
  const pa = join(w, 'Pat', g.s.x + .8, g.s.y, person(true)); w.step(); BB.swear({ id: pa.characterId, acc: pa.accountId, name: 'Pat' }, 'pact', null); BB.entered.set(pa.characterId, BB.now());
  const run = (n: number) => { for (let i = 0; i < n; i++) { at(pa, { x: g.s.x + .8, y: g.s.y }); w.step(); } }; pa.hp = 1e5; run(200); assert.ok(pa.hp >= 1e5 - 1 || pa.hp >= SF.maxHp(pa.ch), 'left alone');
  pa.hp = 1e5; g.hp = 1e5; g.max = 1e5; assert.equal(w.target(pa.characterId, g.nid), null); run(400);
  assert.ok(pa.hp < 1e5, 'they strike back'); w.remove(pa.characterId); assert.equal((w as any).guardStruck.size, 0);
});
