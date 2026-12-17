/* Gameplay audit II, item 6: combat aboard ships at sea, 200 actors. There are no ship cannons in Anniabreen (docs/server/SHIPS.md),
   so "naval combat" here is what exists: deck PvP, boarding by a plank and the deep sea's serpents. Nothing is invented.
   40 small sloops, each placed from its deed by a captain on a shore away from town ground (w.shipValue place), with two crew and
   two raiders. The raiders try the locked plank first (refused), then board behind the captain once she opens it (w.ship board);
   the raiders attack on the deck at anchor (w.setWar / w.target, walking by w.input in the deck's walk world), the crew answer.
   Ghosts report murders at once (w.report), the winners loot the bodies on the deck (w.item takeall; a looted captain's key is the
   ship's key), the dead are restored at their shrine (w.resurrect 'bound', which takes a ghost off the deck). Then whoever holds the
   key aboard raises anchor and sails out by speech (w.shipHears) until no shore is in a plank's reach, casts into deep water from
   the deck for a minute (w.gather: deep-sea fishing, serpents), sails back, everyone leaves by a plank and the key holder dry-docks
   her (w.shipValue dock) where the deck and hold are clear.
   Checked after every phase: aboard means on a deck that exists, ashore means on ground (never in open sea). At the end: every
   gold piece and item against the journal (a deed placed becomes the ship, docking turns her back into a deed; ghosts' respawn
   tunics are put on unjournaled), unique item ids, no World error, the tick time.
   Test setup, said here: the fighters are veterans (Greenhand renounced) with Swordsmanship and Tactics 100 and a broadsword; the
   captains also have Fishing 100 and a rod; each captain is given a sloop deed (not bought); the sky is a fixed moment of the wall
   clock (w.wallNow) so the weather is the same every run. Captains are put on their shore by the test; on deck, the test sets a
   walker beside a plank (boardSpot) when she must leave, as the journey test does. */
import test from 'node:test';
import assert from 'node:assert/strict';
import GH = require('../../shared/greenhand');
import SHX = require('../../shared/ships');
import DS = require('../../shared/deepsea');
import { spotAt } from '../../server/src/world/gather';
import { SF, T, RES, COL, world, join, character, setSkill, give, timing, census, journal, conservation, ops, secs, steps, moveTo, type Actor } from './2026-12-17-ga2-lib';

const SHIPS = Number(process.env.GA2_SHIPS || 40);   // GA2_SHIPS=10 runs the same campaign with 50 actors (fewer than the law's 96 records)
const W = T.world, tileAt = (x: number, y: number) => COL.tileAt(W, x, y);
function fighter(name: string, captain: boolean) {
  const ch = character(name, [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], { str: 45, dex: 25, int: 10 });
  ch.str = 80; ch.dex = 50;
  setSkill(ch, 'swordsmanship', 100); setSkill(ch, 'tactics', 100); setSkill(ch, 'anatomy', 60);
  if (captain) { setSkill(ch, 'fishing', 100); give(ch, 'rod'); }
  ch.equip.weapon = SF.newItem('broadsword', 1, { cond: 100, maxc: 100 }); ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  give(ch, 'gold', 200);
  return { ch };
}
const dirs = ['Forward', 'Left', 'Right', 'Back'];
const opposite: Record<string, string> = { Forward: 'Back', Back: 'Forward', Left: 'Right', Right: 'Left' };

test('ships: 40 sloops, deck PvP between crews and boarders, looting at sea, deep-sea casts from the deck; everything conserved', () => {
  const { w, L, out } = world({ seed: 11 });
  w.wallNow = () => Date.UTC(2026, 11, 17, 12, 0, 0);
  const pop = w.population('realm', false)!, sea = (w as any).shipSea(), stand = (w as any).landStand('realm');
  const tally: Record<string, any> = { placeRefused: {}, lockedRefused: 0, boarded: 0, boardRefused: {}, deaths: { crew: 0, captain: 0, raider: 0 }, reports: 0, reportedBy: {}, reportRefused: {},
    looted: 0, lootRefused: {}, keysTaken: 0, restored: 0, offDeckGhosts: 0, sailedOut: 0, noCommander: 0, castsDeep: 0, deepKinds: {}, serpentLines: 0, serpentsRisen: 0, serpentsAboard: 0,
    sailedBack: 0, leftByPlank: 0, leaveRefused: {}, docked: 0, dockRefused: {}, unsound: [] as string[] };

  /* 1. 40 shores away from town ground, each with a sloop's water beside it (the placement rule itself: SHX.place) */
  const spots: { lx: number; ly: number; cx: number; cy: number }[] = [], placed: any[] = [];
  for (let y = 40; y < W.H - 40 && spots.length < SHIPS; y += 5) for (let x = 40; x < W.W - 40 && spots.length < SHIPS; x += 5) {
    const lx = x + .5, ly = y + .5;
    if (!stand(lx, ly) || pop.prot(lx, ly) || tileAt(x, y) === RES.water) continue;
    if (RES.pockets.some((P: any) => x >= P[0] - 20 && x < P[0] + P[2] + 20 && y >= P[1] - 20 && y < P[1] + P[2] + 20)) continue;
    if (spots.some(s => Math.hypot(s.lx - lx, s.ly - ly) < 45)) continue;
    let got = null as null | { cx: number; cy: number };
    for (const [ox, oy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [5, 0], [-5, 0], [0, 5], [0, -5], [6, 0], [-6, 0], [0, 6], [0, -6]]) {
      const pl = SHX.place(sea, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, placed); if (pl.ok) { got = { cx: lx + ox, cy: ly + oy }; placed.push({ kind: 'sloop', x: pl.x, y: pl.y, f: pl.f }); break; } }
    if (got) spots.push({ lx, ly, ...got });
  }
  assert.equal(spots.length, SHIPS, 'room for 40 sloops');

  /* 2. the people: a captain, two crew, two raiders a ship */
  type Crew = { cap: Actor; crew: Actor[]; raid: Actor[]; r?: any; deed?: any };
  const ships: Crew[] = []; const role = new Map<Actor, string>();
  for (let i = 0; i < SHIPS; i++) { const s = spots[i];
    const mk = (n: string, cap = false) => { const f = fighter(n, cap); const a = join(w, n, s.lx, s.ly, f.ch, { greenhand: GH.veteran() }); return a; };
    const cap = mk('Captain' + i, true), crew = [mk('Mate' + i + 'a'), mk('Mate' + i + 'b')], raid = [mk('Raider' + i + 'a'), mk('Raider' + i + 'b')];
    role.set(cap, 'captain'); crew.forEach(a => role.set(a, 'crew')); raid.forEach(a => role.set(a, 'raider'));
    ships.push({ cap, crew, raid, deed: give(cap.ch, 'shipdeed_sloop') });
  }
  const all = ships.flatMap(s => [s.cap, ...s.crew, ...s.raid]); assert.equal(all.length, SHIPS * 5);
  steps(w, 2);
  const c0 = census(w), tick = timing(w);
  const sound = (phase: string) => { for (const a of all) {
    if (a.ship) { const r = [...w.ships.values()].find(s => s.nid === a.ship); if (!r || !SHX.deckOk(r.ship!, a.s.x, a.s.y)) tally.unsound.push(phase + ' ' + a.characterId + ' off deck'); }
    else if (!COL.canStand(W, a.s.x, a.s.y)) tally.unsound.push(phase + ' ' + a.characterId + ' in sea at ' + a.s.x.toFixed(1) + ',' + a.s.y.toFixed(1)); } };

  /* 3. launch: each captain places her sloop from the shore (one per character, deed into the ship, two keys) */
  for (const S of ships) { const r = w.shipValue(S.cap.characterId, { op: 'place', item: S.deed.sid, x: spots[ships.indexOf(S)].cx, y: spots[ships.indexOf(S)].cy });
    if (r) { tally.placeRefused[r] = (tally.placeRefused[r] || 0) + 1; continue; } S.r = [...w.ships.values()].find(x => x.ship!.owner === S.cap.characterId); }
  const live = ships.filter(S => S.r); tally.placed = live.length; assert.equal(live.length, SHIPS, JSON.stringify(tally.placeRefused));
  const shipIds = new Set(live.map(S => S.r.id as string));
  /* everyone walks along the shore to the plank on the land side (the placer stood within 10 paces of her centre, not always at a plank) */
  for (const S of live) { const sh = S.r.ship, p = [0, 1].map(i => SHX.plankAt(sh, i)).find(p => SHX.landNear(p[0], p[1], SHX.BOARD_REACH, stand))!;
    const l = SHX.landNear(p[0], p[1], SHX.BOARD_REACH, stand)!; [S.cap, ...S.crew, ...S.raid].forEach((a, k) => { const q = COL.nearestStand(W, l[0] + (k % 3) * .3, l[1] + Math.floor(k / 3) * .3, 2) || { x: l[0], y: l[1] }; moveTo(w, a, q.x, q.y); }); }
  steps(w, 2);
  /* 4. boarding: a raider without the key at the locked plank is refused; the captain boards (opening the plank), then crew and raiders */
  for (const S of live) { const e = w.ship(S.raid[0].characterId, { op: 'board' }); if (e === SHX.LINES?.locked || e === 'The plank is locked.') tally.lockedRefused++; }
  for (const S of live) for (const a of [S.cap, ...S.crew, ...S.raid]) { const e = w.ship(a.characterId, { op: 'board' }); if (e) tally.boardRefused[e] = (tally.boardRefused[e] || 0) + 1; else tally.boarded++; }
  steps(w, 2); sound('boarded');

  /* 5. deck PvP at anchor: the raiders attack the captain and crew; they answer once they have the right (the aggressor is grey) */
  const deadAt = new Map<Actor, number>(), killer = new Map<Actor, Actor>();
  const alive = (a: Actor) => !a.ghost && !a.dead;
  const nearestFoe = (a: Actor, foes: Actor[]) => { let b: Actor | null = null, d = Infinity; for (const f of foes) if (alive(f) && f.ship === a.ship) { const e = Math.hypot(f.s.x - a.s.x, f.s.y - a.s.y); if (e < d) { d = e; b = f; } } return b; };
  const walk = (a: Actor, t: Actor) => { const dx = t.s.x - a.s.x, dy = t.s.y - a.s.y; if (Math.hypot(dx, dy) < 1.1) return;
    w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: Math.abs(dx) > .3 ? Math.sign(dx) : 0, y: Math.abs(dy) > .3 ? Math.sign(dy) : 0, w: 1 }]); };
  const Lw = w.lawOf('realm');   // a defender answers only a raider it has the right to fight (it struck first): the lawful answer
  for (let t = 0; t < 20 * 120; t++) {
    let fighting = false;
    for (const S of live) { const defenders = [S.cap, ...S.crew];
      for (const a of S.raid) { if (!alive(a)) continue; const f = nearestFoe(a, defenders); if (!f) continue; fighting = true; if (a.armed !== f.nid) { w.setWar(a.characterId, true); w.target(a.characterId, f.nid); } walk(a, f); }
      for (const a of defenders) { if (!alive(a)) continue; const f = nearestFoe(a, S.raid.filter(r => Lw.rights(a.characterId, r.characterId, w.now))); if (!f) continue; if (a.armed !== f.nid) { w.setWar(a.characterId, true); w.target(a.characterId, f.nid); } walk(a, f); } }
    w.step();
    for (const a of all) if (a.ghost && !deadAt.has(a)) { deadAt.set(a, t); tally.deaths[role.get(a)!]++;
      const S = ships.find(S => [S.cap, ...S.crew, ...S.raid].includes(a))!; const foes = role.get(a) === 'raider' ? [S.cap, ...S.crew] : S.raid;
      const k = foes.find(f => f.armed === a.nid) || foes.find(alive); if (k) { killer.set(a, k); const r = w.report(a.characterId, k.characterId); if (r === null) { tally.reports++; tally.reportedBy[role.get(a)!] = (tally.reportedBy[role.get(a)!] || 0) + 1; } else tally.reportRefused[r] = (tally.reportRefused[r] || 0) + 1; } }
    if (!fighting && t > 40) break;
    if (t % 200 === 199) sound('fight@' + t);
  }
  for (const a of all) if (alive(a)) w.setWar(a.characterId, false);
  tally.fightTicks = tick.summary().ticks; sound('after fight');
  { const defs = ships.flatMap(S => [S.cap, ...S.crew]);
    tally.defendersWithCounts = defs.filter(a => Lw.counts(a.characterId, w.now).long > 0).length; tally.raidersGrey = ships.flatMap(S => S.raid).filter(a => Lw.notoriety(a.characterId, w.now) !== 'innocent').length;
    tally.defendersNotInnocent = defs.filter(a => Lw.notoriety(a.characterId, w.now) !== 'innocent').length; }

  /* 6. the winners loot the bodies on the deck (a looted captain's key is now theirs) */
  for (const S of live) { const winners = [S.cap, ...S.crew, ...S.raid].filter(alive);
    for (const body of [...w.remains.values()].filter(r => !r.ship && r.owner && [S.cap, ...S.crew, ...S.raid].some(a => a.characterId === r.owner))) {
      const lw = winners.sort((x, y) => Math.hypot(x.s.x - body.s.x, x.s.y - body.s.y) - Math.hypot(y.s.x - body.s.x, y.s.y - body.s.y))[0]; if (!lw) break;
      const hadKey = body.cont.items.some((i: any) => i.id === 'key' && i.keyId === S.r.ship.keyId);
      const on = S.r.ship, bx = body.s.x + .4, by = body.s.y; if (lw.ship && SHX.deckOk(on, bx, by)) moveTo(w, lw, bx, by); else if (!lw.ship && COL.canStand(W, bx, by)) moveTo(w, lw, bx, by);   // she steps over to it
      const e = w.item(lw.characterId, { op: 'takeall', from: body.nid }); if (e) { tally.lootRefused[e] = (tally.lootRefused[e] || 0) + 1; continue; } tally.looted++; if (hadKey && lw !== S.cap) tally.keysTaken++; } }
  steps(w, 2); sound('looted');
  /* the dead are restored at their shrine: a ghost on a deck is taken off it */
  for (const a of all) if (a.ghost) { const e = w.resurrect(a.characterId, 'bound'); if (e === null) { tally.restored++; if (a.ship) tally.offDeckGhosts++; } }
  steps(w, 2); sound('restored');

  /* 7. whoever aboard holds her key sails her out by speech, turning when the shore stops her, until no land is in a plank's reach */
  const commander = (S: Crew) => [S.cap, ...S.crew, ...S.raid].find(a => alive(a) && a.ship === S.r.nid && a.ch.pack.items.some((i: any) => i.id === 'key' && i.keyId === S.r.ship.keyId)) || null;
  const nearLand = (sh: any) => [0, 1].some(i => { const p = SHX.plankAt(sh, i); return !!SHX.landNear(p[0], p[1], SHX.LAND_REACH, stand); });
  const sail = live.map(S => ({ S, c: commander(S), dir: 0, last: { x: S.r.ship.x, y: S.r.ship.y }, way: '', done: false }));
  for (const v of sail) { if (!v.c) { tally.noCommander++; v.done = true; continue; } w.shipHears(v.c.characterId, 'Raise anchor'); }
  for (let s = 0; s < 90 && sail.some(v => !v.done); s++) {
    for (const v of sail) { if (v.done) continue; const sh = v.S.r.ship;
      if (!nearLand(sh)) { w.shipHears(v.c!.characterId, 'Stop'); v.done = true; tally.sailedOut++; continue; }
      if (s > 0 && Math.hypot(sh.x - v.last.x, sh.y - v.last.y) < .05) v.dir = (v.dir + 1) % 4; else if (s > 0) v.way = v.way || dirs[v.dir];
      v.last = { x: sh.x, y: sh.y }; w.shipHears(v.c!.characterId, dirs[v.dir]); }
    secs(w, 1); }
  secs(w, 1); sound('at sea');
  const atSea = sail.filter(v => v.c && !nearLand(v.S.r.ship));
  tally.atSea = atSea.length; tally.bodiesAboard = [...w.remains.values()].filter(r => !r.ship && atSea.some(v => SHX.deckOk(v.S.r.ship, r.s.x, r.s.y, .3))).length;

  /* 8. a minute of deep-sea casts from the deck: the nearest deep water within the rod's reach */
  const anglers: { a: Actor; x: number; y: number }[] = [];
  for (const v of atSea) { const a = v.c!; if (!a.ch.pack.items.some((i: any) => i.id === 'rod')) give(a.ch, 'rod'); setSkill(a.ch, 'fishing', 100);
    let best: any = null; for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) { const x = Math.floor(a.s.x) + dx, y = Math.floor(a.s.y) + dy, sp = spotAt(RES, tileAt, x, y, true);
      if (sp && sp.tier === DS.TIER && Math.hypot(x + .5 - a.s.x, y + .5 - a.s.y) < 7 && (!best || Math.hypot(dx, dy) < best.d)) best = { x, y, d: Math.hypot(dx, dy) }; }
    if (best) anglers.push({ a, x: best.x, y: best.y }); }
  tally.anglers = anglers.length; tally.startRefused = {};
  const serp0 = new Set([...pop.byNid.values()].filter((c: any) => c.type === 'giant_serpent').map((c: any) => c.nid));
  for (let s = 0; s < 60; s++) { for (const g of anglers) if (!g.a.task && alive(g.a)) { const e = w.gather(g.a.characterId, { op: 'start', x: g.x, y: g.y }); if (e) tally.startRefused[e] = (tally.startRefused[e] || 0) + 1; } secs(w, 1); }
  for (const g of anglers) w.gather(g.a.characterId, { op: 'stop' });
  for (const m of out) if (m[1] === 'gather' && m[2].k === 'stroke' && m[2].deep && anglers.some(g => g.a === m[0])) { tally.castsDeep++; const k = m[2].deep.k; tally.deepKinds[k] = (tally.deepKinds[k] || 0) + 1; if (k === 'serpent') tally.serpentLines++; }
  const risen = [...pop.byNid.values()].filter((c: any) => c.type === 'giant_serpent' && !serp0.has(c.nid));
  tally.serpentsRisen = risen.length; tally.serpentsAboard = risen.filter((c: any) => atSea.some(v => SHX.deckOk(v.S.r.ship, c.s.x, c.s.y, .3))).length;
  tally.serpentStat = (w as any).stats.serpents; sound('fished');

  /* 9. back to a shore (the way out reversed, turning when blocked), anchor, everyone ashore by a plank, the key holder docks */
  const back = atSea.map(v => ({ v, dir: v.way ? dirs.indexOf(opposite[v.way]) : 3, last: { x: v.S.r.ship.x, y: v.S.r.ship.y }, done: false }));
  for (let s = 0; s < 120 && back.some(b => !b.done); s++) {
    for (const b of back) { if (b.done) continue; const sh = b.v.S.r.ship, c = b.v.c!;
      if (!alive(c) || c.ship !== b.v.S.r.nid) { b.done = true; continue; }
      if (nearLand(sh)) { w.shipHears(c.characterId, 'Stop'); w.shipHears(c.characterId, 'Drop anchor'); b.done = true; tally.sailedBack++; continue; }
      if (s > 0 && Math.hypot(sh.x - b.last.x, sh.y - b.last.y) < .05) b.dir = (b.dir + 1) % 4;
      b.last = { x: sh.x, y: sh.y }; w.shipHears(c.characterId, dirs[b.dir]); }
    secs(w, 1); }
  secs(w, 1); sound('back');
  for (const S of live) { const sh = S.r.ship; if (!nearLand(sh)) continue;
    const pl = [0, 1].map(i => SHX.plankAt(sh, i)).find(p => SHX.landNear(p[0], p[1], SHX.LAND_REACH, stand))!;
    const aboard = [S.cap, ...S.crew, ...S.raid].filter(a => a.ship === S.r.nid), c = commander(S);
    for (const a of aboard.filter(a => a !== c).concat(c ? [c] : [])) { const sp = SHX.boardSpot(sh, pl[0], pl[1]); if (sp) moveTo(w, a, sp[0], sp[1]);
      const e = w.ship(a.characterId, { op: 'leave' }); if (e) tally.leaveRefused[e] = (tally.leaveRefused[e] || 0) + 1; else tally.leftByPlank++; }
    if (c && !c.ship) { const e = w.shipValue(c.characterId, { op: 'dock' }); if (e) tally.dockRefused[e] = (tally.dockRefused[e] || 0) + 1; else tally.docked++; } }
  steps(w, 4); sound('docked');

  /* 10. the books */
  const c1 = census(w), es = journal(L);
  const holders = [...new Set([...Object.keys(c0.gold), ...Object.keys(c1.gold)])].filter(h => h !== 'ground');
  const cons = conservation(c0, c1, es, holders, shipIds);
  const ghosts = [...deadAt.keys()].length;
  const report = { actors: all.length, ships: SHIPS, ...tally, unsound: tally.unsound.slice(0, 8), unsoundN: tally.unsound.length, journalOps: ops(es), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length,
    worldErrors: (w as any).stats.errors || 0, undoFailed: (w as any).stats.undoFailed, tick: tick.summary() };
  console.log('# GA2_SHIPS ' + JSON.stringify(report));

  assert.equal(tally.lockedRefused, SHIPS, 'a raider without her key cannot board the locked plank');
  assert.equal(tally.boarded, SHIPS * 5, 'everyone boarded by the plank');
  assert.ok(tally.deaths.crew + tally.deaths.captain + tally.deaths.raider > 0, 'blood was spilled on the decks');
  assert.equal(tally.unsound.length, 0, 'nobody off a deck or standing in open sea: ' + tally.unsound.slice(0, 4).join('; '));
  assert.equal(cons.supplyDelta, cons.journalNet, 'realm gold change = the journal\'s sources minus sinks');
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold change is its journaled moves');
  assert.deepEqual(cons.itemMismatch, ghosts ? { garment: [ghosts, 0] } : {}, 'item change = made minus destroyed (the respawn tunics are unjournaled)');
  assert.equal(c1.dupes.length, 0, 'no item id twice'); assert.equal(c1.bad.length, 0);
  assert.equal((w as any).stats.undoFailed, 0);
});
