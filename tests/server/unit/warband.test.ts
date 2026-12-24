/* The warband (shared/warband.js, server/src/world/warband.ts, docs/design/WARBAND.md): its roads are walkable and keep off towns and the
   starter grounds; two people and fifty get a fight their size; the chief's fall pays everyone who fought, once, in one write with the
   row that owed it; a restart carries on; nothing happens while it is switched off. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import WB = require('../../../shared/warband');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { loadConfig } from '../../../server/src/config';
import { defaultSystems } from '../../../server/src/world/living';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), FD = loadTownsfolk(ROOT, T.hash), R = adapter.load(), SF = R.SF, CR = SF.CREATION;
const prot = (x: number, y: number) => (DATA.ground[Math.floor(y) * DATA.W + Math.floor(x)] & 1) === 1;
const nearProt = (x: number, y: number, r: number) => { for (let a = -r; a <= r; a += 2) for (let b = -r; b <= r; b += 2) if (a * a + b * b <= r * r && prot(x + a, y + b)) return true; return false; };

function world(on = true) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, townsfolk: FD });
  w.warbandOn = on; const out: [Actor, any][] = []; w.setSink((a, t, p) => { if (t === 'combat') out.push([a, p]); });
  w.openRealm('realm'); return { w, out };
}
function join(w: World, x: number, y: number, id: string, acc = 'acc-' + id) {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 30, dex: 30, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: id + n }, i)));
  const a = w.add({ characterId: id, accountId: acc, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor as Actor;
  a.viewing = true; return a;
}
const bankGold = (a: Actor) => SF.count((a.ch as any).bank, 'gold');
const seconds = (w: World, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { if (each) each(); for (let k = 0; k < 20; k++) w.step(); } };
/* everyone strikes in turn until the band is broken (a blow of `dmg` at whatever of it stands) */
function fight(w: World, who: Actor[], max = 1200, dmg = 30) {
  const W = w.warbandOf('realm'), P = w.populations.get('realm')!; let most = 0, t = 0;
  for (; t < max && W.cur; t++) seconds(w, 1, () => { const B = W.cur!; most = Math.max(most, B.list.length); who.forEach((a, i) => { (a as any).hp = 1e5; const c = B.chief || (B.list.length ? B.list[i % B.list.length].c : null); if (c && !c.dead) P.hurt(c, dmg, a as any); }); });
  return { most, t };
}

test('the warpaths: walkable, off town ground, clear of the starter grounds, camped near the town they threaten', () => {
  const grid = FD.roadlife!.grid, towns = new Map(FD.roadlife!.wild.map(t => [t[0], t]));
  for (const p of WB.PATHS) {
    assert.ok(WB.BANDS[p.band] && towns.has(p.town) && p.town !== 'abeerdoom', p.id); const L = WB.pathLen(p); assert.ok(L > 140 && L < 480, `${p.id} ${L.toFixed(0)} m`);
    for (let d = 0; d <= L; d += .5) {
      const [x, y] = WB.at(p, d); assert.ok(COL.canStand(T.world, x, y), `${p.id} blocked at ${d} m (${x.toFixed(1)}, ${y.toFixed(1)})`); assert.ok(!prot(x, y), p.id + ' on town ground');
      const c = RL.decode(RL.codeAt(grid, ...RL.cellOf(x, y))); assert.ok(!c || !c.starter, p.id + ' in the starter grounds'); assert.ok(Math.hypot(x - 414, y - 1050) > 500, p.id + ' near Abeerdoom');
    }
    const [ex, ey] = p.pts[p.pts.length - 1], t = towns.get(p.town)!; assert.ok(Math.hypot(ex - t[1], ey - t[2]) < 175, p.id + ' ends near its town'); assert.ok(!nearProt(ex, ey, 34), p.id + ' camps outside a bow shot of town ground');
    for (const end of [p.pts[0], p.pts[p.pts.length - 1]]) { let ok = 0; for (let i = 0; i < 44; i++) { const [ox, oy] = WB.post(i); if (COL.canStand(T.world, end[0] + ox, end[1] + oy)) ok++; } assert.ok(ok >= 36, `${p.id}: ${ok} of 44 posts free`); }
  }
  for (const b of Object.values(WB.BANDS)) { const f = new Set(b.ranks.map(r => DATA.species[r[0]].f)); f.add(DATA.species[b.chief].f); assert.equal(f.size, 1, b.n + ' is one people: they do not fight each other'); for (const k of [...Object.keys(b.hoard.loot), ...b.hoard.rare.map(r => r[0])]) assert.ok(SF.ITEMS[k], k); }
  for (const t of WB.types()) assert.ok(DATA.spawners.some(s => s.key === 'wb:' + t && s.max === 0), t);
});

test('the switch: off unless the environment says on, and off it does nothing at all', () => {
  const base = { PUBLIC_URL: 'http://localhost:8787', DATABASE_URL: 'postgres://x@localhost/x', SUPABASE_AUTH_URL: 'http://localhost:9999', SUPABASE_ANON_KEY: 'anon', SESSION_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64') };
  assert.equal(loadConfig({ ...base }).warband, false); assert.equal(loadConfig({ ...base, WARBAND: 'on' }).warband, true);
  const { w } = world(false); assert.equal(w.warbandOn, false); assert.ok(!defaultSystems(w, 'realm').some(s => s.key === 'warband'));
  w.warbandOn = true; assert.ok(defaultSystems(w, 'realm').some(s => s.key === 'warband'));
});

test('the timetable: it waits for two people, is told to the whole realm, marches unseen at no cost and camps before the town', () => {
  const { w, out } = world(), W = w.warbandOf('realm'), P = w.populations.get('realm')!; const before = P.creatures.size;
  W.nextAt = w.now; join(w, 92, 300, 'Wren'); seconds(w, 3); assert.equal(W.cur, null, 'one person is not enough'); join(w, 93, 301, 'Tam'); seconds(w, 2);
  const B = W.cur!; assert.ok(B && B.ph === 'muster'); assert.equal(out.filter(([, p]) => p.k === 'warband' && /mustering/.test(p.msg || '')).length, 2, 'both are told, far away as they are');
  assert.match(w.warbandOf('realm').cry(0)!, /To arms!/); B.until = w.now; seconds(w, 2); assert.equal(B.ph as string, 'march');
  const at = B.at; seconds(w, 20); assert.ok(Math.abs(B.at - at - 20) < 2, 'a metre a second'); assert.equal(B.list.length, 0); assert.ok(![...P.creatures].some(c => c.sp.key.startsWith('wb:')), 'nobody near: no creature');
  B.at = WB.pathLen(B.path) - 1; seconds(w, 3); assert.equal(B.ph as string, 'stand'); B.until = w.now; seconds(w, 2);
  assert.equal(W.cur, null); assert.equal(W.stats.left, 1); assert.ok(W.nextAt - w.now >= WB.CFG.gap[0] - 5); assert.ok(out.some(([, p]) => p.ph === 'left' && /go(es)? home/.test(p.msg))); assert.ok(before > 1000);
});

for (const [n, lo, hi] of [[2, 10, 30], [50, 100, 160]] as const) test(`${n} people: a fight their size, broken, and a fair share each`, () => {
  const { w, out } = world(), W = w.warbandOf('realm'), P = w.populations.get('realm')!, B = W.muster('kragmaw-vespar'), [x, y] = B.path.pts[0];
  const who = Array.from({ length: n }, (_, i) => join(w, x + 16 * Math.cos(i), y + 16 * Math.sin(i), 'F' + i)), idler = join(w, x + 20, y, 'Idler'), alt = join(w, x + 18, y + 3, 'Second', 'acc-F0');
  seconds(w, 2); assert.ok(B.here && B.list.length >= 4); assert.ok(B.list.every(m => m.c.passing && P.creatures.has(m.c))); assert.ok(!JSON.stringify(P.pack()).includes(B.list[0].c.id), 'never saved');
  const gold0 = who.map(bankGold), r = fight(w, who.concat([alt]), 1200, n === 2 ? 12 : 5);
  assert.equal(W.stats.won, 1, 'broken'); assert.ok(W.stats.fallen >= lo && W.stats.fallen <= hi, `${W.stats.fallen} raiders fell`); assert.ok(r.most <= WB.CFG.alive[2] && r.most >= (n === 2 ? 5 : 30), `${r.most} on the field at once`);
  seconds(w, 4); const got = who.map((a, i) => bankGold(a) - gold0[i]);
  for (let i = 0; i < n; i++) { const pair = i ? got[i] : got[0] + bankGold(alt); assert.ok(pair >= 160 && pair <= 240, `F${i} got ${pair}`); }   // F0 and its second character: one share between them
  assert.equal(bankGold(idler), 0, 'who only watched has none'); assert.equal(W.owed.length, 0); assert.ok(out.some(([a, p]) => a === who[n - 1] && p.ph === 'share' && /in your bank/.test(p.msg)));
  assert.ok(![...P.creatures].some(c => c.sp.key.startsWith('wb:')), 'the rest are gone');
});

test('what counts: harm (a pet\'s is its master\'s), blows taken by a fighter, a wound closed on a fighter; not standing about', () => {
  const { w } = world(), W = w.warbandOf('realm'), B = W.muster('trollgate-mynoc'), [x, y] = B.path.pts[0]; const a = join(w, x + 12, y, 'Ann'), h = join(w, x + 14, y, 'Heal'); seconds(w, 1);
  const c = B.list[0].c, id = (v: Actor) => ({ id: v.characterId, acc: v.accountId });
  W.taken(c, id(h), 500); W.helped(id(h), a.characterId, 50); assert.equal(B.who.size, 0, 'nobody fights yet: neither counts');
  w.populations.get('realm')!.hurt(c, 10, a as any); assert.equal(B.who.get('Ann')!.pts, 10); w.populations.get('realm')!.hurt(c, 5, { nid: 1, s: c.s, pet: { owner: 'Ann' } } as any); assert.equal(B.who.get('Ann')!.pts, 15);
  W.helped(id(h), 'Ann', 50); assert.equal(B.who.get('Heal')!.pts, 50); W.helped(id(a), 'Ann', 50); assert.equal(B.who.get('Ann')!.pts, 15, 'not one\'s own wounds'); W.taken(c, id(a), 20); assert.equal(B.who.get('Ann')!.pts, 25);
  w.populations.get('realm')!.hurt(B.list[1].c, 1e6, a as any); assert.ok(B.who.get('Ann')!.pts < 25 + 200, 'no more than the health it had');
});

test('out of sight it folds into its numbers; seen again it stands where it was, as hurt as it was', () => {
  const { w } = world(), W = w.warbandOf('realm'), P = w.populations.get('realm')!, B = W.muster('kragmaw-southwatch'), [x, y] = B.path.pts[0]; const a = join(w, x + 14, y, 'Ann'); seconds(w, 1); assert.ok(B.here);
  B.fallen = B.need; seconds(w, 2); assert.ok(B.out && B.chief && B.chief.d.boss); (a as any).hp = 1e6; P.hurt(B.chief!, B.chief!.max * .5, a as any); seconds(w, 1); assert.ok(Math.abs(B.hp - .5) < .02);
  a.s.x = 92; a.s.y = 300; seconds(w, WB.CFG.foldAfter + 2); assert.ok(!B.here && !B.chief && !B.list.length); assert.ok(![...P.creatures].some(c => c.sp.key.startsWith('wb:')));
  a.s.x = x + 14; a.s.y = y; seconds(w, 3); const c = B.chief as Creature | null; assert.ok(c && Math.abs(c.hp / c.max - .5) < .02, 'it did not heal');
});

test('a Greenhand is left alone until it strikes', () => {
  const { w } = world(), W = w.warbandOf('realm'), B = W.muster('kragmaw-vespar'), [x, y] = B.path.pts[0]; const a = join(w, x + 6, y, 'New'); (a as any).gh = { s: 0, end: null }; const hp = (a as any).hp;
  seconds(w, 25); assert.ok(B.list.length >= 4); assert.equal((a as any).hp, hp, 'not a scratch'); assert.ok(B.list.every(m => m.c.target !== a.nid));
});

test('a restart: the band, the shares owed and the timetable come back; a share is written as paid only in its owner\'s own write', () => {
  const { w } = world(), W = w.warbandOf('realm'), B = W.muster('scalemire-southwatch'); B.ph = 'march'; B.at = 100; B.fallen = 7; B.need = 14; B.who.set('Ann', { acc: 'acc-Ann', pts: 300, at: w.now });
  W.owed.push({ id: '1:Ann', c: 'Ann', band: 'orcs', seed: 77, until: w.now + 1000 }); const row = JSON.parse(JSON.stringify(W.save()));
  const two = world().w, V = two.warbandOf('realm'); V.restore(row, 60); const C = V.cur!; assert.deepEqual([C.path.id, C.ph, C.at, C.fallen, C.need, C.who.get('Ann')!.pts], ['scalemire-southwatch', 'march', 100, 7, 14, 300]);
  assert.equal(V.owed.length, 1); two.vendorsLive = true; const a = join(two, 92, 300, 'Ann'); seconds(two, 2); const paid = bankGold(a); assert.ok(paid >= 160); assert.equal(V.owed.length, 0);
  assert.ok(two.claims.due('Ann')); assert.equal(V.save({ writer: 'Tam' } as any).owed.length, 1, 'another\'s write still owes it'); assert.equal(V.save({ writer: 'Ann' } as any).owed.length, 0, 'its own does not'); two.claims.written('Ann', true); assert.equal(V.save().owed.length, 0);
  /* the crash before Ann's write: the same row again pays the same share */
  const three = world().w, U = three.warbandOf('realm'); U.restore(row, 60); const b = join(three, 92, 300, 'Ann'); seconds(three, 2); assert.equal(bankGold(b), paid, 'the same roll');
  const four = world().w.warbandOf('realm'); four.restore(row, 7200); assert.equal(four.cur, null, 'down for long: it has gone home'); assert.equal(four.owed.length, 0, 'and a share out of time is gone');
  assert.throws(() => four.restore({ v: 2 } as any, 0)); assert.throws(() => four.restore(Object.assign({}, row, { cur: { path: 'kragmaw-vespar' } }), 0));
});

test('its strength follows those who fight it: new characters meet an easier band, grandmasters the full one, and the kinds in the wild are untouched', () => {
  const m = (s: number, t: number, hp: number) => WB.levelFor(WB.might(k => k === 'swordsmanship' ? s : k === 'tactics' ? t : 0, hp));
  assert.ok(m(66, 45, 79) <= .3, 'a first evening'); assert.equal(m(100, 100, 100), 1); assert.ok(m(75, 75, 93) > .5 && m(75, 75, 93) < 1);
  const b = WB.BANDS.orcs; for (const f of [2, 10, 50]) { assert.equal(WB.ranksFor(b, f, 1), WB.ranksFor(b, f)); assert.equal(WB.chiefHp(f, 1), WB.chiefHp(f)); assert.ok(WB.chiefHp(f, .2) < WB.chiefHp(f) * .5 && WB.guardFor(b, f, .2) < WB.guardFor(b, f)); }
  const { w } = world(), W = w.warbandOf('realm'), B = W.muster('kragmaw-vespar'), [x, y] = B.path.pts[0], a = join(w, x + 20, y, 'NEW'), was = JSON.stringify(DATA.species.orc);
  seconds(w, 3); assert.ok(B.lvl <= .3 && B.list.length > 0, 'level ' + B.lvl); for (const { c } of B.list) { assert.ok(c.d.dmg![1] < DATA.species[c.type].dmg![1] && c.max < DATA.species[c.type].hp); assert.ok(c.hp <= c.max); }
  assert.equal(JSON.stringify(DATA.species.orc), was); const ch = a.ch as any; for (const k of ['swordsmanship', 'tactics']) ch.skills[k] = { v: 1000, lock: 'raise' }; ch.str = 100;
  seconds(w, 2); assert.equal(B.lvl, 1); for (const { c } of B.list) { assert.equal(c.max, DATA.species[c.type].hp); assert.deepEqual(c.d.dmg, DATA.species[c.type].dmg); }
});

test('a band nobody can beat goes home by itself, also while it is being fought all the time', () => {
  const { w } = world(), W = w.warbandOf('realm'), B = W.muster('kragmaw-vespar'), t0 = w.now, last = WB.CFG.muster + WB.pathLen(B.path) + WB.CFG.stand + WB.CFG.over;
  const P = w.populations.get('realm')!, [x, y] = B.path.pts[0], a = join(w, x + 20, y, 'ONE'), b = join(w, x + 20, y + 1, 'TWO');
  while (W.cur && w.now - t0 < last + 60) seconds(w, 5, () => { const c = B.list[0]?.c; if (c && !c.dead) { P.hurt(c, 1, a as any); c.hp = c.max; } a.hp = b.hp = 70; });
  assert.equal(W.cur, null); assert.equal(W.stats.left, 1); assert.equal(W.stats.won, 0); assert.ok(w.now - t0 <= last + 10, 'after ' + (w.now - t0)); assert.equal(W.owed.length, 0); assert.ok(!B.list.length && [...P.creatures].every(c => c.raid !== B));
});

test('the lines fit the band: one host is, many spears are', () => {
  const said = (id: string) => { const b = (WB.BANDS as any)[id], L = WB.LINES as any, p = WB.PATHS.find((o: any) => o.band === id)!; return ['muster', 'march', 'stand', 'half', 'won', 'left'].map(k => L[k](b, 'Mynoc')).concat([0, 1].map(k => WB.cry(p, 'muster', k)), WB.cry(p, 'march', 0), WB.cry(p, 'stand', 0)).join('\n'); };
  for (const id of ['giants', 'lizards']) assert.doesNotMatch(said(id), /(hungerers|spears) (is|has|means|marches|musters|goes)\b|\b(It will not|Break it|drive it)\b/);
  assert.match(said('giants'), /The Trollgate hungerers are mustering in the wilds and mean to march on Mynoc!/);
  assert.match(said('orcs'), /The Kragmaw host is mustering in the wilds and means to march on Mynoc!/); assert.doesNotMatch(said('orcs'), /host (are|have|mean|march|muster)\b/);
});
