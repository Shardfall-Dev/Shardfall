/* MP-04-04e part 2, Living World step 6 part 4 (cont.): the adventurers' wear and repairs, skill gains, the ghost's walk and moving on
   to another town online (server/src/world/adventurers.ts; docs/server/ADVENTURERS.md "Wear, learning, death and moving on").
   Their kit wears under blows and is mended in town (the price to their town's smith, up to the purse's cap); they learn their skills
   and stats on their own body as the offline adventurer; a fallen one's ghost walks to a healer, rises and goes back for its body (or
   buys its lost kit again from its bank); every few trips one of Mynoc or Vespar moves on along the road to the other town. Saved. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadTownsfolk, FOLK } from '../../../server/src/world/townsfolk';
import { adventurersSystem, checkAdvTowns, ADVENT, type Adv } from '../../../server/src/world/adventurers';
import { PURSES } from '../../../server/src/world/purses';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const AT = FD.advTowns!;
const HOUR_MS = 300_000;
const clockAt = (hour: number) => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * HOUR_MS;
function world(hour: number, seed = 5) {
  const c = { t: clockAt(hour) };
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => c.t), seed }, combat: { SF, seed: 9 }, economy: ECO, townsfolk: FD });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const L = new Ledger(); w.ledger = L;
  w.openRealm('realm');
  return { w, out, c, L, A: w.advsOf('realm')!, P: w.pursesOf('realm')! };
}
const steps = (w: World, n: number, c?: { t: number }) => { for (let i = 0; i < n; i++) { w.step(); if (c) c.t += 50; } };
function join(w: World, x: number, y: number, id = 'Wren') {
  const v = R.validateCreation({ name: id, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  const p = COL.nearestStand(T.world, x, y, 6)!;
  return w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'realm', info: { characterId: id, name: id, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch } as any).actor;
}
const remainsOf = (w: World) => [...(w as any).remains.values()] as any[];
const named = (A: { list: Adv[] }, n: string) => A.list.find(a => a.d.name.startsWith(n))!;
const tenths = (a: Adv) => Object.values(a.fr.ch.skills as Record<string, { v: number }>).reduce((s, k) => s + k.v, 0);
/* in town at home, rested and stocked, ready to go out */
function ready(w: World, a: Adv) {
  a.mode = 'town'; a.f.s.x = a.home[0]; a.f.s.y = a.home[1]; (w as any).place(a.f); a.fr.hp = a.fr.max; a.townAt = -1e9; a.busyAt = 1e12; a.thinkAt = 0;
  a.sup = { bandage: 12, draught: 2, arrow: a.D.style === 'archer' ? 80 : 0, reagent: a.D.style === 'mage' || a.D.style === 'healer' ? 10 : 0 }; a.pack = []; a.haul = 0;
}

test('the export: hubs, newcomers\' homes, every way to a hub and the Mynoc–Vespar road walkable with every door shut', () => {
  const w = COL.view(T.world); w.doors.forEach((_d, i) => COL.setDoor(w, i, false));
  const walk = (P: number[][], what: string) => { for (let i = 1; i < P.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) assert.ok(COL.canStand(w, P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k / n, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k / n), what + ' leg ' + i); } };
  assert.deepEqual(Object.keys(AT.hubs).sort(), ['moonglen', 'mynoc', 'vespar']);
  assert.ok(AT.roads['mynoc>vespar'], 'the road between Mynoc and Vespar'); assert.ok(!Object.keys(AT.roads).some(k => k.includes('moonglen')), 'Moonglen is an island: no road');
  for (const r of Object.keys(AT.roads)) walk(AT.roads[r], r);
  for (const a of FD.adventurers!.filter(x => !x.crim)) walk(AT.toHub[a.id], a.id);   // the outlaws never move town
  for (const t of Object.keys(AT.guests)) { assert.ok(AT.guests[t].length >= 1, t); for (const p of AT.guests[t]) walk([AT.hubs[t], p], t + ' newcomer'); }
  const bad = JSON.parse(JSON.stringify(AT)); bad.roads['vespar>mynoc'] = bad.roads['mynoc>vespar']; assert.throws(() => checkAdvTowns(bad, FD.adventurers!), /bad road/);   // checkAdvTowns looks at the lawful only
});

test('wear and repairs: blows wear its kit; in town the worn pieces are mended, the price to its town\'s smith up to the cap', () => {
  const { w, A, P } = world(10);
  const a = named(A, 'Brenna'), eq = a.fr.ch.equip, pop = w.populations.get('realm')!;
  const c = [...pop.creatures].find(x => !x.dead && !x.pet && x.d.temper !== 'passive' && !x.sp.camp && (x.d.diff ?? 30) >= 30)!;
  c.s.x = a.f.s.x + 1; c.s.y = a.f.s.y; (w as any).place(c);
  const cond0 = Object.fromEntries(Object.keys(eq).filter(k => eq[k]).map(k => [k, eq[k].cond]));
  for (let k = 0; k < 300; k++) { a.fr.hp = a.fr.max; (w as any).creatureHitsFolk(c, a.f.nid); }
  assert.ok(Object.keys(cond0).some(k => eq[k].cond < cond0[k]), 'a blow wore a piece');
  for (let k = 0; k < 60; k++) { a.fr.sw.t = -1e9; a.fr.sw.ready = true; c.hp = c.max; (w as any).escortSwing(a.fr, c.nid, 1); }
  assert.ok(eq.weapon.cond < cond0.weapon, 'its mace wore on the creature');
  /* badly worn: it goes home for repairs (SIM.advChoose 'gear needs repair') */
  eq.chest.cond = Math.floor(eq.chest.maxc * .3); assert.ok(A.worst(a) < SIM.ADV_CFG.repairBelow);
  const G = a.G.findIndex(g => !g.road), P0 = a.G[G].path; a.g = G; a.wi = 2; a.f.s.x = P0[1][0]; a.f.s.y = P0[1][1]; (w as any).place(a.f); a.mode = 'out'; a.gameAt = w.now; a.thinkAt = 0;   // on its way out
  a.fr.hp = a.fr.max; a.fr.foe = 0; c.s.x = 10; c.s.y = 10; (w as any).place(c);
  steps(w, FOLK.thinkTicks + 1); assert.equal(a.mode, 'return', 'home for repairs');
  /* in town: mended, paid from purse then bank, into Brega's purse */
  const smith = ECO.posts.find(p => p.town === 'mynoc' && p.role === 'smith')!; P.of(smith.key).g = 100;
  const want = Object.keys(eq).filter(k => eq[k] && eq[k].maxc && eq[k].cond < eq[k].maxc * ADVENT.repairAt).reduce((s, k) => s + Math.ceil((eq[k].maxc - eq[k].cond) / eq[k].maxc * (SF.PRICES[eq[k].id] || 20) * ADVENT.repairRate), 0);
  a.pack = []; a.gold = 40; a.bank = 500; const money0 = a.gold + a.bank;
  a.mode = 'town'; a.f.s.x = a.home[0]; a.f.s.y = a.home[1]; (w as any).place(a.f); a.busyAt = 0; a.thinkAt = 0; for (let k = 0; k <= FOLK.thinkTicks; k++) w.step();
  for (const k of Object.keys(eq)) if (eq[k] && eq[k].maxc) assert.ok(eq[k].cond >= eq[k].maxc * ADVENT.repairAt, k + ' mended');
  assert.equal(eq.chest.cond, eq.chest.maxc); assert.equal(money0 - a.gold - a.bank, want, 'the price'); assert.ok(Math.abs(P.of(smith.key).g - Math.min(PURSES.cap, 100 + want)) < 1, 'into the smith\'s purse: ' + P.of(smith.key).g + ' ' + want);
  assert.ok(A.stats.repairs > 0 && Math.abs(A.stats.repairIn - want) < 1, JSON.stringify(A.stats));
  /* nothing to pay with: not tried again for a while */
  eq.chest.cond = 1; a.gold = 0; a.bank = 0; a.busyAt = 0; a.thinkAt = 0; for (let k = 0; k <= FOLK.thinkTicks; k++) w.step();
  assert.equal(eq.chest.cond, 1); assert.ok(w.now - a.noRepair < 2);
});

test('learning: blows, bandages and spells raise its skills on its own body; its health follows its Strength', () => {
  const { w, A } = world(10);
  const a = named(A, 'Aldric'), f = named(A, 'Fenwick'), pop = w.populations.get('realm')!;
  const c = [...pop.creatures].find(x => !x.dead && !x.pet && x.d.temper !== 'passive' && !x.sp.camp && (x.d.diff ?? 30) >= 40)!;
  c.s.x = a.f.s.x + 1; c.s.y = a.f.s.y; (w as any).place(c);
  const t0 = tenths(a), sw0 = a.fr.ch.skills.swordsmanship.v;
  for (let k = 0; k < 800; k++) { a.fr.sw.t = -1e9; a.fr.sw.ready = true; c.hp = c.max; (w as any).escortSwing(a.fr, c.nid, 1); a.fr.hp = a.fr.max; (w as any).creatureHitsFolk(c, a.f.nid); }
  a.fr.ch.equip.weapon.cond = a.fr.ch.equip.weapon.maxc;
  assert.ok(a.fr.ch.skills.swordsmanship.v > sw0 || tenths(a) > t0, 'it learned in the fight');
  const t1 = tenths(f);
  const h0 = f.fr.ch.skills.healing.v, m0g = f.fr.ch.skills.magery.v;
  for (let k = 0; k < 400; k++) {   // a bandage (advTendTick) and a Lesser Mend (advPrepTick), each finished at once
    f.fr.hp = Math.floor(f.fr.max * .5); f.tend = { kind: 'heal', t1: 0, slips: 0 }; (A as any).finishTend(f, w.now);
    f.prep = { id: 'magery.04', t1: 0, t: f.f.nid, self: true }; (A as any).finishCast(f, w.now);
  }
  assert.ok(f.fr.ch.skills.healing.v > h0 || f.fr.ch.skills.magery.v > m0g, 'Healing or Magery rose');
  assert.ok(tenths(f) > t1, 'the healer learned from its bandages and spells');
  a.thinkAt = 0; f.thinkAt = 0; steps(w, FOLK.thinkTicks + 1);
  assert.ok(A.stats.gains >= (tenths(a) - t0) + (tenths(f) - t1) - 1, 'counted: ' + A.stats.gains);
  a.fr.ch.str -= 10; a.thinkAt = 0; const m0 = a.fr.max; steps(w, FOLK.thinkTicks + 1); assert.ok(a.fr.max < m0, 'health follows Strength');
  /* saved and back */
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot()));
  const o = world(10); adventurersSystem(() => o.A).restore({ version: ADVENT.version, data: snap }, 0);
  const b = named(o.A, 'Aldric'); assert.equal(tenths(b), tenths(a)); assert.equal(b.fr.ch.str, a.fr.ch.str); assert.equal(b.fr.max, a.fr.max);
  for (const k of Object.keys(a.fr.ch.equip)) { const x = a.fr.ch.equip[k], y = b.fr.ch.equip[k]; assert.equal(!!y, !!x, k); if (x) { assert.equal(y.id, x.id); assert.ok(Math.abs(y.cond - x.cond) < .01, k); } }
});

test('the ghost\'s walk: to the nearest healer, raised at a quarter of its health, back to its body for its kit and things', () => {
  const { w, A, L } = world(10);
  const a = named(A, 'Corvin'), eq = a.fr.ch.equip, G = a.G.findIndex(g => !g.road);
  a.g = G; a.wi = a.G[G].path.length; a.f.s.x = a.G[G].x; a.f.s.y = a.G[G].y; (w as any).place(a.f); a.mode = 'hunt';
  a.pack = [{ id: 'hide', qty: 4 }]; a.gold = 30; const weapon = eq.weapon.id;
  a.fr.hp = 1; A.hurt(a.fr, 5, null);
  const body = remainsOf(w).find(r => r.owner === a.d.id)!; assert.ok(body, 'its body'); assert.ok(body.cont.items.some((it: any) => it.id === weapon), 'its kryss on it');
  assert.equal(eq.weapon, null, 'off its back'); assert.equal(a.mode, 'ghost'); assert.ok(a.healer, 'a healer to walk to');
  const H = ECO.posts.filter(p => p.role === 'healer'), near = H.reduce((m, p) => Math.min(m, Math.hypot(p.x - a.f.s.x, p.y - a.f.s.y)), Infinity);
  assert.ok(Math.abs(Math.hypot(a.healer!.x - a.f.s.x, a.healer!.y - a.f.s.y) - near) < .01, 'the nearest');
  L.takeGround('realm');
  let walked = 0; for (let k = 0; k < 20 * 400 && a.fr.dead !== null; k++) { const x = a.f.s.x; w.step(); walked += Math.abs(a.f.s.x - x); }
  assert.equal(a.fr.dead, null, 'raised'); assert.ok(walked > 5, 'it walked'); assert.equal(a.fr.hp, Math.ceil(a.fr.max * ADVENT.riseHp)); assert.equal(A.stats.rises, 1);
  assert.equal(a.mode, 'reclaim');
  for (let k = 0; k < 20 * 400 && a.body; k++) w.step();
  assert.equal(a.body, null); assert.equal(A.stats.reclaimed, 1, JSON.stringify(A.stats));
  assert.ok(eq.weapon && eq.weapon.id === weapon, 'its kryss back in hand'); assert.ok(!('sid' in eq.weapon));
  assert.ok(a.pack.some(it => it.id === 'hide' && it.qty === 4), 'its loot back');
  assert.ok(!remainsOf(w).some(r => r.id === body.id && r.cont.items.length), 'its body bare');
  const j = L.takeGround('realm').filter(e => e.op === 'scavenge' && e.detail && e.detail.own); assert.equal(j.length, 1); assert.ok(j[0].gold <= 0, 'its purse off the ground: a sink');
  assert.ok(a.mode === 'return' || a.mode === 'town' || a.mode === 'fight' || a.mode === 'flee', 'home: ' + a.mode);
});

test('a ghost nobody sees is beside the healer after ADV_CFG.ghostWait; a body gone means buying its kit again from the bank', () => {
  const { w, A } = world(10);
  const a = named(A, 'Aldric'), eq = a.fr.ch.equip;
  a.fr.hp = 1; A.hurt(a.fr, 5, null); assert.equal(a.mode, 'ghost');
  const body = remainsOf(w).find(r => r.owner === a.d.id)!; (w as any).removeRemains(body);
  a.fr.dead = w.now - SIM.ADV_CFG.ghostWait - 1; a.f.s.x = a.G[0].x; a.f.s.y = a.G[0].y; (w as any).place(a.f);
  steps(w, 2); assert.equal(a.fr.dead, null, 'raised'); assert.equal(A.stats.ghostHops, 1);
  assert.ok(ECO.posts.some(p => p.role === 'healer' && Math.hypot(p.x - a.f.s.x, p.y - a.f.s.y) < 4), 'beside a healer');
  assert.equal(a.body, null); assert.equal(A.stats.lostBodies, 1);
  /* home with nothing: it buys its kit back (one piece an errand) */
  a.mode = 'town'; a.f.s.x = a.home[0]; a.f.s.y = a.home[1]; (w as any).place(a.f); a.bank = 2000; a.gold = 0; a.fr.hp = a.fr.max;
  for (let k = 0; k < 20 * 60 && (!eq.weapon || !eq.chest); k++) w.step();
  assert.ok(eq.weapon && eq.weapon.id === a.D.weapon, 'a new sword'); assert.ok(A.stats.rekits >= 2 && A.stats.rekitGold > 0); assert.ok(a.bank < 2000);
});

test('moving on: from Vespar along the road to Mynoc, a newcomer\'s home beside the hub, hunting the hub\'s grounds, shopping in Mynoc', () => {
  const { w, A, c } = world(10);
  const a = named(A, 'Aldric'); ready(w, a); a.dry = ADVENT.dryOutings;
  steps(w, FOLK.thinkTicks + 1); assert.equal(a.mode, 'travel'); assert.equal(a.trip!.to, 'mynoc'); assert.equal(A.stats.moves, 1);
  assert.ok(AT.guests.mynoc.some(p => p[0] === a.trip!.home[0] && p[1] === a.trip!.home[1]), 'a newcomer\'s home');
  /* saved mid-journey and back */
  for (let k = 0; k < 20 * 30; k++) { w.step(); c.t += 50; }
  const snap = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot())), o = world(10);
  adventurersSystem(() => o.A).restore({ version: ADVENT.version, data: snap }, 0); const b = named(o.A, 'Aldric');
  assert.equal(b.mode, 'travel'); assert.equal(b.trip!.to, 'mynoc'); assert.equal(b.trip!.wi, a.trip!.wi);
  for (let k = 0; k < 20 * 900 && a.town !== 'mynoc'; k++) { w.step(); c.t += 50; if (a.fr.dead !== null) break; }
  assert.equal(a.town, 'mynoc', 'there'); assert.equal(a.trip, null);
  const hub = FD.adventurers!.find(x => x.town === 'mynoc' && x.home[0] === AT.hubs.mynoc[0] && x.home[1] === AT.hubs.mynoc[1])!;
  assert.deepEqual(a.G.map(g => g.key), hub.grounds.map(g => g.key), 'the hub\'s grounds'); for (const g of a.G) assert.deepEqual(g.path[0], a.home);
  /* out from Mynoc and its shopping at Mynoc's counters */
  ready(w, a); a.dry = 0; a.rec.trips = 1; steps(w, FOLK.thinkTicks + 1); assert.equal(a.mode, 'out'); assert.ok(a.G[a.g]);
  const sp = (w as any).advShops('realm', a); assert.ok(sp.posts.length && sp.posts.every((p: any) => p.town === 'mynoc'));
  /* saved in Mynoc and back */
  const s2 = JSON.parse(JSON.stringify(adventurersSystem(() => A).snapshot())), o2 = world(10);
  adventurersSystem(() => o2.A).restore({ version: ADVENT.version, data: s2 }, 0); const b2 = named(o2.A, 'Aldric');
  assert.equal(b2.town, 'mynoc'); assert.deepEqual(b2.home, a.home); assert.equal(b2.G.length, a.G.length);
  /* a newcomer's home that is not one of the town's is not trusted */
  const bad = JSON.parse(JSON.stringify(s2)); bad.list.find((r: any) => r.id === a.d.id).home = [1, 1]; o2.A.unpack(bad, 0); assert.equal(b2.town, 'vespar');
});

test('adventurer looting skips an item waiting for its save and takes it only once when it fits', () => {
  const { w, A, L } = world(10);
  const a = named(A, 'Brenna');
  const dagger = SF.EQ.make('dagger', { origin: 'loot' });
  const body = (w as any).addRemains('realm', {
    name: 'Test remains', items: [dagger], x: a.f.s.x, y: a.f.s.y, sect: 0, life: 600, owner: 'Wren'
  });
  assert.ok(dagger.sid);
  const kg = SF.itemKg(dagger);
  assert.ok(kg > 0);
  const take = (limit: number) => (w as any).advLoot('realm', a, body.id, () => true, limit);
  const untouched = () => {
    assert.deepEqual(body.cont.items.map((it: any) => it.sid), [dagger.sid]);
    assert.deepEqual(L.takeGround('realm'), []);
  };

  w.settling.set(dagger.sid, { by: 'Wren', at: w.now });
  assert.deepEqual(take(kg), []);
  untouched();

  w.settling.delete(dagger.sid);
  assert.deepEqual(take(0), []);
  untouched();

  const taken = take(kg);
  assert.equal(taken.length, 1);
  assert.equal(taken[0].sid, dagger.sid);
  assert.deepEqual(body.cont.items, []);
  assert.deepEqual(take(kg) ?? [], []);
  const rows = L.takeGround('realm');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].op, 'scavenge');
  assert.deepEqual(rows[0].items?.map(line => line.sid), [dagger.sid]);
});
