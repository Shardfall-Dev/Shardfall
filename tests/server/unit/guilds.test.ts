/* MP-08c, guilds and guild wars online (server/src/world/guilds.ts, World.guild / guildCharter; docs/server/GUILDS.md): the
   protocol, names and the saved row, founding at a bank (gold, the journal, the founding write carrying the guild), members, ranks,
   titles and the mastery, the last member ending the guild, wars and alliances that the other master must accept, and the law:
   members of guilds at war fight and loot each other without crime or murder, everyone else is judged as always. */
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
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';
import { Guilds, GUILD, guildsSystem, cleanName, cleanAbbr } from '../../../server/src/world/guilds';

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
function join(w: World, name: string, x: number, y: number, ch = person()) {
  const id = cid();
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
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

test('protocol: guild { op } shapes; counter charter needs name and abbr; nothing else takes them', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  const id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'view' }, { op: 'dir' }, { op: 'invite', nid: 3 }, { op: 'accept' }, { op: 'decline' }, { op: 'resign' }, { op: 'remove', id }, { op: 'rank', id, rank: 'officer' },
    { op: 'title', id, title: 'Quartermaster' }, { op: 'charter', text: 'We keep the road.' }, { op: 'show', on: false }, { op: 'declare', g: 2, k: 'war' }, { op: 'answer', g: 2, k: 'ally', yes: true },
    { op: 'withdraw', g: 2, k: 'war' }, { op: 'end', g: 2, k: 'war' }]) assert.ok(ok('guild', p), JSON.stringify(p));
  for (const p of [{ op: 'invite' }, { op: 'rank', id, rank: 'king' }, { op: 'declare', g: 2, k: 'peace' }, { op: 'declare', g: 0, k: 'war' }, { op: 'answer', g: 2, k: 'war' }, { op: 'show', on: 1 },
    { op: 'title', id, title: 'x'.repeat(41) }, { op: 'view', g: 1 }, { op: 'chat', text: 'hi' }, { op: 'remove', id: 'bob' }]) assert.equal(ok('guild', p), false, JSON.stringify(p));
  assert.ok(ok('counter', { op: 'charter', at: 4, name: 'Iron Oath', abbr: 'IO' }));
  assert.equal(ok('counter', { op: 'charter', at: 4, name: 'Iron Oath' }), false);
  assert.equal(ok('counter', { op: 'buy', at: 4, itemDef: 'bandage', name: 'x' }), false);
  assert.ok(P.CLIENT.includes('guild')); assert.equal(GUILD.foundCost, P.GUILD_FOUND_COST);
});

test('names: letters, digits, spaces, apostrophes, hyphens; abbreviations up to 4, upper case; unique in the realm ignoring case and spacing', () => {
  assert.deepEqual(cleanName('  The   Iron  Oath '), { ok: 'The Iron Oath' });
  for (const bad of ['Ab', 'x'.repeat(33), '<b>Bold</b>', 'Two  ', "It''s", 'ok‮evil']) assert.ok('why' in cleanName(bad) || (cleanName(bad) as any).ok !== bad, bad);
  assert.deepEqual(cleanAbbr('io'), { ok: 'IO' }); assert.ok('why' in cleanAbbr('ABCDE')); assert.ok('why' in cleanAbbr('A.B'));
  assert.ok('why' in cleanAbbr('gm'), 'staff abbreviations are kept'); assert.ok('why' in cleanAbbr('\u3164\u3164'), 'blank letters'); assert.ok('why' in cleanName('Ab\u3164cd'));
  const G = new Guilds(); G.found({ id: 'm1', name: 'M' }, 'The Iron Oath', 'TIO', 0);
  assert.match((G.foundRefusal('m2', 'the iron-oath', 'XY') as any).why, /name already exists/);
  assert.match((G.foundRefusal('m2', 'Other', 'tio') as any).why, /abbreviation/);
  assert.match((G.foundRefusal('m1', 'Other', 'OT') as any).why, /Resign/);
});

test('founding at a bank: 5,000 gold from the bank first, a guild_found journal row, the guild pending until the founding write commits', () => {
  const { w, out, saved } = world(); w.placeKeepers('realm'); w.guildsLive = true;
  const k = [...w.keepers.values()].find(x => x.post.kind === 'bank')!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const shop = [...w.keepers.values()].find(x => x.post.kind === 'shop')!;
  const a = join(w, 'Founder', p.x, p.y); a.s.x = p.x; a.s.y = p.y; w.step();
  a.ch.bank.items.push(SF.newItem('gold', 3000)); a.ch.pack.items.push(SF.newItem('gold', 1000));
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'Iron Oath', abbr: 'IO' })), /costs 5000 gold/, 'not enough');
  a.ch.pack.items.push(SF.newItem('gold', 2500));
  const pack0 = SF.count(a.ch.pack, 'gold');
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: shop.nid, name: 'Iron Oath', abbr: 'IO' })), /no longer at the counter|registered at a bank/);
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'No', abbr: 'IO' })), /3 to 32/);
  saved.length = 0;
  assert.equal(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'Iron Oath', abbr: 'IO' }), null);
  assert.equal(SF.count(a.ch.bank, 'gold'), 0, 'the bank pays first'); assert.equal(SF.count(a.ch.pack, 'gold'), pack0 - 2000);
  assert.ok(saved.includes(a.characterId), 'the items are written');
  const rows = w.ledger!.takeCharacter(a.characterId).filter(e => e.op === 'counter.charter'); assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'guild_found'); assert.equal(rows[0].gold, -5000); assert.equal((rows[0].detail as any).guild.abbr, 'IO');
  const G = w.guildsOf('realm'), g = G.of(a.characterId)!; assert.equal(g.name, 'Iron Oath'); assert.equal(G.member(g, a.characterId)!.rank, 'master');
  assert.equal(w.guildDue(a.characterId), true, 'the founder\'s write carries the guild row');
  const sys = guildsSystem(() => G);
  assert.equal((sys.snapshot() as any).guilds.length, 0, 'a world save never writes a pending guild');
  assert.equal((sys.snapshot({ writer: a.characterId }) as any).guilds.length, 1, 'the founder\'s own write does');
  assert.match(lastG(out, a).msg, /You found Iron Oath \[IO\]/); assert.equal(lastG(out, a).g.pending, true);
  w.guildSaved(a.characterId); assert.equal(w.guildDue(a.characterId), false); assert.equal(lastG(out, a).g.pending, false);
  assert.equal((sys.snapshot() as any).guilds.length, 1);
  assert.deepEqual(w.playerPayload(a).ga, 'IO'); assert.equal(w.playerPayload(a).g, g.id);
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'Second', abbr: 'SE' })), /Resign/);
});

test('the saved row round-trips; a malformed row loses only what is malformed; two masters become one', () => {
  const G = new Guilds(); const g = G.found({ id: '00000000-0000-4000-9000-00000000aaaa', name: 'Ann' }, 'Iron Oath', 'IO', 5); G.settled('00000000-0000-4000-9000-00000000aaaa');
  const h = G.found({ id: '00000000-0000-4000-9000-00000000bbbb', name: 'Bo' }, 'Red Hand', 'RH', 6); G.settled('00000000-0000-4000-9000-00000000bbbb');
  assert.equal(G.join(g, { id: '00000000-0000-4000-9000-00000000cccc', name: 'Cy' }, 7), null);
  assert.deepEqual(G.offer(g, h, 'war', 10), { done: 'offered' }); assert.equal(G.answer(h, g, 'war', true), null);
  const row = JSON.parse(JSON.stringify(G.pack()));
  const H = new Guilds(); assert.deepEqual(H.unpack(row), { guilds: 2, members: 3, dropped: 0 });
  assert.equal(H.atWar('00000000-0000-4000-9000-00000000cccc', '00000000-0000-4000-9000-00000000bbbb'), true);
  row.guilds[0].members.push({ id: 'not-a-uuid', name: 'x', rank: 'member' }); row.guilds[1].members.push({ id: '00000000-0000-4000-9000-00000000cccc', name: 'twice', rank: 'member' });
  row.guilds[0].members[1].rank = 'master';
  row.guilds.push({ id: 9, name: 'iron oath', abbr: 'ZZ', members: [{ id: '00000000-0000-4000-9000-00000000dddd', rank: 'master' }] }, { id: 10, name: 'Fine Name', abbr: 'FN', members: [] });
  row.rel.push([1, 99, 'war']);
  const K = new Guilds(); const r = K.unpack(row);
  assert.equal(r.guilds, 2); assert.equal(r.dropped, 5);
  assert.equal(K.byId.get(1)!.members.filter(m => m.rank === 'master').length, 1, 'one master');
  assert.throws(() => new Guilds().unpack({ nope: 1 }));
  const fresh = guildsSystem(() => K); fresh.restore(null); assert.equal(K.byId.size, 0);
});

test('members: master and officers invite, the invited accepts in 30 s; ranks, titles, removal, the mastery handed on; the last out ends the guild', () => {
  const { w, out, a, b, c, o } = setup(); const d = join(w, 'Dee', o.x + 2, o.y + 1); w.step();
  const g = guildOf(w, a, 'Iron Oath', 'IO', b);
  assert.equal(lastG(out, b).g.name, 'Iron Oath'); assert.equal(w.playerPayload(b).ga, 'IO');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'gtag' && m[2].t === b.nid && m[2].ga === 'IO'), 'everyone in view redraws the name');
  skip(w, 3); assert.equal(w.guild(b.characterId, { op: 'invite', nid: c.nid }), 'Only the guildmaster and officers can invite.');
  assert.equal(w.guild(b.characterId, { op: 'rank', id: a.characterId, rank: 'member' }), 'Only the guildmaster can change ranks.');
  assert.equal(w.guild(a.characterId, { op: 'rank', id: b.characterId, rank: 'officer' }), null);
  skip(w, 3); assert.equal(w.guild(b.characterId, { op: 'invite', nid: c.nid }), null); assert.equal(w.guild(c.characterId, { op: 'accept' }), null);
  skip(w, 3); assert.equal(w.guild(b.characterId, { op: 'invite', nid: d.nid }), null);
  skip(w, 31); w.step(); assert.equal(w.guild(d.characterId, { op: 'accept' }), 'Nobody is inviting you to a guild.', 'an invitation stands 30 s');
  assert.equal(w.guild(a.characterId, { op: 'title', id: c.characterId, title: '  Keeper of   Keys  ' }), null); assert.equal(w.guildsOf('realm').member(g, c.characterId)!.title, 'Keeper of Keys');
  assert.equal(w.guild(b.characterId, { op: 'remove', id: a.characterId }), 'Officers can remove members only.');
  assert.equal(w.guild(b.characterId, { op: 'remove', id: c.characterId }), null); assert.equal(lastG(out, c).g, null); assert.match(lastG(out, c).msg, /removed from Iron Oath/);
  assert.equal(w.playerPayload(c).g, undefined);
  assert.equal(w.guild(a.characterId, { op: 'show', on: false }), null); assert.equal(w.playerPayload(a).ga, undefined); assert.equal(w.playerPayload(a).g, g.id, 'the guild still counts for the colours');
  assert.equal(w.guild(a.characterId, { op: 'rank', id: b.characterId, rank: 'master' }), null);
  assert.equal(w.guildsOf('realm').member(g, b.characterId)!.rank, 'master'); assert.equal(w.guildsOf('realm').member(g, a.characterId)!.rank, 'officer');
  assert.equal(w.guild(b.characterId, { op: 'resign' }), null, 'the master resigns'); assert.equal(w.guildsOf('realm').member(g, a.characterId)!.rank, 'master', 'the senior officer leads');
  assert.match(lastG(out, a).msg, /Bo resigns.*Ann is now the guildmaster/);
  assert.equal(w.guild(a.characterId, { op: 'resign' }), null); assert.equal(w.guildsOf('realm').byId.size, 0, 'the last one out ends it');
  w.guild(a.characterId, { op: 'dir' }); assert.deepEqual(of(out, a, 'gdir').pop().list, []);
});

test('an ignored player\'s invitation goes nowhere; leaving the world drops invitations; the founder may not resign before the charter is sealed', () => {
  const { w, out, a, b, c } = setup(); guildOf(w, a, 'Iron Oath', 'IO');
  b.ignores = [{ id: a.characterId, name: 'Ann' }]; skip(w, 3);
  assert.equal(w.guild(a.characterId, { op: 'invite', nid: b.nid }), null); assert.equal(of(out, b, 'ginvite').length, 0);
  skip(w, 3); assert.equal(w.guild(a.characterId, { op: 'invite', nid: c.nid }), null); w.remove(a.characterId);
  assert.equal(w.guild(c.characterId, { op: 'accept' }), 'Nobody is inviting you to a guild.');
  const G = w.guildsOf('realm'); G.found({ id: c.characterId, name: 'Cy' }, 'Late Comers', 'LC', 0);
  assert.match(String(w.guild(c.characterId, { op: 'resign' })), /still being sealed/);
});

test('war: declared by one master, accepted by the other; then members fight each other without crime, murder or guards; others stay protected', () => {
  const { w, out, a, b, c } = setup();
  const red = guildOf(w, a, 'Red Hand', 'RH'), blue = guildOf(w, b, 'Blue Oath', 'BO');
  assert.equal(dip(w, a.characterId, { op: 'declare', g: blue.id, k: 'war' }), null);
  assert.match(lastG(out, b).msg, /Red Hand declares war/); assert.equal(lastG(out, b).g.offers[0].dir, 'in');
  assert.equal(w.guildsOf('realm').atWar(a.characterId, b.characterId), false, 'no war until accepted');
  assert.equal(dip(w, a.characterId, { op: 'declare', g: blue.id, k: 'war' }), 'Your guild already has an offer waiting with Blue Oath.');
  assert.equal(dip(w, b.characterId, { op: 'answer', g: red.id, k: 'war', yes: true }), null);
  assert.match(lastG(out, a).msg, /at war with Blue Oath/); assert.deepEqual(lastG(out, a).g.wars.map((x: any) => x.abbr), ['BO']);
  assert.equal(dip(w, a.characterId, { op: 'declare', g: blue.id, k: 'ally' }), 'End the war with Blue Oath first.');
  // a fights b: lawful both ways, no grey, no murder count
  b.hp = 3; assert.equal(w.target(a.characterId, b.nid), null); fightTo(w, () => b.ghost); w.target(a.characterId, null);
  assert.ok(b.ghost); assert.equal(a.noto || 'innocent', 'innocent', 'no crime against an enemy');
  assert.equal(of(out, a, 'law').filter(m => m.ph === 'crime').length, 0);
  assert.equal(w.report(b.characterId, a.characterId) !== null, true, 'nothing to report: no murder');
  // the enemy's body is fair game
  const body = [...w.remains.values()].find(r => r.owner === b.characterId)!; assert.ok(body);
  b.ch.pack.items.push(SF.newItem('gold', 5));
  const it = body.cont.items[0]; if (it) { assert.equal(w.item(a.characterId, { op: 'take', from: body.nid, item: it.sid }), null); w.step(); assert.equal(a.noto || 'innocent', 'innocent', 'looting an enemy is no crime'); }
  // c, in no guild, is still an innocent to a
  skip(w, 130); w.step(); c.s.x = a.s.x + 1; c.s.y = a.s.y; w.step();
  assert.equal(w.target(a.characterId, c.nid), null); fightTo(w, () => of(out, a, 'law').some(m => m.ph === 'crime'), 300); w.target(a.characterId, null);
  assert.equal(a.noto, 'criminal', 'harming anyone else is a crime as always');
  // either side ends the war at once; then it is a crime again, and a new war waits a while
  assert.equal(dip(w, b.characterId, { op: 'end', g: red.id, k: 'war' }), null); assert.match(lastG(out, a).msg, /war with Blue Oath is over/);
  const G = w.guildsOf('realm'); let t = Date.now(); (G as any).clock = () => t;
  assert.equal(G.standing(a.characterId, b.characterId), null);
  assert.equal(G.atWar(a.characterId, b.characterId), true, 'an ended war stands for the aggression window');
  t += GUILD.linger + 1; assert.equal(G.atWar(a.characterId, b.characterId), false);
  skip(w, 6); assert.match(String(dip(w, a.characterId, { op: 'declare', g: blue.id, k: 'war' })), /only just ended/);
});

test('alliances: offered and accepted (or both offering at once); allies are no lawful targets; refusals and withdrawals are told', () => {
  const { w, out, a, b, c } = setup();
  const x = guildOf(w, a, 'Iron Oath', 'IO'), y = guildOf(w, b, 'Silver Bough', 'SB'), z = guildOf(w, c, 'Grey Tower', 'GT');
  assert.equal(dip(w, a.characterId, { op: 'declare', g: y.id, k: 'ally' }), null);
  assert.equal(dip(w, b.characterId, { op: 'declare', g: x.id, k: 'ally' }), null, 'offering back is accepting');
  assert.equal(w.guildsOf('realm').standing(a.characterId, b.characterId), 'ally'); assert.match(lastG(out, a).msg, /allied with Silver Bough/);
  assert.equal(w.guildsOf('realm').atWar(a.characterId, b.characterId), false);
  assert.equal(dip(w, a.characterId, { op: 'declare', g: z.id, k: 'war' }), null);
  assert.equal(dip(w, c.characterId, { op: 'answer', g: x.id, k: 'war', yes: false }), null); assert.match(lastG(out, a).msg, /Grey Tower will not go to war/);
  skip(w, 6); assert.match(String(dip(w, a.characterId, { op: 'declare', g: z.id, k: 'war' })), /refused that only a little while ago/);
  skip(w, 6); assert.equal(dip(w, a.characterId, { op: 'declare', g: z.id, k: 'ally' }), null);
  assert.match(String(w.guild(a.characterId, { op: 'withdraw', g: z.id, k: 'ally' })), /Wait a moment/, 'a master\'s words to guilds are paced');
  assert.equal(dip(w, a.characterId, { op: 'withdraw', g: z.id, k: 'ally' }), null); assert.equal(lastG(out, c).g.offers.length, 0);
  skip(w, 6); assert.equal(dip(w, b.characterId, { op: 'end', g: x.id, k: 'ally' }), null); assert.equal(w.guildsOf('realm').standing(a.characterId, b.characterId), null);
  skip(w, 6); assert.equal(dip(w, b.characterId, { op: 'declare', g: x.id, k: 'war' }), null);
  skip(w, 3); assert.equal(w.guild(b.characterId, { op: 'title', id: b.characterId, title: 'x' }), null);
  // a non-master cannot touch relations
  const d = join(w, 'Dee', a.s.x + 1, a.s.y + 1); w.step(); skip(w, 3); w.guild(a.characterId, { op: 'invite', nid: d.nid }); w.guild(d.characterId, { op: 'accept' });
  assert.equal(dip(w, d.characterId, { op: 'answer', g: y.id, k: 'war', yes: true }), 'Only the guildmaster can do that.');
  // offers lapse after GUILD.offerFor
  const G = w.guildsOf('realm'); for (const o of G.offers) o.at -= GUILD.offerFor + 1; for (let i = 0; i < 120; i++) w.step();
  assert.equal(G.offers.length, 0);
});

test('a borrowed name hides the guild tag; the welcome view lists members online and away', () => {
  const { w, out, a, b } = setup(); guildOf(w, a, 'Iron Oath', 'IO', b);
  w.remove(b.characterId); w.sendGuild(a.characterId);
  const v = lastG(out, a).g; assert.deepEqual(v.members.map((m: any) => [m.name, m.on]), [['Ann', true], ['Bo', false]]);
  (a as any).mg = { disguise: { name: 'Stranger' } }; assert.equal(w.playerPayload(a).ga, undefined); assert.equal(w.playerPayload(a).g, undefined);
});

test('leaving a war mid-fight changes nothing for the aggression window: the enemy\'s blows, the kill and the loot stay lawful', () => {
  const { w, out, a, b } = setup();
  const red = guildOf(w, a, 'Red Hand', 'RH'), blue = guildOf(w, b, 'Blue Oath', 'BO');
  dip(w, a.characterId, { op: 'declare', g: blue.id, k: 'war' }); dip(w, b.characterId, { op: 'answer', g: red.id, k: 'war', yes: true });
  assert.equal(w.target(a.characterId, b.nid), null); fightTo(w, () => of(out, a, 'hit').length + of(out, a, 'miss').length > 0 || out.some(m => m[2] && m[2].a === a.nid), 200);
  assert.equal(w.guild(b.characterId, { op: 'resign' }), null, 'the victim resigns mid-fight (its guild ends with it)');
  b.hp = 3; fightTo(w, () => b.ghost); w.target(a.characterId, null);
  assert.ok(b.ghost); assert.equal(a.noto || 'innocent', 'innocent', 'no crime'); assert.notEqual(w.report(b.characterId, a.characterId), null, 'no murder to report');
  const body = [...w.remains.values()].find(r => r.owner === b.characterId)!; const it = body && body.cont.items[0];
  if (it) { assert.equal(w.item(a.characterId, { op: 'take', from: body.nid, item: it.sid }), null); w.step(); assert.equal(a.noto || 'innocent', 'innocent', 'no loot crime'); }
});

test('a Greenhand in a guild at war may not loot an enemy\'s fresh body; a standing invitation is not replaced by another guild\'s', () => {
  const { w, a, b, c } = setup();
  const x = guildOf(w, a, 'Red Hand', 'RH'), y = guildOf(w, b, 'Blue Oath', 'BO');
  skip(w, 3); assert.equal(w.guild(a.characterId, { op: 'invite', nid: c.nid }), null);
  skip(w, 3); assert.equal(w.guild(b.characterId, { op: 'invite', nid: c.nid }), 'Cy is considering another invitation.');
  w.guild(c.characterId, { op: 'accept' });
  dip(w, a.characterId, { op: 'declare', g: y.id, k: 'war' }); dip(w, b.characterId, { op: 'answer', g: x.id, k: 'war', yes: true });
  b.hp = 1; (w as any).damagePlayer(b, 5, 'a fall'); w.step();
  const body = [...w.remains.values()].find(r => r.owner === b.characterId)!; assert.ok(body);
  c.gh = { s: 0, end: 0 } as any;   // a Greenhand (shared/greenhand.js active)
  c.s.x = body.s.x; c.s.y = body.s.y; w.step();
  assert.match(String(w.openRemains(c.characterId, body.nid)), /Greenhand/);
});

test('without the living world no charter is sold; a pending trade write blocks it too', () => {
  const { w } = world(); w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(x => x.post.kind === 'bank')!, p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const a = join(w, 'Founder', p.x, p.y); a.s.x = p.x; a.s.y = p.y; w.step(); a.ch.pack.items.push(SF.newItem('gold', 6000)); const g0 = SF.count(a.ch.pack, 'gold');
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'Iron Oath', abbr: 'IO' })), /registry is closed/);
  w.guildsLive = true; w.charterBlocked = () => true;
  assert.match(String(w.counter(a.characterId, { op: 'charter', at: k.nid, name: 'Iron Oath', abbr: 'IO' })), /last trade/);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0, 'no gold taken');
});

test('a deleted character leaves its guild: the next in line is guildmaster at once; alone, the guild waits until the character is purged', () => {
  const { w, out, a, b, c } = setup();
  const g = guildOf(w, a, 'Iron Oath', 'IO', b), G = w.guildsOf('realm'), y = guildOf(w, c, 'Black Sail', 'BS');
  dip(w, a.characterId, { op: 'declare', g: y.id, k: 'war' }); dip(w, c.characterId, { op: 'answer', g: g.id, k: 'war', yes: true });
  w.remove(a.characterId); assert.ok(w.guildRoll().includes(a.characterId)); assert.ok(!w.guildRoll().includes(b.characterId), 'only those not in the world are asked about');
  w.characterDeleted(a.characterId); assert.equal(G.of(a.characterId), undefined); assert.equal(G.member(g, b.characterId)!.rank, 'master');
  assert.match(lastG(out, b).msg, /Ada resigns from the guild\. Ben is now the guildmaster|resigns from the guild\. .* is now the guildmaster/);
  skip(w, 20); assert.equal(w.guild(b.characterId, { op: 'end', g: y.id, k: 'war' }), null, 'and can end the war');
  w.remove(c.characterId); w.characterDeleted(c.characterId); assert.equal(G.of(c.characterId), y, 'a guild of one stands while the character can be restored');
  w.characterDeleted(c.characterId, true); assert.equal(G.byId.has(y.id), false, 'purged: the guild ends'); assert.equal(G.byId.size, 1);
});

test('an invitation that is refused because another stands is never announced as sent', () => {
  const { w, out, a, b, c } = setup(); guildOf(w, a, 'Red Hand', 'RH'); guildOf(w, b, 'Blue Oath', 'BO');
  skip(w, 3); assert.equal(w.guild(a.characterId, { op: 'invite', nid: c.nid }), null); skip(w, 3); const n0 = out.length;
  assert.match(w.guild(b.characterId, { op: 'invite', nid: c.nid })!, /considering another invitation/);
  assert.ok(!out.slice(n0).some(m => m[0] === b && /You invite/.test(m[2].msg || '')));
});
