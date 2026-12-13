/* MP-05-08b, Snooping and Stealing online (server/src/world/theft.ts, World.thief / snoop / stealStart / stealStep), as src/game.js
   snoopUse / stealStart / TASKS.steal / npcPack / killMon's pack2 and the classic shard's rules for other players: a humanoid
   creature's pack is rolled once and its body holds what is left; a theft from a character moves the item between the two, written
   as one pair (as a trade); a thief caught in the act is revealed, and a character noticed stealing commits a crime. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { HIDE } from '../../../server/src/world/stealth';
import { THEFT, THEFT_LINES, rollPack, stealPick } from '../../../server/src/world/theft';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['hiding', 50], ['snooping', 30], ['stealing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string, string][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  w.onInventory = a => saved.push(a.characterId); w.onPair = (a, b, what) => pairs.push([a.characterId, b.characterId, what]);
  w.openRealm('realm', false); return { w, out, pairs, saved };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= 2 * r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x, y };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown = { s: 0, end: 'veteran' }, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const of = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const thefts = (out: [Actor, string, any][], a: Actor) => of(out, a, 'combat').filter(p => p.k === 'theft');
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
/* a thief who never fails (Snooping and Stealing 100), hidden so the creature beside it does not see it */
function scene(type = 'orc') {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100); setSkill(a, 'hiding', 100);
  const c = pop(env.w).spawnAt(keyOf(type), o.x + 1.5, o.y + .5)!; assert.ok(c, 'a ' + type + ' stands there'); c.rootUntil = 1e9;   // held in place: no wandering off mid-test
  env.w.step();
  return Object.assign(env, { a, c, o });
}
function hideNow(w: World, a: Actor) { for (const c of pop(w).creatures) { c.target = 0; c.state = 'idle'; } assert.equal(w.hide(a.characterId, 'hide'), null); ticks(w, HIDE.wind + .1); assert.equal(a.hidden, true); }
/* a thief beside another character with a dagger and some gold */
function pair(victimGh: unknown = { s: 0, end: 'veteran' }) {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const a = join(env.w, 'Nim', o.x + .5, o.y + .5); setSkill(a, 'snooping', 100); setSkill(a, 'stealing', 100);
  const v = join(env.w, 'Bo', o.x + 1.5, o.y + .5, victimGh); v.ch.pack.items.push(SF.newItem('dagger', 1)); env.w.inventoryChanged(v, false);
  env.w.step();
  return Object.assign(env, { a, v, o });
}

test('protocol: thief { op } is snoop or steal on someone (nid), with an item only for steal; stop needs nothing', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'thief', p })).ok;
  const id = '11111111-1111-4111-8111-111111111111';
  for (const p of [{ op: 'snoop', nid: 3 }, { op: 'steal', nid: 3 }, { op: 'steal', nid: 3, item: id }, { op: 'stop' }]) assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{}, { op: 'snoop' }, { op: 'snoop', nid: 0 }, { op: 'snoop', nid: 3, item: id }, { op: 'steal', nid: 3, item: 'gold' }, { op: 'rob', nid: 3 }, { op: 'steal', nid: 3, x: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('the rules: a creature pack is its loot table and purse; a stack yields by skill and weight; too heavy is refused', () => {
  let k = 0; const rng = () => [0.99, 0.5, 0.2][k++ % 3];
  const items = rollPack(SF, { loot: { gold: [10, 30], bandage: [0, 2] }, purse: [5, 5] }, rng);
  assert.deepEqual(items.map(i => i.id), ['gold', 'bandage', 'gold']);
  const g = items[0]; g.sid = 'g1'; const p = stealPick(SF, items, 'g1', 50, () => .999);
  assert.ok(!('why' in p)); if ('why' in p) return; assert.ok(p.qty >= 1 && p.qty <= g.qty);
  assert.deepEqual(stealPick(SF, items, 'nope', 50, () => 0), { why: THEFT_LINES.gone });
  assert.deepEqual(stealPick(SF, [], undefined, 50, () => 0), { why: THEFT_LINES.empty });
  const anvil = Object.assign(SF.newItem('ironshard', 1), { sid: 'x' }); const heavy = Object.keys(SF.ITEMS).find(id => SF.ITEMS[id].trade && !SF.ITEMS[id].stack && SF.itemKg({ id, qty: 1 }) * SF.WU > SF.SK.STEAL.maxStones);
  if (heavy) assert.deepEqual(stealPick(SF, [Object.assign(SF.newItem(heavy, 1), { sid: 'h' })], 'h', 100, () => 0), { why: THEFT_LINES.heavy }); void anvil;
});

test('snooping a creature: in reach and sight; reveals the snooper; a success shows its pack, rolled once and kept', () => {
  const { w, out, a, c } = scene();
  hideNow(w, a);
  assert.equal(w.thief('Nim', { op: 'snoop', nid: 999999 }), 'You cannot look into that.');
  assert.equal(w.thief('Nim', { op: 'snoop', nid: c.nid }), null);
  assert.equal(a.hidden, false, 'snooping unhides');
  const seen = thefts(out, a).find(p => p.ph === 'pack'); assert.ok(seen, 'the pack is shown');
  assert.equal(seen.nid, c.nid); assert.equal(seen.name, c.d.n);
  assert.deepEqual(seen.items.map((i: any) => i.id).sort(), c.bag!.items.map((i: any) => i.sid).sort());
  assert.ok(c.bag!.items.some((i: any) => i.id === 'gold'), 'an orc carries gold');
  const before = JSON.stringify(c.bag!.items);
  assert.match(w.thief('Nim', { op: 'snoop', nid: c.nid }) || '', /not ready/);
  ticks(w, THEFT.snoopCd + .1); c.target = 0; c.state = 'idle';
  assert.equal(w.thief('Nim', { op: 'snoop', nid: c.nid }), null);
  assert.equal(JSON.stringify(c.bag!.items), before, 'the same pack, never rolled again');
  a.s.x -= 4; ticks(w, THEFT.snoopCd + .1);
  assert.match(w.thief('Nim', { op: 'snoop', nid: c.nid }) || '', /Move within/);
});

test('a failed snoop is noticed: the creature turns on the snooper', () => {
  const { w, out, a, c } = scene();
  setSkill(a, 'snooping', 0); c.target = 0; c.state = 'idle';
  assert.equal(w.thief('Nim', { op: 'snoop', nid: c.nid }), null);
  assert.deepEqual(thefts(out, a).at(-1), { k: 'theft', ph: 'peek', msg: THEFT_LINES.peek });
  assert.equal(c.target, a.nid); assert.equal(c.state, 'stalk');
});

test('stealing from a creature: 1 s standing still, hidden all along; the item is the thief\'s, journaled as a source; the body holds only what is left', () => {
  const { w, out, a, c, saved } = scene('lizardman');
  hideNow(w, a); c.target = 0; c.state = 'idle';
  fixRng(w, .99);   // not caught; the most of the stack the skill allows
  const g0 = gold(a);
  assert.equal(w.thief('Nim', { op: 'steal', nid: c.nid }), null);
  assert.deepEqual(thefts(out, a).at(-1), { k: 'theft', ph: 'begin', dur: THEFT.wind });
  const bagGold = SF.count((w as any).bagOf(c), 'gold'); assert.ok(bagGold > 0, 'a lizardman carries gold');
  saved.length = 0; ticks(w, THEFT.wind + .1);
  const done = thefts(out, a).find(p => p.ph === 'done'); assert.ok(done && done.ok, JSON.stringify(done)); assert.equal(done.caught, undefined);
  assert.equal(a.hidden, true, 'stealing does not reveal');
  const took = gold(a) - g0; assert.ok(took > 0 && took === done.qty, 'gold taken: ' + took);
  assert.equal(SF.count(c.bag!, 'gold'), bagGold - took, 'it left the pack');
  assert.ok(saved.includes('Nim'), 'the thief is written at once');
  const rows = w.ledger!.takeCharacter('Nim').filter(r => r.op === 'steal'); assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'loot'); assert.equal(rows[0].gold, took); assert.deepEqual(rows[0].moves, { Nim: took });
  assert.match(w.thief('Nim', { op: 'steal', nid: c.nid }) || '', /not ready/, '10 s between steals');
  /* it dies: its body holds what is left in the pack, no fresh loot or purse */
  const left = SF.count(c.bag!, 'gold'); (w as any).creatureRemains('realm', c.type, c.d, c.s.x, c.s.y, c.s.sect, 'test', false, undefined, c.bag);
  const body = [...(w as any).remains.values()].find((r: any) => r.mon === c.type); assert.ok(body);
  assert.equal(SF.count(body.cont, 'gold'), left);
});

test('caught stealing from a creature: revealed, it comes for the thief and shouts; watching the thief, it cannot be robbed', () => {
  const { w, out, a, c } = scene('lizardman');
  hideNow(w, a); c.target = 0; c.state = 'idle';
  fixRng(w, 0);   // noticed
  assert.equal(w.thief('Nim', { op: 'steal', nid: c.nid }), null); ticks(w, THEFT.wind + .1);
  const done = thefts(out, a).find(p => p.ph === 'done'); assert.ok(done && done.caught === true, JSON.stringify(thefts(out, a)));
  assert.equal(a.hidden, false); assert.equal(c.target, a.nid); assert.ok(['stalk', 'tele', 'rec'].includes(c.state), c.state);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'shout' && m[2].t === c.nid && m[2].say === 'Thief!'), 'it shouts');
  ticks(w, SF.SK.STEAL.delay + .1); c.target = a.nid;
  assert.equal(w.thief('Nim', { op: 'steal', nid: c.nid }), THEFT_LINES.watching);
});

test('a steal is given up by moving, and the mark that walks away slips', () => {
  const { w, out, a, c } = scene('lizardman');
  hideNow(w, a); c.target = 0; c.state = 'idle';
  assert.equal(w.thief('Nim', { op: 'steal', nid: c.nid }), null);
  a.s.y += 1; ticks(w, .2);
  assert.deepEqual(thefts(out, a).at(-1), { k: 'theft', ph: 'stop', msg: THEFT_LINES.moved }); assert.equal(a.stealing, null);
});

test('a Greenhand may not steal, and nobody steals from a Greenhand', () => {
  const env = world(); const o = openPatch(6); pop(env.w).clear();
  const g = join(env.w, 'Fern', o.x + .5, o.y + .5, GH.fresh()); const c = pop(env.w).spawnAt(keyOf('lizardman'), o.x + 1.5, o.y + .5)!; env.w.step(); c.target = 0;
  assert.equal(env.w.thief('Fern', { op: 'steal', nid: c.nid }), GH.stealRefusal(true));
  const p = pair(GH.fresh());
  assert.equal(p.w.thief('Nim', { op: 'steal', nid: p.v.nid }), THEFT_LINES.greenhandVictim);
});

/* owner decision 2026-12-13 ("Kradzież bez żadnych gildii to sandbox"): stealing from players is open to every character, with no
   thieves' guild or any other membership; only the Greenhand rule (both ways) and the skill, weight and law rules apply */
test('stealing from a character needs no guild: a fresh, guildless rogue at 20 Stealing may try', () => {
  const { w, out, a, v } = pair(); setSkill(a, 'stealing', 20);
  assert.ok(!(w as any).guildsOf('realm').of(a.characterId), 'the thief belongs to no guild');
  const dagger = v.ch.pack.items.find((i: any) => i.id === 'dagger');
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid, item: dagger.sid }), null, 'no refusal');
  ticks(w, THEFT.wind + .1);
  assert.ok(thefts(out, a).some(p => p.ph === 'done'), 'the attempt is rolled');
});

test('snooping a character: a success shows the backpack; a failure tells the owner who tried', () => {
  const { w, out, a, v } = pair();
  assert.equal(w.thief('Nim', { op: 'snoop', nid: v.nid }), null);
  const seen = thefts(out, a).find(p => p.ph === 'pack'); assert.ok(seen);
  assert.deepEqual(seen.items.map((i: any) => i.id).sort(), v.ch.pack.items.map((i: any) => i.sid).sort());
  assert.equal(thefts(out, v).length, 0, 'a success goes unnoticed');
  setSkill(a, 'snooping', 0); ticks(w, THEFT.snoopCd + .1);
  assert.equal(w.thief('Nim', { op: 'snoop', nid: v.nid }), null);
  assert.deepEqual(thefts(out, v).at(-1), { k: 'theft', ph: 'noticed', t: a.nid, msg: THEFT_LINES.noticedSnoop('Nim') });
});

test('stealing from a character: the item moves, both are written as one pair, one journal row with both sides; the window refreshes', () => {
  const { w, out, a, v, pairs } = pair();
  fixRng(w, .99);
  assert.equal(w.thief('Nim', { op: 'snoop', nid: v.nid }), null);
  const dagger = v.ch.pack.items.find((i: any) => i.id === 'dagger');
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid, item: dagger.sid }), null); ticks(w, THEFT.wind + .1);
  const done = thefts(out, a).find(p => p.ph === 'done'); assert.ok(done && done.ok, JSON.stringify(done)); assert.equal(done.itemDef, 'dagger');
  assert.ok(a.ch.pack.items.some((i: any) => i.sid === dagger.sid), 'the thief holds it, same id');
  assert.ok(!v.ch.pack.items.some((i: any) => i.sid === dagger.sid), 'the victim does not');
  assert.deepEqual(pairs, [['Nim', 'Bo', 'steal']]);
  const rows = w.ledger!.takeCharacter('Nim').filter(r => r.op === 'steal'); assert.equal(rows.length, 1);
  assert.equal(rows[0].category, null); assert.deepEqual(rows[0].items, [{ sid: dagger.sid, def: 'dagger', qty: 1, to: 'Nim', from: 'Bo' }]);
  assert.ok(of(out, v, 'inv').length > 0, 'the victim sees its new backpack');
  const again = thefts(out, a).filter(p => p.ph === 'pack'); assert.equal(again.length, 2, 'the snoop window shows what is left');
  assert.equal(thefts(out, v).length, 0, 'unnoticed');
});

test('stealing gold from a character conserves it; caught, the thief is a criminal and the victim is told', () => {
  const { w, out, a, v } = pair();
  v.ch.pack.items.push(SF.newItem('gold', 500)); w.inventoryChanged(v, false);
  const ga = gold(a), gv = gold(v);
  fixRng(w, 0);   // noticed; the first item it can reach
  const it = v.ch.pack.items.find((i: any) => i.id === 'gold');
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid, item: it.sid }), null); ticks(w, THEFT.wind + .1);
  const done = thefts(out, a).find(p => p.ph === 'done'); assert.ok(done && done.ok && done.caught);
  assert.equal(gold(a) + gold(v), ga + gv, 'no gold made or lost'); assert.ok(gold(a) > ga);
  assert.deepEqual(thefts(out, v).at(-1), { k: 'theft', ph: 'noticed', t: a.nid, msg: THEFT_LINES.noticedSteal('Nim') });
  assert.equal((w as any).notoOf(a), 'criminal');
  assert.ok(of(out, a, 'combat').some(p => p.k === 'law' && p.ph === 'crime' && p.msg === THEFT_LINES.crime('Bo')));
});

test('a theft whose write would land on an unsaved pair waits; an exception puts both back', () => {
  const { w, out, a, v, pairs } = pair();
  w.pairBlock = () => 'The last trade is still being saved. Accept again in a moment.';
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid }), null); ticks(w, THEFT.wind + .1);
  assert.match(thefts(out, a).at(-1).msg, /Try again in a moment/); assert.deepEqual(pairs, []);
  w.pairBlock = () => null; ticks(w, SF.SK.STEAL.delay + .1);
  const ia = JSON.stringify(a.ch.pack.items), iv = JSON.stringify(v.ch.pack.items);
  const real = w.ledger!.character.bind(w.ledger!); (w.ledger as any).character = () => { throw new Error('injected'); };
  fixRng(w, .99);
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid }), null); ticks(w, THEFT.wind + .1);
  (w.ledger as any).character = real;
  assert.equal(JSON.stringify(a.ch.pack.items), ia); assert.equal(JSON.stringify(v.ch.pack.items), iv); assert.deepEqual(pairs, []);
  assert.equal(thefts(out, a).at(-1).msg, 'The steal could not be completed.');
});

test('a robbed creature keeps its pack through a restart (the population row\'s bag)', () => {
  const { w, c } = scene('lizardman');
  assert.equal(w.thief('Nim', { op: 'snoop', nid: c.nid }), null); const bag = JSON.stringify(c.bag!.items);
  const saved = JSON.parse(JSON.stringify(pop(w).pack()));
  const w2 = world().w; pop(w2).clear(); pop(w2).unpack(saved, 0); w2.freshBags('realm');
  const c2 = [...pop(w2).creatures].find(x => x.id === c.id)!; assert.ok(c2 && c2.bag);
  const strip = (l: any[]) => JSON.stringify(l.map(i => { const o = Object.assign({}, i); delete o.uid; delete o.sid; return o; }));
  assert.equal(strip(c2.bag!.items), strip(JSON.parse(bag)), 'the same goods');
  const old = new Set(JSON.parse(bag).map((i: any) => i.sid));
  assert.ok(c2.bag!.items.every((i: any) => typeof i.sid === 'string' && !old.has(i.sid) && SF.itemShapeOk(i)), 'new item ids: a stack a thief took before a crash is never the same item twice (security review)');
});

test('another task or hiding gives a steal up; a victim whose write is in flight costs the thief no cooldown', () => {
  const { w, out, a, v } = pair();
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid }), null);
  setSkill(a, 'hiding', 100); assert.equal(w.hide('Nim', 'hide'), null); ticks(w, .1);
  assert.equal(a.stealing, null); assert.deepEqual(thefts(out, a).at(-1), { k: 'theft', ph: 'stop', msg: THEFT_LINES.other });
  ticks(w, SF.SK.STEAL.delay + 1); (w as any).reveal(a, 'x');
  w.pairBlock = () => 'Something is still being saved. Accept again in a moment.';
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid }), null); ticks(w, THEFT.wind + .1);
  assert.match(thefts(out, a).at(-1).msg, /Try again/);
  w.pairBlock = () => null;
  assert.equal(w.thief('Nim', { op: 'steal', nid: v.nid }), null, 'no 10 s wait after a refusal that tried nothing');
});
