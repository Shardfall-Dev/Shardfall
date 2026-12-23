/* Snare kits online (server/src/world/snares.ts, docs/server/DUNGEON_DEVICES.md "Snares"): setting, who sees one, springing on a
   creature and on another player (the law, the party, a Greenhand), finding, disarming, and what the journal and the pack say. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { SNARE_LINES } from '../../../server/src/world/snares';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function person() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const led = new Ledger(); w.ledger = led; w.openRealm('realm', false);
  return { w, out, saved, led };
}
/* open ground in the wild, far from any town: nothing of the world's own walks into the test */
const X = 1255.5, Y = 456.5;
function join(w: World, name: string, dx = 0, dy = 0) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: X + dx, y: Y + dy }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = X + dx; a.s.y = Y + dy; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1) => { a.ch.pack.items.push(SF.newItem(id, qty)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string, k?: string) => out.filter(m => m[0] === a && m[1] === type && (!k || m[2].k === k)).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const rng = (w: World, v: number) => { (w as any).rng = () => v; (w as any).crng = () => v; };
const clear = (w: World) => { const p = w.populations.get('realm')!; for (const c of [...p.creatures]) if (Math.hypot(c.s.x - X, c.s.y - Y) < 40) p.creatures.delete(c); };
function snared(w: World, a: Actor) { give(a, 'trapkit'); assert.equal(w.chest(a.characterId, { op: 'snare' }), null); ticks(w, SF.TRAP.place + SF.TRAP.arm + .1); return w.snares.list.at(-1)!; }
const put = (a: Actor, dx: number, dy: number) => { a.s.x = X + dx; a.s.y = Y + dy; };

test('protocol: snare takes nothing, unsnare names a snare', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'chest', p })).ok;
  assert.ok(ok({ op: 'snare' })); assert.ok(ok({ op: 'unsnare', id: 3 }));
  for (const p of [{ op: 'snare', x: 1, y: 1 }, { op: 'snare', id: 1 }, { op: 'unsnare' }, { op: 'unsnare', id: 0 }, { op: 'unsnare', id: 1, x: 1, y: 1 }, { op: 'open', x: 1, y: 1, id: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('setting: a kit, standing still, two at a time, four metres apart, spent and journalled once', () => {
  const { w, out, saved, led } = world(), a = join(w, 'Ann'), b = join(w, 'Bo', 1);
  assert.equal(w.chest('Ann', { op: 'snare' }), SNARE_LINES.none);
  give(a, 'trapkit', 4);
  assert.equal(w.chest('Ann', { op: 'snare' }), null); assert.equal(msgs(out, a, 'chest', 'pick').at(-1).job, 'snare');
  ticks(w, .5); a.s.x += .6; ticks(w, .1); assert.equal(a.pick, null, 'moving ends it'); ticks(w, 2);
  assert.equal(SF.count(a.ch.pack, 'trapkit'), 4, 'nothing spent'); assert.equal(w.snares.list.length, 0);
  put(a, 0, 0); w.chest('Ann', { op: 'snare' }); saved.length = 0; ticks(w, SF.TRAP.place + .1);
  assert.equal(w.snares.list.length, 1); assert.equal(SF.count(a.ch.pack, 'trapkit'), 3); assert.ok(saved.includes('Ann'));
  assert.equal(led.takeCharacter('Ann').filter((e: any) => e.op === 'snare.set').length, 1);
  assert.match(w.chest('Ann', { op: 'snare' })!, /4 m apart/);
  put(a, 0, 5); w.chest('Ann', { op: 'snare' }); ticks(w, 2); put(a, 0, 10); assert.equal(w.chest('Ann', { op: 'snare' }), SNARE_LINES.max);
  assert.equal(msgs(out, a, 'chest', 'snares').at(-1).list.length, 2, 'the setter sees both');
  assert.equal(msgs(out, b, 'chest', 'snares').length, 0, 'nobody else is told');
  ticks(w, SF.TRAP.life + 1); assert.equal(w.snares.list.length, 0, 'they rot away'); assert.deepEqual(msgs(out, a, 'chest', 'snares').at(-1).list, []);
});

test('on another player: hurt and slowed once, and it is the setter\'s attack under the law', () => {
  const { w, out } = world(), a = join(w, 'Ann'), v = join(w, 'Vic', 6); clear(w);
  const s = snared(w, a); ticks(w, 1); assert.ok(w.snares.get(s.id, 'realm'), 'never on its setter');
  const hp = v.hp; put(v, .2, 0); ticks(w, .1);
  assert.equal(hp - v.hp, SF.TRAP.dmg); assert.ok(v.s.sl! > v.s.t!); assert.equal(w.snares.list.length, 0);
  const e = msgs(out, v, 'combat', 'trap'); assert.equal(e.length, 1); assert.equal(e[0].how, 'snare'); assert.equal(e[0].t, v.nid);
  assert.equal(a.noto, 'criminal', 'a crime against an innocent'); assert.ok(v.harm!.has('Ann')); assert.notEqual(v.noto, 'criminal');
  ticks(w, 1); assert.equal(hp - v.hp, SF.TRAP.dmg, 'once');
});

test('a party walks past its own snares, a ghost and a Greenhand over anyone\'s; it goes with its setter', () => {
  const { w } = world(), a = join(w, 'Ann'), b = join(w, 'Bo', 1), g = join(w, 'Gil', 7); clear(w); ticks(w, .3);
  assert.equal(w.party('Ann', { op: 'invite', nid: b.nid }), null); assert.equal(w.party('Bo', { op: 'accept' }), null);
  const s = snared(w, a); put(b, 0, 0); ticks(w, .5); assert.ok(w.snares.get(s.id, 'realm'), 'party');
  put(b, 3, 0); g.ghost = true; put(g, 0, 0); ticks(w, .3); assert.ok(w.snares.get(s.id, 'realm'), 'ghost'); g.ghost = false;
  g.gh = { s: 0 } as any; ticks(w, .3); assert.ok(w.snares.get(s.id, 'realm'), 'Greenhand'); assert.notEqual(a.noto, 'criminal');
  put(g, 9, 0); w.actors.delete('Ann'); ticks(w, .1); assert.equal(w.snares.list.length, 0, 'gone with its setter');
});

test('on a creature: it is hurt and slowed, and it is the setter\'s doing; a tame one steps over', () => {
  const { w, out } = world(), a = join(w, 'Ann'), p = w.populations.get('realm')!; clear(w); const s = snared(w, a); put(a, 4, 0);
  const key = DATA.spawners.find((q: any) => q.type === 'bear')!.key, c = p.spawnAt(key, X + 3, Y + 3)!, hp = c.hp;
  (c as any).pet = { owner: 'x' }; c.s.x = X; c.s.y = Y; (w as any).snareStep(); assert.ok(w.snares.get(s.id, 'realm'), 'tame'); delete (c as any).pet;
  (w as any).snareStep(); assert.equal(w.snares.list.length, 0); assert.equal(hp - c.hp, SF.TRAP.dmg); assert.ok(c.slowUntil! > p.now);
  assert.equal(msgs(out, a, 'combat', 'wound').at(-1).a, a.nid);
  (w as any).springSnare(s, c); assert.equal(hp - c.hp, SF.TRAP.dmg, 'a spent snare does nothing');
});

test('finding and disarming: only one you found, the skills, a shard, and a slip nobody answers for', () => {
  const { w, out, led } = world(), a = join(w, 'Ann'), t = join(w, 'Tam', 1.5); clear(w); const s = snared(w, a);
  assert.equal(w.chest('Tam', { op: 'unsnare', id: s.id }), SNARE_LINES.unknown, 'not found yet: no word of it');
  for (const k of ['detectinghidden', 'removetrap']) setSkill(t, k, 100); rng(w, .3);
  assert.equal(w.chest('Tam', { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .1);
  assert.equal(msgs(out, t, 'chest', 'found').at(-1).snares, 1); assert.deepEqual(msgs(out, t, 'chest', 'snares').at(-1).list, [{ id: s.id, x: s.x, y: s.y }]);
  assert.match(w.chest('Tam', { op: 'unsnare', id: s.id })!, /50 real Lockpicking/); setSkill(t, 'lockpicking', 100);
  put(t, 5, 0); assert.equal(w.chest('Tam', { op: 'unsnare', id: s.id }), SNARE_LINES.far); put(t, 1.5, 0);
  assert.equal(w.chest('Ann', { op: 'unsnare', id: s.id }), SNARE_LINES.mine);
  const had = SF.count(t.ch.pack, 'ironshard'); rng(w, 0); assert.equal(w.chest('Tam', { op: 'unsnare', id: s.id }), null); ticks(w, SF.TRAP.place + .1);
  assert.equal(SF.count(t.ch.pack, 'ironshard'), had + 1); assert.equal(w.snares.list.length, 0); assert.equal(led.takeCharacter('Tam').filter((e: any) => e.op === 'snare.disarm').length, 1);
  assert.notEqual(a.noto, 'criminal');
  // a slip: sprung on the disarmer, who took the risk alone
  const s2 = snared(w, a); s2.seen.add('Tam'); setSkill(t, 'removetrap', 0); ticks(w, 10); const hp = t.hp;
  (w as any).rng = () => .1; const check = SF.SK.check; SF.SK.check = () => ({ success: false, learn: null });
  try { assert.equal(w.chest('Tam', { op: 'unsnare', id: s2.id }), null); ticks(w, SF.TRAP.place + .1); } finally { SF.SK.check = check; }
  assert.equal(w.snares.get(s2.id, 'realm'), undefined); assert.ok(t.hp < hp); assert.notEqual(a.noto, 'criminal');
});
