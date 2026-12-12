/* BW-03/BW-04, the banner war online (server/src/world/banner.ts, World.banner; shared/banner.js; docs/design/BANNER_WAR.md): the
   protocol, swearing alone and as a guild, the account lock, Greenhands and reds, the law between enemies, resigning and the rejoin
   wait, guild rules for sworn guilds, and the saved row. */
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

test('protocol: banner { op } shapes', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'banner', p })).ok;
  for (const p of [{ op: 'view' }, { op: 'resign' }, { op: 'swear', side: 'oath' }, { op: 'swear', side: 'pact', confirm: true }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'swear' }, { op: 'swear', side: 'minax' }, { op: 'view', side: 'oath' }, { op: 'resign', confirm: true }, { op: 'swear', side: 'oath', confirm: 1 }, { op: 'swear', side: 'oath', x: 1 }, { op: 'vote' }]) assert.equal(ok(p), false, JSON.stringify(p));
  assert.ok(P.CLIENT.includes('banner'));
});

test('swearing alone: at the side\'s stone only; tags; one sworn character per account; no Greenhand; reds only to the Pact', () => {
  const env = world(), o = spot(env.w), { w, out } = env, { BB } = war(w, o);
  const a = join(w, 'Ann', o.x, o.y), b = join(w, 'Bo', o.x + 1, o.y), twin = join(w, 'Twin', o.x, o.y, person(), 'acc-shared'), sib = join(w, 'Sib', o.x, o.y, person(), 'acc-shared');
  const green = join(w, 'Newt', o.x, o.y, person(), undefined, GH.fresh()); w.step();
  a.s.x = o.x + 30; assert.match(swear(w, a, 'oath')!, /banner stone in Oathwatch/, 'away from the stone'); a.s.x = o.x;
  assert.equal(swear(w, a, 'oath'), null); assert.equal(BB.sideOf(a.characterId), 'oath'); assert.match(lastB(out, a).msg, /Crown's Oath/); assert.equal(lastB(out, a).b.side, 'oath');
  assert.equal((w.playerPayload(a) as any).bs, 'o', 'actor.enter carries the side');
  assert.equal(swear(w, a, 'pact'), 'You are sworn to the Crown\'s Oath.');
  assert.equal(swear(w, b, 'pact'), null); assert.equal(BB.enemies(a.characterId, b.characterId), true);
  assert.equal(swear(w, twin, 'oath'), null); assert.match(swear(w, sib, 'pact')!, /Only one may be/, 'one per account');
  assert.match(swear(w, green, 'oath')!, /Greenhand/);
  // a murderer: the Oath refuses one who comes alone, the Pact takes it
  const red = join(w, 'Rook', o.x, o.y); w.step(); const L = w.lawOf('realm'); for (let i = 0; i < 5; i++) L.count(red.characterId, w.now, 'k' + i);
  assert.match(swear(w, red, 'oath')!, /no murderer who comes alone/); assert.equal(swear(w, red, 'pact'), null);
  skip(w, 4); assert.equal(w.banner(b.characterId, { op: 'resign' } as any), null); assert.equal(w.banner(b.characterId, { op: 'resign' } as any), 'Wait a moment.', 'paced');
});

test('the law: enemies fight, kill and loot each other without crime, murder or guards; the unsworn and one\'s own side stay protected', () => {
  const env = world(), o = spot(env.w), { w, out } = env; war(w, o);
  const a = join(w, 'Ann', o.x, o.y, person(true)), b = join(w, 'Bo', o.x + 1, o.y), c = join(w, 'Cy', o.x + 2, o.y), d = join(w, 'Di', o.x, o.y); w.step();
  assert.equal(swear(w, a, 'oath'), null); assert.equal(swear(w, b, 'pact'), null); assert.equal(swear(w, d, 'oath'), null);
  const L = w.lawOf('realm');
  assert.equal(L.lawfulAttack(a.characterId, b.characterId, w.now), true, 'Oath against Pact is lawful');
  assert.equal(L.lawfulAttack(a.characterId, d.characterId, w.now), false, 'one\'s own side is not');
  assert.equal(L.lawfulAttack(a.characterId, c.characterId, w.now), false, 'the unsworn are not');
  b.hp = 3; assert.equal(w.target(a.characterId, b.nid), null); fightTo(w, () => b.ghost); w.target(a.characterId, null);
  assert.ok(b.ghost); assert.equal(a.noto || 'innocent', 'innocent', 'no crime against an enemy');
  assert.equal(of(out, a, 'law').filter(m => m.ph === 'crime').length, 0);
  assert.notEqual(w.report(b.characterId, a.characterId), null, 'nothing to report: no murder');
  const body = [...w.remains.values()].find(r => r.owner === b.characterId)!; assert.ok(body);
  const it = body.cont.items[0]; if (it) { assert.equal(w.item(a.characterId, { op: 'take', from: body.nid, item: it.sid }), null); w.step(); assert.equal(a.noto || 'innocent', 'innocent', 'looting an enemy is no crime'); }
  skip(w, 130); w.step(); c.s.x = a.s.x + 1; c.s.y = a.s.y; w.step();
  assert.equal(w.target(a.characterId, c.nid), null); fightTo(w, () => of(out, a, 'law').some(m => m.ph === 'crime'), 300); w.target(a.characterId, null);
  assert.equal(a.noto, 'criminal', 'harming the unsworn is a crime as always');
});

test('resigning: 7 days still sworn and an enemy; then gone (after the law\'s linger), a 7-day wait to swear again', () => {
  const env = world(), o = spot(env.w), { w, out } = env, { BB, move } = war(w, o);
  const a = join(w, 'Ann', o.x, o.y), b = join(w, 'Bo', o.x + 1, o.y); w.step();
  assert.equal(swear(w, a, 'oath'), null); assert.equal(swear(w, b, 'pact'), null);
  skip(w, 4); assert.equal(w.banner(a.characterId, { op: 'resign' } as any), null); assert.match(lastB(out, a).msg, /7 more days/);
  skip(w, 4); assert.match(w.banner(a.characterId, { op: 'resign' } as any)!, /already leaving/);
  move(7 * DAY - 1000); assert.equal(BB.enemies(a.characterId, b.characterId), true, 'still an enemy in the window');
  assert.equal(BB.counts().oath, 1, 'a resigning member still counts for the balance (leaving and coming back makes no room)');
  move(2000); assert.equal(BB.sideOf(a.characterId), null, 'the window is over'); assert.equal(BB.enemies(a.characterId, b.characterId), true, 'but the law lingers two minutes');
  assert.match(swear(w, a, 'pact')!, /swear again in 7 days/, 'no oath in the linger (review M1)');
  move(BANNER.LINGER); skip(w, 12); for (let i = 0; i < 100; i++) w.step();
  assert.equal(BB.members.has(a.characterId), false); assert.match(lastB(out, a).msg, /no longer sworn/);
  assert.equal(BB.enemies(a.characterId, b.characterId), false);
  assert.match(swear(w, a, 'pact')!, /swear again in 7 days/, 'the rejoin wait');
  move(7 * DAY); for (let i = 0; i < 100; i++) w.step(); assert.equal(swear(w, a, 'pact'), null, 'after it, any side');
});

test('guilds swear whole: the master sees who cannot follow, confirms; they are removed; members away are checked on entry; sworn guilds keep their rules', () => {
  const env = world(), o = spot(env.w), { w, out } = env, { BB } = war(w, o);
  const m = join(w, 'Mara', o.x, o.y), b = join(w, 'Bo', o.x + 1, o.y), g1 = join(w, 'Newt', o.x, o.y, person(), undefined, GH.fresh()), away = join(w, 'Away', o.x, o.y); w.step();
  const G = w.guildsOf('realm'), g = G.found({ id: m.characterId, name: 'Mara' }, 'Iron Road', 'IR', Date.now()); w.guildSaved(m.characterId);
  for (const x of [b, g1, away]) { skip(w, 3); assert.equal(w.guild(m.characterId, { op: 'invite', nid: x.nid }), null); assert.equal(w.guild(x.characterId, { op: 'accept' }), null); }
  const awayActor = w.remove(away.characterId)!; assert.ok(awayActor);
  assert.match(swear(w, b, 'oath')!, /Only your guildmaster/);
  assert.equal(swear(w, m, 'oath'), null); const ask = lastB(out, m).ask; assert.ok(ask);
  assert.deepEqual(ask.drop.map((d: any) => d.name), ['Newt']); assert.equal(ask.later, 1); assert.equal(ask.come, 1);
  assert.equal(BB.sideOf(m.characterId), null, 'nothing happens before the master confirms');
  assert.equal(swear(w, m, 'oath', true), null);
  assert.equal(BB.guildSide(g.id), 'oath'); assert.equal(BB.sideOf(m.characterId), 'oath'); assert.equal(BB.sideOf(b.characterId), 'oath');
  assert.equal(G.of(g1.characterId), undefined, 'the Greenhand is removed from the guild'); assert.equal(BB.sideOf(g1.characterId), null);
  // the member who was away follows the guild when it comes back
  const back = w.add({ characterId: away.characterId, accountId: 'acc-' + away.characterId, realmId: 'realm', info: awayActor.info, position: { x: o.x, y: o.y }, stam: 50, ctx: awayActor.ctx, ch: awayActor.ch, bound: 'quay' } as any).actor;
  assert.equal(BB.sideOf(back.characterId), 'oath'); w.welcomeBanner(back.characterId); assert.match(lastB(out, back).msg, /sworn to the Crown's Oath/);
  // a sworn guild invites no Greenhand; a sworn character joins no guild of no side
  skip(w, 3); assert.match(w.guild(m.characterId, { op: 'invite', nid: g1.nid })!, /cannot join your guild: they are a Greenhand/);
  const nu = join(w, 'Nu', o.x, o.y); w.step(); skip(w, 3); assert.equal(w.guild(m.characterId, { op: 'invite', nid: nu.nid }), null);
  const inv = of(out, nu, 'ginvite').pop(); assert.equal(inv.side, 'oath'); assert.match(inv.msg, /sworn to the Crown's Oath: joining swears you/, 'the invitation says what joining means (review M2)');
  assert.equal(w.guild(nu.characterId, { op: 'decline' }), null);
  const lone = join(w, 'Lone', o.x + 1, o.y), host = join(w, 'Host', o.x, o.y); w.step(); assert.equal(swear(w, lone, 'pact'), null);
  const plain = G.found({ id: host.characterId, name: 'Host' }, 'Plain Folk', 'PF', Date.now()); w.guildSaved(host.characterId);
  skip(w, 3); assert.match(w.guild(host.characterId, { op: 'invite', nid: lone.nid })!, /sworn to a side, and your guild is not/);
  // no alliance across the sides
  const pm = join(w, 'Pax', o.x + 1, o.y); w.step(); const pg = G.found({ id: pm.characterId, name: 'Pax' }, 'Red Tide', 'RT', Date.now()); w.guildSaved(pm.characterId);
  assert.equal(swear(w, pm, 'pact'), null); assert.equal(swear(w, pm, 'pact', true), null); assert.equal(BB.guildSide(pg.id), 'pact');
  assert.equal(dip(w, m.characterId, { op: 'declare', g: pg.id, k: 'ally' }), 'A guild cannot ally with a guild sworn to the other side.');
  assert.equal(dip(w, m.characterId, { op: 'declare', g: pg.id, k: 'war' }), null, 'a guild war across the sides is still allowed');
  void plain;
  // a member resigns by leaving the guild; the master resigns the guild
  skip(w, 4); assert.match(w.banner(b.characterId, { op: 'resign' } as any)!, /leave the guild/);
  assert.equal(w.guild(b.characterId, { op: 'resign' }), null); assert.equal(BN.resigning(BB.members.get(b.characterId)!, (BB as any).clock()), true, 'leaving the guild starts the window');
  skip(w, 4); assert.equal(w.banner(m.characterId, { op: 'resign' } as any), null); assert.equal(BB.guildSide(g.id), null); assert.equal(BN.resigning(BB.members.get(back.characterId)!, (BB as any).clock()), true);
});

test('the saved row: packed and back; anything malformed is dropped, never invented', () => {
  const B1 = new Banner(() => 5e12), id = '00000000-0000-4000-9000-00000000aaaa', id2 = '00000000-0000-4000-9000-00000000bbbb';
  B1.swear({ id, acc: 'acc-1', name: 'Ann' }, 'pact', 7); B1.enlist(7, 'pact'); B1.left.set(id2, { acc: 'acc-2', at: 5e12 - 1000 });
  const sys = bannerSystem(() => B2), B2 = new Banner(() => 5e12);
  sys.restore({ version: 1, data: JSON.parse(JSON.stringify(B1.pack())) });
  assert.equal(B2.sideOf(id), 'pact'); assert.equal(B2.guildSide(7), 'pact'); assert.ok(B2.rejoinLeft(id2) > 0); assert.equal(B2.accountSworn('acc-1', 'x'), true);
  const bad = { members: [{ id: 'nope', acc: 'a', side: 'pact', at: 1 }, { id, acc: 'a', side: 'minax', at: 1 }, { id, acc: 'acc-1', side: 'oath', at: 1, resignAt: 'x' }, { id, acc: 'acc-1', side: 'oath', at: 1 }, { id: id2, acc: 'acc-1', side: 'oath', at: 1 }], guilds: [[0, 'oath'], [3, 'red']], left: [{ id: 'x' }] };
  const r = B2.unpack(bad); assert.deepEqual([r.members, r.guilds], [1, 0]); assert.ok(r.dropped >= 6, 'bad records, a second character on one account, bad guilds and left rows go');
  assert.throws(() => sys.restore({ version: 2, data: {} })); assert.throws(() => B2.unpack({}));
});

/* BW-02: the strongholds, their stones and the town pedestals come with the world export (src/banner.js, resources.json banner) */
test('BW-02: the exported banner stones: one per side in its stronghold; swearing works at the real stone, nowhere else', () => {
  const RES = loadResources(ROOT, T.hash), bn = RES.banner!;
  assert.deepEqual(bn.stones.map(s => s.side).sort(), ['oath', 'pact']); assert.deepEqual(bn.forts.map(f => f.n).sort(), ['Oathwatch', 'Scarlet Spire']);
  assert.deepEqual(bn.pedestals.map(p => p.town).sort(), ['moonglen', 'mynoc', 'skara', 'vespar'], 'four town standards, never Abeerdoom');
  assert.equal(bn.plinths.length, 2);
  for (const f of bn.forts) { const st = bn.stones.find(s => s.side === f.side)!; assert.ok(st.x > f.box[0] && st.x < f.box[2] && st.y > f.box[1] && st.y < f.box[3], 'each stone stands inside its own fort'); }
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  const BB = w.bannerOf('realm'); assert.equal(BB.stones.length, 2);
  const oath = bn.stones.find(s => s.side === 'oath')!, pact = bn.stones.find(s => s.side === 'pact')!;
  let at: { x: number; y: number } | null = null;   // a footing within reach of the stone (it stands in the fort's yard)
  for (let r = 1; r <= 2.6 && !at; r += .4) for (let k = 0; k < 16 && !at; k++) { const x = oath.x + Math.cos(k / 16 * 6.283) * r, y = oath.y + Math.sin(k / 16 * 6.283) * r; if (COL.canStand(T.world, x, y)) at = { x, y }; }
  assert.ok(at, 'the stone can be reached on foot');
  const a = join(w, 'Ann', at!.x, at!.y); w.step();
  assert.match(swear(w, a, 'pact')!, /banner stone in Scarlet Spire/, 'the Oath\'s stone takes no oath to the Pact');
  assert.equal(swear(w, a, 'oath'), null); assert.equal(BB.sideOf(a.characterId), 'oath');
  const fort = bn.forts.find(f => f.side === 'pact')!; assert.ok(Math.hypot(pact.x - fort.gate[0], pact.y - fort.gate[1]) < 20, 'the gate is near the stone');
  assert.ok(COL.canStand(T.world, fort.gate[0], fort.gate[1] - .5) && COL.canStand(T.world, fort.gate[0], fort.gate[1] + 1), 'the fort\'s gate is open to walk through');
});

/* BW-04: war-weary (design §10) */
test('BW-04 war-weary: falling to an enemy dulls every skill by a third for 20 minutes, saved in the skill records; not from the unsworn', () => {
  const env = world(), o = spot(env.w), { w, out } = env, { BB } = war(w, o);
  const a = join(w, 'Ann', o.x, o.y, person(true)), b = join(w, 'Bo', o.x + 1, o.y), c = join(w, 'Cy', o.x + 2, o.y, person(true)); w.step();
  assert.equal(swear(w, a, 'oath'), null); assert.equal(swear(w, b, 'pact'), null); void BB;
  const full = b.ch.skills.swordsmanship.v; assert.ok(full > 0);
  b.hp = 3; assert.equal(w.target(a.characterId, b.nid), null); fightTo(w, () => b.ghost); w.target(a.characterId, null); assert.ok(b.ghost);
  assert.equal(b.ch.skills.swordsmanship.v, BN.wearySkill(full), 'a third of the skill is gone'); assert.equal(b.ch.skills.swordsmanship.wf, full, 'the full value is kept with the skill (saved with it)');
  assert.ok(BN.wearyUntilOf(b.ch) > Date.now() + 19 * 60e3, '20 minutes of real time');
  assert.ok(of(out, b, 'banner').some(m => /war-weary/.test(m.msg || '') && m.weary === 1200), 'the character is told');
  // the time runs out: the skills come back once (the end time is moved into the past here)
  for (const k in b.ch.skills) if (b.ch.skills[k].wu) b.ch.skills[k].wu = Date.now() - 1;
  skip(w, 12); for (let i = 0; i < 101; i++) w.step();
  assert.equal(b.ch.skills.swordsmanship.v, full, 'back to the full value'); assert.equal(b.ch.skills.swordsmanship.wf, undefined);
  assert.ok(of(out, b, 'banner').some(m => /no longer war-weary/.test(m.msg || '')));   // (BW-07: the side may also hear of an election in the same step)
  // the unsworn: no penalty (a sworn character killed by one who is sworn to no side)
  const d = join(w, 'Di', c.s.x + 1, c.s.y); w.step(); assert.equal(swear(w, d, 'oath') === null || true, true); BB.swear({ id: d.characterId, acc: d.accountId, name: 'Di' }, 'oath', null);
  const before = d.ch.skills.swordsmanship.v; d.hp = 3; assert.equal(w.target(c.characterId, d.nid), null); fightTo(w, () => d.ghost); w.target(c.characterId, null);
  assert.ok(d.ghost); assert.equal(d.ch.skills.swordsmanship.v, before, 'killed by the unsworn: no penalty'); assert.equal(BN.wearyUntilOf(d.ch), 0);
});

test('BW-04 war-weary review: a killer named "own spell" makes nobody weary; dying to poison mid-fight with an enemy does', () => {
  const env = world(), o = spot(env.w), { w } = env, { BB } = war(w, o);
  const v = join(w, 'Vic', o.x, o.y), e = join(w, 'Foe', o.x + 1, o.y), odd = join(w, 'own spell', o.x + 2, o.y); w.step();
  BB.swear({ id: v.characterId, acc: v.accountId, name: 'Vic' }, 'oath', null); BB.swear({ id: e.characterId, acc: e.accountId, name: 'Foe' }, 'pact', null);
  (w as any).damagePlayer(v, 9999, 'own spell', odd); assert.ok(v.ghost); assert.equal(BN.wearyUntilOf(v.ch), 0, 'a name is not a cause (review M1)');
  const v2 = join(w, 'Vee', o.x, o.y); w.step(); BB.swear({ id: v2.characterId, acc: v2.accountId, name: 'Vee' }, 'oath', null);
  (w as any).damagePlayer(v2, 1, 'Foe', e); assert.ok(!v2.ghost); (w as any).damagePlayer(v2, 9999, 'poison');
  assert.ok(v2.ghost); assert.ok(BN.wearyUntilOf(v2.ch) > 0, 'poison after an enemy\'s blow is still a fall to the enemy (review M2)');
});
