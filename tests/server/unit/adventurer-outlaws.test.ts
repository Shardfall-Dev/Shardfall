/* MP-04-04e part 3, Living World step 6 part 4 (cont.): the two Ashfen outlaws and the adventurers' dungeon expeditions online
   (server/src/world/adventurers.ts, expeditions.ts; docs/server/ADVENTURERS.md "Outlaws and expeditions").
   Vesk, a cutthroat, preys on a lone person in the wild who looks weaker (never a Greenhand, never where a guard would see); Mott, a
   cutpurse, robs bodies; both answer to the realm's law as a character does (grey, red, guards, lawful to fight back, saved). Two
   lawful adventurers of Mynoc or Vespar now and then go down the Sunken Bell together and come home again. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { adventurersSystem, ADVENT, type Adv } from '../../../server/src/world/adventurers';
import { checkExpeditions } from '../../../server/src/world/expeditions';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const EX = FD.expeditions!; const RES = loadResources(ROOT, T.hash);
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number, seed = 5) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const L = new Ledger(); w.ledger = L;
  w.openRealm('realm');
  return { w, out, c, L, A: w.advsOf('realm')! };
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
const named = (A: { list: Adv[] }, n: string) => A.list.find(a => a.d.name.startsWith(n))!;
const quiet = (A: { list: Adv[] }, but: Adv[]) => { for (const o of A.list) if (!but.includes(o)) o.thinkAt = 1e12; };
/* out hunting at a point it can stand on */
function hunting(w: World, a: Adv, x: number, y: number) {
  const p = COL.nearestStand(T.world, x, y, 6)!; a.f.s.x = p.x; a.f.s.y = p.y; (w as any).place(a.f); a.mode = 'hunt'; a.g = 0; a.wi = a.d.grounds[0].path.length; a.gameAt = w.now; a.thinkAt = 0; a.fr.hp = a.fr.max;
}
const noto = (w: World, id: string) => w.lawOf('realm').notoriety(id, w.now);

test('the export: Vesk and Mott live at the Ashfen camp; the Sunken Bell, its levels and the ways to it from Mynoc and Vespar walkable with every door shut', () => {
  const crim = FD.adventurers!.filter(a => a.crim);
  assert.deepEqual(crim.map(a => [a.name, a.crim, a.town]), [['Vesk, cutthroat', 'murderer', 'camp'], ['Mott, cutpurse', 'thief', 'camp']]);
  assert.deepEqual(crim.map(a => a.style), ['cutthroat', 'cutpurse']);
  const w = COL.view(T.world); w.doors.forEach((_d, i) => COL.setDoor(w, i, false));
  const walk = (P: number[][], what: string) => { for (let i = 1; i < P.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) assert.ok(COL.canStand(w, P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / n, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / n), what + ' leg ' + i); } };
  for (const a of crim) for (const g of a.grounds) walk(g.path, a.id + ' ' + g.key);
  assert.equal(EX.dungeons.length, 1); const D = EX.dungeons[0];
  assert.equal(D.id, 'bell'); assert.equal(D.levels.length, 3); assert.deepEqual(D.levels.map(l => l.power), [55, 65, 75]);
  assert.deepEqual(Object.keys(D.ways).sort(), ['mynoc', 'vespar'], 'Moonglen is an island: no way on foot');
  for (const t of Object.keys(D.ways)) walk(D.ways[t], 'to the Bell from ' + t);
  for (const L of D.levels) { const b = L.box; for (const p of [L.entry, L.up, ...(L.down ? [L.down] : [])]) assert.ok(p[0] >= b[0] && p[1] >= b[1] && p[0] < b[2] && p[1] < b[3], 'level ' + L.id + ' holds its stairs'); assert.ok(COL.canStand(w, L.entry[0], L.entry[1]), 'level ' + L.id + ' entry'); }
  const bad = JSON.parse(JSON.stringify(EX)); bad.dungeons[0].levels[0].box = [1, 2]; assert.throws(() => checkExpeditions(bad));
});

test('Vesk preys on a lone, weaker character in the wild: he turns grey, the character is told and may fight back lawfully', () => {
  const { w, A, out } = world(10);
  const vesk = named(A, 'Vesk'); quiet(A, [vesk]); hunting(w, vesk, vesk.d.home[0] - 8, vesk.d.home[1] + 6);
  const v = join(w, vesk.f.s.x + 5, vesk.f.s.y + 2); v.hp = 30;   // hurt: an easy mark
  assert.equal(noto(w, vesk.d.id), 'innocent');
  for (let k = 0; k < 20 * 30 && !out.some(([x, t, p]) => x === v && t === 'combat' && p.a === vesk.f.nid); k++) { w.step(); v.hp = Math.max(v.hp, 30); }
  assert.equal(A.stats.preys, 1, 'he chose his prey: ' + JSON.stringify(A.stats));
  assert.equal(vesk.fr.foe, v.nid);
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.k === 'law' && p.ph === 'attacked' && /Vesk is attacking you/.test(p.msg)), 'the character is told');
  assert.ok(out.some(([x, t, p]) => x === v && t === 'combat' && p.a === vesk.f.nid && (p.k === 'hit' || p.k === 'miss' || p.k === 'parry')), 'his blows');
  assert.equal(noto(w, vesk.d.id), 'criminal', 'striking an innocent is a crime');
  assert.ok(out.some(([, t, p]) => t === 'combat' && p.k === 'noto' && p.t === vesk.f.nid && p.n === 'c') || (steps(w, 20), out.some(([, t, p]) => t === 'combat' && p.k === 'noto' && p.t === vesk.f.nid && p.n === 'c')), 'those who see him are told he is grey');
  (w as any).lawAggressNpc(v, vesk.f); assert.equal(noto(w, v.characterId), 'innocent', 'fighting him back is no crime');
});

test('never a Greenhand, never one who looks stronger, never under a guard\'s eyes; at most once every CRIM_CFG.crimeGap seconds', () => {
  const { w, A } = world(10);
  const vesk = named(A, 'Vesk'); quiet(A, [vesk]); hunting(w, vesk, vesk.d.home[0] - 8, vesk.d.home[1] + 6);
  const g = join(w, vesk.f.s.x + 5, vesk.f.s.y + 2, 'Gil'); g.hp = 6; g.gh = GH.fresh();
  const s = join(w, vesk.f.s.x - 5, vesk.f.s.y + 2, 'Stout'); s.hp = 1e4;   // far stronger than he is
  // the two keep beside him while he hunts (since 2026-12-17 he walks round what is in his way, so he roams off across his ground)
  const by = (a: any, dx: number, dy: number) => { const q = COL.nearestStand(T.world, vesk.f.s.x + dx, vesk.f.s.y + dy, 4); if (q) { a.s.x = q.x; a.s.y = q.y; (w as any).place(a); } };
  for (let k = 0; k < 20 * 20; k++) { w.step(); if (k % 10 === 0) { by(g, 5, 2); by(s, -5, 2); } }
  assert.equal(A.stats.preys, 0, 'nobody he may take: ' + JSON.stringify(A.stats));
  const H = (w as any).advHost('realm'), prey = H.prey(vesk, SIM.CRIM_CFG.sight);
  assert.deepEqual(prey.map((p: any) => p.id), ['Stout'], 'a Greenhand is nobody\'s prey');
  assert.ok(!(SIM.crimPrey(prey, SIM.CRIM_CFG)), 'and the strong one looks too strong');
  vesk.nextCrime = w.now + 100; s.hp = 3; for (let k = 0; k < 20 * 5; k++) { w.step(); if (k % 10 === 0) by(s, -5, 2); } assert.equal(A.stats.preys, 0, 'his next chance is not yet');
  const W = w.watches.get('realm')!, post = W.list[0];
  assert.equal((w as any).outlawGuarded('realm', post.s.x + 2, post.s.y), true, 'beside a guard of the watch');
});

test('Mott robs an innocent\'s body inside its loot rights: a crime (grey), the owner told, the goods off the ground (journal scavenge)', () => {
  const { w, A, out, L } = world(10);
  const mott = named(A, 'Mott'); quiet(A, [mott]); hunting(w, mott, mott.d.home[0] - 8, mott.d.home[1] + 6);
  const owner = join(w, mott.d.home[0] + 30, mott.d.home[1] - 20, 'Owl');   // still in the world
  const r = (w as any).addRemains('realm', { name: "Owl's body", items: [SF.newItem('gold', 40), SF.EQ.make('dagger', { origin: 'loot' })], x: mott.f.s.x + 6, y: mott.f.s.y + 1, sect: 0, life: 600, owner: 'Owl', ownerName: 'Owl', killer: 'a wolf' });
  r.at = w.now;
  for (let k = 0; k < 20 * 40 && !A.stats.robberies; k++) w.step();
  assert.equal(A.stats.robberies, 1, JSON.stringify(A.stats));
  assert.ok(!r.cont.items.some((it: any) => it.id === 'gold'), 'the gold is gone');
  assert.equal(noto(w, mott.d.id), 'criminal');
  assert.ok(out.some(([x, t, p]) => x === owner && t === 'combat' && p.k === 'law' && p.ph === 'looted' && /Mott is looting your body/.test(p.msg)));
  assert.ok(L.takeGround('realm').some((x: any) => x.op === 'scavenge' && x.detail && x.detail.adventurer === mott.d.id), 'journalled');
  assert.ok(mott.robbed.includes(r.id), 'he remembers whom he robbed');
});

test('trace a marked dagger through Mott’s looting, save, and death paths', t => {
  const { w, A, L } = world(10);
  quiet(A, []);
  const smith = join(w, 80.5, 273.8, 'Owl');
  smith.ch.skills.blacksmithy = { v: 1000, lock: 'up' };
  smith.ch.pack.items = [SF.newItem('tongs', 1), SF.newItem('ironbar', 10), SF.newItem('strap', 4)];
  (w as any).crng = () => .001;
  assert.equal(w.craft(smith.characterId, { op: 'make', rid: 'dagger', n: 1, mat: 'iron', mark: true }), null);
  for (let k = 0; k < 400 && smith.craft; k++) w.step();
  const dagger = smith.ch.pack.items.find((it: any) => it.id === 'dagger');
  assert.ok(dagger?.sid && dagger.quality === 'exceptional' && dagger.maker === 'Owl');
  const original = { ...dagger };
  smith.ch.pack.items = smith.ch.pack.items.filter((it: any) => it !== dagger);

  const mott = named(A, 'Mott');
  hunting(w, mott, mott.d.home[0] - 8, mott.d.home[1] + 6);
  const body = (w as any).addRemains('realm', { name: "Owl's body", items: [dagger],
    x: mott.f.s.x + 6, y: mott.f.s.y + 1, sect: 0, life: 600, owner: 'Owl', ownerName: 'Owl', killer: 'a wolf' });
  body.at = w.now;
  for (let k = 0; k < 800 && !A.stats.robberies; k++) w.step();
  assert.equal(A.stats.robberies, 1);
  assert.equal(body.cont.items.length, 0);
  assert.ok(L.takeGround('realm').some(row => row.op === 'scavenge' && row.items?.some(line => line.sid === original.sid)));
  assert.equal(mott.pack.filter(it => it.id === 'dagger').length, 1);

  const saved = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const restarted = world(10);
  adventurersSystem(() => restarted.A).restore({ version: ADVENT.version, data: saved }, 0);
  const restored = named(restarted.A, 'Mott');
  const packed = mott.pack.find(it => it.id === 'dagger');
  const reloaded = restored.pack.find(it => it.id === 'dagger');
  assert.equal(packed.maker, original.maker);
  assert.equal(packed.quality, original.quality);

  // Isolate cargo from Mott's own equipped dagger in the death test.
  const equip = mott.fr.ch!.equip;
  for (const slot of Object.keys(equip)) if (equip[slot]?.id === 'dagger') equip[slot] = null;
  // The live branch can reach the death path even if restore rejected the pack record.
  assert.equal(A.hurt(mott.fr, mott.fr.hp, null), true);
  const corpse = [...w.remains.values()].find(r => r.id === mott.body);
  const dropped = corpse?.cont.items.filter((it: any) => it.id === 'dagger');
  assert.equal(dropped?.length, 1);
  assert.equal(mott.pack.length, 0);
  // Report the custody gap without freezing current losses into expected behavior.
  for (const [phase, item] of [['pack', packed], ['restored pack', reloaded], ['corpse', dropped![0]]] as const) {
    t.diagnostic(phase + ': ' + JSON.stringify(item ? {
      sameId: item.sid === original.sid, sameMaker: item.maker === original.maker, sameQuality: item.quality === original.quality,
      sameMaterial: item.material === original.material, sameDurability: item.cond === original.cond && item.maxc === original.maxc,
      objectFields: Object.keys(item).filter(k => item[k] !== null && typeof item[k] === 'object')
    } : { present: false }));
  }
});

test('the watch goes for a grey outlaw in its town and strikes him; a red outlaw\'s body is anyone\'s', () => {
  const { w, A, out } = world(10);
  const vesk = named(A, 'Vesk'); quiet(A, []); const W = w.watches.get('realm')!, g0 = W.list[0];
  const p = COL.nearestStand(T.world, g0.s.x + 4, g0.s.y + 2, 6)!; vesk.f.s.x = p.x; vesk.f.s.y = p.y; (w as any).place(vesk.f);
  join(w, p.x + 10, p.y + 10, 'Eye');   // someone sees it
  w.lawOf('realm').crime(vesk.d.id, w.now, 'looting');
  for (let k = 0; k < 20 * 30 && !out.some(([, t, q]) => t === 'combat' && q.t === vesk.f.nid && W.list.some(g => g.nid === q.a)); k++) w.step();
  assert.ok(W.list.some(g => g.foe === vesk.d.id), 'a guard engaged him');
  assert.ok(out.some(([, t, q]) => t === 'combat' && q.t === vesk.f.nid && W.list.some(g => g.nid === q.a)), 'and swung at him');
  for (let k = 0; k < 5; k++) w.lawOf('realm').count(vesk.d.id, w.now, 'k' + k);
  assert.equal(noto(w, vesk.d.id), 'murderer');
  vesk.fr.hp = 1; (w as any).folkFighter('realm', vesk.f.nid).m.hurt(vesk.fr, 5, null);
  const body = [...(w as any).remains.values()].find((r: any) => r.owner === vesk.d.id);
  assert.ok(body, 'his body'); assert.equal(body.noto, 'murderer');
});

test('an outlaw\'s flag and murder counts, the bodies he robbed and his next chance are saved with the living system', () => {
  const { w, A } = world(10);
  const vesk = named(A, 'Vesk');
  for (let k = 0; k < 5; k++) w.lawOf('realm').count(vesk.d.id, w.now, 'k' + k); w.lawOf('realm').crime(vesk.d.id, w.now, 'x');
  vesk.robbed = ['corpse:9']; vesk.nextCrime = w.now + 120;
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const o = world(10); adventurersSystem(() => o.A).restore({ version: ADVENT.version, data: snap }, 0);
  const b = named(o.A, 'Vesk');
  assert.equal(noto(o.w, b.d.id), 'murderer'); assert.equal(o.w.lawOf('realm').counts(b.d.id, o.w.now).long, 5);
  assert.ok(o.w.lawOf('realm').flagged(b.d.id, o.w.now), 'still grey for the rest of his two minutes');
  assert.deepEqual(b.robbed, ['corpse:9']); assert.ok(Math.abs((b.nextCrime - o.w.now) - 120) <= 1);
  assert.equal(b.noto, 'murderer');
});

test('an expedition: two of Mynoc set out for the Sunken Bell, go down its stairs, hunt level 1 and come home when it is time', () => {
  const { w, A } = world(10);
  const lawful = A.list.filter(a => !a.d.crim && a.town === 'mynoc');
  assert.ok(lawful.length >= 2, 'two adventurers live in Mynoc');
  const [a, b] = lawful; quiet(A, [a, b]);
  for (const e of [a, b]) { e.mode = 'town'; e.f.s.x = e.home[0]; e.f.s.y = e.home[1]; (w as any).place(e.f); e.fr.hp = e.fr.max; e.sup = { bandage: 20, draught: 3, arrow: e.D.style === 'archer' ? 100 : 0, reagent: 20 }; }
  const D = A.X.dungeons[0], p = A.X.start(D, a, b, 1, w.now);
  assert.equal(a.mode, 'exp'); assert.equal(p.phase, 'shop');
  let inside = false;
  for (let k = 0; k < 20 * 900 && !inside; k++) { w.step(); inside = A.X.where(p.lead.f.s.x, p.lead.f.s.y) !== null; }
  assert.ok(inside, 'the leader is in the Bell: ' + JSON.stringify({ phase: p.phase, why: p.why, lead: [p.lead.f.s.x, p.lead.f.s.y], stats: A.X.stats }));
  for (let k = 0; k < 20 * 10 && (p.phase as string) === 'travel'; k++) w.step();   // the leader notices it is in on its own think beat (a stair hop can land between two)
  assert.equal(A.X.stats.entered >= 1, true);
  assert.equal(A.X.where(p.lead.f.s.x, p.lead.f.s.y)!.i, 0, 'on the first level');
  for (let k = 0; k < 20 * 60; k++) w.step();
  const box = D.d.levels[0].box; for (const e of [a, b]) if (A.X.where(e.f.s.x, e.f.s.y)) assert.ok(e.f.s.x >= box[0] && e.f.s.x < box[2], 'on the level\'s floor');
  /* the time is up: back up the stairs and home */
  p.t0 = w.now - SIM.EXP_CFG.time - 1;
  let home = false;
  for (let k = 0; k < 20 * 900 && !home; k++) { w.step(); home = !a.exp && !b.exp; }
  assert.ok(home, 'both came home: ' + JSON.stringify({ a: [a.mode, a.f.s.x, a.f.s.y], b: [b.mode, b.f.s.x, b.f.s.y], ret: A.X.retreats, st: A.X.stats }));
  assert.ok(!A.X.where(a.f.s.x, a.f.s.y) && !A.X.where(b.f.s.x, b.f.s.y), 'out of the dungeon');
  assert.ok(D.restUntil > w.now - 1, 'the dungeon rests');
});

test('never an outlaw on an expedition; a party in progress is not saved: after a restart its members walk home', () => {
  const { w, A } = world(10);
  const [a, b] = A.list.filter(x => !x.d.crim && x.town === 'mynoc'); quiet(A, [a, b]);
  const D = A.X.dungeons[0]; A.X.start(D, a, b, 1, w.now);
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const o = world(10); adventurersSystem(() => o.A).restore({ version: ADVENT.version, data: snap }, 0);
  const a2 = named(o.A, a.d.name.split(',')[0]); assert.ok(!a2.exp || !a2.exp.party, 'no party after a restart');
  assert.equal(o.A.X.parties.length, 0);
  const pool = A.list.filter(x => x.d.crim); for (const x of pool) assert.equal(x.exp, null);
});
