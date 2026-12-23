/* The people on the road can be hurt and helped (server/src/world/rescue.ts, docs/server/ROAD_RESCUE.md): off by default; with it on a
   hound goes for the nearest traveller and beats them down but never kills; they lie there while their companions wait, nothing goes for
   them again; a bandage brings them up (one bandage, the usual time, Healing learned) and they say truthfully what it was; or they
   get up alone. No item, gold or loot comes of it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadTownsfolk, type Folk } from '../../../server/src/world/townsfolk';
import { RESCUE, wayTo } from '../../../server/src/world/rescue';
import { World, type Actor } from '../../../server/src/world/world';
import { loadConfig } from '../../../server/src/config/index';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), FD = loadTownsfolk(ROOT, T.hash), R = adapter.load(), SF = R.SF, CR = SF.CREATION;
function world(on = true) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.rescueOn = on; const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm'); return { w, out };
}
function join(w: World, x: number, y: number, id = 'Wren', bandages = 5) {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: id + n }, i)));
  ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'bandage'); if (bandages) SF.addItem(ch.pack, Object.assign(SF.newItem('bandage', bandages), { sid: 'band-' + id }), 999);
  w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any);
  const a = w.actors.get(id)!; a.viewing = true; return a;
}
const ENV = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'a', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64') };
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
/* an encounter of people on open, unprotected ground, a player a little way off and a hound beside them */
function scene(on = true, kind = 'pilgrims', bandages = 5) {
  const W = world(on), w = W.w, rl = w.folk.get('realm')!.roadlife!, pop = w.populations.get('realm')!, G = RD.grid;
  for (let i = 0; i < G.codes.length; i++) {
    const c = RL.decode(G.codes[i]); if (!c || c.band !== 1 || c.kind !== 'plains') continue;
    const x = (i % G.w + .5) * G.cell, y = (Math.floor(i / G.w) + .5) * G.cell; if (!COL.canStand(w.worldOf('realm'), x, y) || pop.prot(x, y)) continue;
    let clear = true; for (const o of pop.byNid.values()) if (!o.dead && Math.hypot(o.s.x - x, o.s.y - y) < 45) { clear = false; break; } if (!clear) continue;
    let roll: any = null; for (let s = 0; s < 400 && !roll; s++) { const r = RL.encRoll(G.codes[i], i % G.w, Math.floor(i / G.w), s); if (r && r.kind === kind) roll = r; } if (!roll) continue;
    const a = join(w, x, y, 'Wren', bandages); (rl as any).roll = () => {}; const E = rl.start(roll, { x, y }); if (!E) { w.remove('Wren'); continue; }
    const f = E.members[0].f!; if (pop.prot(f.s.x, f.s.y)) { rl.enc.length = 0; continue; }
    steps(w, 1); return { ...W, rl, pop, a, E, f, folk: E.members.map(m => m.f!) };
  }
  throw new Error('no ground for the scene');
}
const RD = FD.roadlife!;
const hound = (s: ReturnType<typeof scene>, f: Folk = s.f, type = 'hound'): Creature => { const c = (s.rl as any).host.spawn('realm', type, f.s.x + 1.2, f.s.y) as Creature; assert.ok(c); return c; };
const said = (out: [Actor, string, any][], nid: number) => out.filter(o => o[1] === 'folk' && o[2].nid === nid && o[2].say).map(o => o[2].say as string);
const until = (w: World, n: number, ok: () => boolean) => { for (let i = 0; i < n; i++) { if (ok()) return true; w.step(); } return ok(); };
const beside = (a: Actor, f: Folk) => { a.s.x = f.s.x + .9; a.s.y = f.s.y; };

test('off by default: a hound beside a pilgrim leaves them alone, and the page hears nothing new', () => {
  assert.equal(loadConfig(ENV as any).roadRescue, false); assert.equal(loadConfig({ ...ENV, ROAD_RESCUE: 'on' } as any).roadRescue, true);
  const s = scene(false); assert.equal(s.rl.rescue, null); const c = hound(s); steps(s.w, 300);
  assert.notEqual(c.target, s.f.nid); assert.equal(s.f.act, 'walk'); const p = s.w.enterPayload(s.f) as any; assert.ok(!('road' in p) && !('max' in p));
});

test('on: the hound beats a pilgrim down, never dead; the others wait; nothing goes for them again; nothing is dropped', () => {
  const s = scene(); const c = hound(s), R1 = s.rl.rescue!, piles = [...(s.w as any).byNid.values()].filter((b: any) => b.kind === 'remains').length;
  assert.ok(until(s.w, 1600, () => s.folk.some(f => R1.down(f))), 'one of them is down');
  const f = s.folk.find(x => R1.down(x))!; assert.equal(f.act, 'wounded'); const p = s.w.enterPayload(f) as any; assert.equal(p.hp, 0); assert.equal(p.road, 1); assert.equal(p.act, 'wounded');
  assert.ok(s.out.some(o => o[1] === 'combat' && o[2].k === 'hit' && o[2].t === f.nid && o[2].a === c.nid), 'the blows are ordinary ones, seen by the player');
  c.dead || s.pop.byNid.has(c.nid); (s.rl as any).host.banish('realm', c);
  const at = s.folk.map(x => [x.s.x, x.s.y]); steps(s.w, 100); s.folk.forEach((x, i) => assert.deepEqual([x.s.x, x.s.y], at[i], 'nobody walks on while one lies there'));
  const c2 = hound(s, f); steps(s.w, 60); for (const x of s.folk) { assert.notEqual(c2.target, x.nid); assert.equal(R1.target(x.nid), null); } assert.equal(R1.stats.downed, 1);
  assert.equal([...(s.w as any).byNid.values()].filter((b: any) => b.kind === 'remains').length, piles);
});

test('a bandage brings them up: one bandage, five seconds, thanks by name with the truth about the hound, and they walk on', () => {
  const s = scene(); const c = hound(s), R1 = s.rl.rescue!; assert.ok(until(s.w, 1600, () => s.folk.some(f => R1.down(f)))); const f = s.folk.find(x => R1.down(x))!;
  (s.rl as any).host.banish('realm', c); beside(s.a, f); s.a.ch.skills.healing.v = 1000; (s.w as any).crng = () => .01;
  const it = s.a.ch.pack.items.find((i: any) => i.id === 'bandage'); s.w.item('Wren', { op: 'use', item: it.sid, on: f.nid } as any);
  assert.equal(SF.count(s.a.ch.pack, 'bandage'), 4); steps(s.w, 60); assert.ok(R1.down(f), 'it takes its time'); steps(s.w, 60);
  assert.ok(!R1.down(f)); assert.equal(f.act, 'walk'); assert.ok(R1.patient(f.nid)!.fr.hp > 0); assert.equal(R1.stats.helped, 1);
  assert.match(said(s.out, f.nid).pop()!, /^Bless you, Wren\. It was a .*hound/i);
  assert.ok(s.out.some(o => o[2].k === 'heal' && o[2].t === f.nid)); const x = f.s.x, y = f.s.y; steps(s.w, 200); assert.ok(Math.hypot(f.s.x - x, f.s.y - y) > 1, 'they walk on');
  assert.equal(R1.target(f.nid), null, 'and nothing goes for them again');
});

test('what they say is read from the world: still about and where, dead, or not seen', () => {
  const s = scene(); const c = hound(s), R1 = s.rl.rescue!; assert.ok(until(s.w, 1600, () => s.folk.some(f => R1.down(f)))); const f = s.folk.find(x => R1.down(x))!, h = R1.patient(f.nid)!;
  h.by = { nid: c.nid, name: c.d.n }; c.s.x = f.s.x + 10; c.s.y = f.s.y; assert.match(R1.thanks(h, 'Wren'), /still about, to the east\./);
  c.dead = true; assert.match(R1.thanks(h, 'Wren'), /will not do it again/); (s.rl as any).host.banish('realm', c); s.pop.byNid.delete(c.nid); assert.match(R1.thanks(h, 'Wren'), /did not see where/);
  assert.deepEqual([wayTo(0, 0, 0, -5), wayTo(0, 0, -5, 5), wayTo(0, 0, 5, -5)], ['north', 'south-west', 'north-east']);
});

test('refusals and waste: too far, not hurt, no bandage; unhelped they get up alone; two healers, one treatment', () => {
  const s = scene(true, 'pilgrims'); const R1 = s.rl.rescue!; steps(s.w, 40); const use = (id: string, nid: number) => { const a = s.w.actors.get(id)!, it = a.ch.pack.items.find((i: any) => i.id === 'bandage'); s.w.item(id, { op: 'use', item: it ? it.sid : 'none', on: nid } as any); };
  beside(s.a, s.f); use('Wren', s.f.nid); assert.equal(SF.count(s.a.ch.pack, 'bandage'), 5, 'an unhurt pilgrim costs no bandage'); s.a.s.x += 25;
  const c = hound(s); assert.ok(until(s.w, 1600, () => s.folk.some(f => R1.down(f)))); const f = s.folk.find(x => R1.down(x))!; (s.rl as any).host.banish('realm', c);
  s.a.s.x = f.s.x + 8; use('Wren', f.nid); assert.equal(SF.count(s.a.ch.pack, 'bandage'), 5, 'out of reach costs none');
  const b = join(s.w, f.s.x - .9, f.s.y, 'Bryn', 3); beside(s.a, f); for (const a of [s.a, b]) a.ch.skills.healing.v = 1000; (s.w as any).crng = () => .01;
  const h = R1.patient(f.nid)!; h.fr.max = 5; use('Wren', f.nid); use('Bryn', f.nid); steps(s.w, 130);
  assert.equal(R1.stats.helped, 1); assert.ok(s.out.some(o => /no longer needs treatment/.test(o[2].msg || '')));
  const s2 = scene(); const c2 = hound(s2), R2 = s2.rl.rescue!; assert.ok(until(s2.w, 1600, () => s2.folk.some(x => R2.down(x)))); const g = s2.folk.find(x => R2.down(x))!; (s2.rl as any).host.banish('realm', c2);
  steps(s2.w, 20 * (RESCUE.lie + 2)); assert.ok(!R2.down(g)); assert.equal(g.act, 'walk'); assert.equal(R2.stats.alone, 1);
});

test('they leave with their encounter and nothing of them is kept', () => {
  const s = scene(); const R1 = s.rl.rescue!; steps(s.w, 40); assert.equal(R1.size, s.folk.length); s.w.remove('Wren'); steps(s.w, 20 * 5); assert.equal(s.rl.enc.length, 0); assert.equal(R1.size, 0);
});

test('brigands rob whom they meet; a passive beast (a grey wolf, a deer) leaves them be; a character nearer than the traveller is its first choice', () => {
  const s = scene(), R1 = s.rl.rescue!; s.a.s.x += 40; hound(s, s.f, 'bandit'); assert.ok(until(s.w, 1600, () => s.folk.some(f => R1.down(f))), 'robbed');
  const q = scene(); const g = hound(q, q.f, 'grey_wolf'); steps(q.w, 300); assert.ok(!q.folk.some(f => f.nid === g.target)); assert.equal(q.rl.rescue!.stats.struck, 0);
  const n = scene(); const c = hound(n); n.a.s.x = c.s.x + .3; n.a.s.y = c.s.y; steps(n.w, 25); assert.equal(c.target, n.a.nid);
});
