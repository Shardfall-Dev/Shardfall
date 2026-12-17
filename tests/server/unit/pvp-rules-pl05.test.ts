/* PvP rules before launch (owner, 2026-12-17; PL-05 audit O-01, O-02, O-03; docs/STANDING_DECISIONS.md "PvP rules before launch"):
   · O-03: a Greenhand may not help a criminal or a murderer: no heal, cure, boon or bandage on a grey or red, no trade and no party
     with one, either way; the refusal is the prompt to revoke the status ("I WANT TO REVOKE MY GREENHAND STATUS" twice).
   · O-02: the public moongates stay open in a fight (tests/server/unit/voyages.test.ts "no fight check at a moongate").
   · O-01: the server's line of sight stops at the town kit's walls and at shut doors, as the game's los does (shared/collision.js
     sightCut, one function for both). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import GH = require('../../../shared/greenhand');
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function healer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['magery', 50], ['healing', 30], ['anatomy', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
function openPatch() {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    let ok = true; for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 4 && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, greenhand: unknown) {
  const ch = healer(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', greenhand, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0; };
/* the law says who is grey or red; here it is set by hand (as contracts.test.ts does) */
const lawless = (w: World, grey: Actor[], red: Actor[]) => { (w as any).notoOf = (x: Actor) => red.includes(x) ? 'murderer' : grey.includes(x) ? 'criminal' : 'innocent'; };

test('O-03: a Greenhand cannot heal, bless or bandage a grey or red, and is told how to revoke the status', () => {
  const { w } = world(); const p = openPatch();
  const gh = join(w, 'Fern', p.x, p.y, GH.fresh()), red = join(w, 'Vesk', p.x + 2, p.y, GH.veteran()), blue = join(w, 'Bo', p.x, p.y + 2, GH.veteran()), grey = join(w, 'Mott', p.x + 2, p.y + 2, GH.veteran());
  w.step(); lawless(w, [grey], [red]);
  red.hp = blue.hp = grey.hp = 10;
  for (const t of [red, grey]) {
    hold(w, gh, 'magery.04'); const why = w.cast(gh.characterId, { op: 'release', nid: t.nid });
    assert.ok(why && why.includes(GH.RENOUNCE_LINE) && /twice/.test(why), 'the refusal is the prompt: ' + why);
    assert.ok(gh.mg.held, 'the spell is still held'); assert.equal(t.hp, 10, 'no heal');
    hold(w, gh, 'magery.17'); assert.ok(String(w.cast(gh.characterId, { op: 'release', nid: t.nid })).includes(GH.RENOUNCE_LINE), 'no boon either');
  }
  hold(w, gh, 'magery.04'); assert.equal(w.cast(gh.characterId, { op: 'release', nid: blue.nid }), null, 'an innocent may be healed'); assert.ok(blue.hp > 10);
  /* a bandage on a red: refused before it is spent */
  const band = gh.ch.pack.items.find((i: any) => i && i.id === 'bandage');
  if (band) { const n0 = SF.count(gh.ch.pack, 'bandage'); assert.equal(w.item(gh.characterId, { op: 'use', item: band.sid, on: red.nid }), GH.LINES.aid); assert.equal(SF.count(gh.ch.pack, 'bandage'), n0, 'the bandage is kept'); }
  /* a veteran may help anyone (the law's own rules apply) */
  hold(w, blue, 'magery.04'); blue.mg.readyAt = 0; assert.equal(w.cast(blue.characterId, { op: 'release', nid: red.nid }), null);
  /* revoked: the standing is gone and help is no longer refused */
  w.renounceGreenhand(gh.characterId); w.step(); assert.equal(w.renounceGreenhand(gh.characterId), GH.LINES.renounced); assert.equal(GH.active(gh.gh), false);
  hold(w, gh, 'magery.04'); assert.equal(w.cast(gh.characterId, { op: 'release', nid: red.nid }), null, 'after revoking, a red may be healed');
});

test('O-03: no trade window and no party between a Greenhand and a grey or red, whoever asks', () => {
  const { w } = world(); const p = openPatch();
  const gh = join(w, 'Fern', p.x, p.y, GH.fresh()), red = join(w, 'Vesk', p.x + 1, p.y, GH.veteran()), blue = join(w, 'Bo', p.x, p.y + 1, GH.veteran());
  for (let i = 0; i < 5; i++) w.step(); lawless(w, [], [red]);
  assert.equal(w.trade(gh.characterId, { op: 'open', nid: red.nid }), GH.LINES.aid, 'the Greenhand is told to revoke first');
  assert.equal(w.trade(red.characterId, { op: 'open', nid: gh.nid }), GH.LINES.aidThem, 'the red is told the other is a Greenhand');
  assert.equal(w.party(gh.characterId, { op: 'invite', nid: red.nid }), GH.LINES.aid);
  assert.equal(w.party(red.characterId, { op: 'invite', nid: gh.nid }), GH.LINES.aidThem);
  assert.equal(w.trade(gh.characterId, { op: 'open', nid: blue.nid }), null, 'an innocent trades with a Greenhand as before');
});

test('O-01: town walls and shut doors stop the server\'s sight, as the game\'s', () => {
  const { w } = world(); const pop = w.populations.get('realm')!; const rw = w.worldOf('realm');
  assert.ok(T.world.sight && T.world.sight.length > 1000, 'the exported world marks the town kit\'s walls');
  /* a long wall piece of the X axis with open ground a tile either side */
  let wall: number[] | null = null;
  for (const i of T.world.sight!) { const r = T.world.rects[i]; if (r[2] - r[0] < .9 || r[3] - r[1] > .3) continue; const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2; if (stand(cx, cy - 1) && stand(cx, cy + 1)) { wall = r; break; } }
  assert.ok(wall, 'a wall with ground both sides');
  const cx = (wall![0] + wall![2]) / 2, cy = (wall![1] + wall![3]) / 2;
  assert.equal(COL.sightWall(rw, cx, cy - 1, cx, cy + 1), true, 'the wall is met');
  assert.equal(pop.los(cx, cy - 1, cx, cy + 1), false, 'no sight through a building wall');
  /* a door: open, sight passes through the doorway; shut, it does not */
  let di = -1;
  for (let i = 0; i < T.world.doors.length; i++) { const d = T.world.doors[i]; const [mx, my] = COL.doorMid(d); const a = d[2] ? [mx - 1, my] : [mx, my - 1], b = d[2] ? [mx + 1, my] : [mx, my + 1]; if (stand(a[0], a[1]) && stand(b[0], b[1]) && pop.los(a[0], a[1], b[0], b[1])) { di = i; break; } }
  assert.ok(di >= 0, 'a door with clear sight through its doorway');
  const d = T.world.doors[di]; const [mx, my] = COL.doorMid(d); const a = d[2] ? [mx - 1, my] : [mx, my - 1], b = d[2] ? [mx + 1, my] : [mx, my + 1];
  COL.setDoor(rw, di, false); assert.equal(pop.los(a[0], a[1], b[0], b[1]), false, 'a shut door stops sight');
  COL.setDoor(rw, di, true); assert.equal(pop.los(a[0], a[1], b[0], b[1]), true, 'open again, it does not'); assert.equal(rw.nShut, 0);
  /* a spell at someone across the wall is refused */
  const p1 = join(w, 'Ann', cx, cy - 1, GH.veteran()), p2 = join(w, 'Bo', cx, cy + 1, GH.veteran()); w.step(); p1.s.x = cx; p1.s.y = cy - 1; p2.s.x = cx; p2.s.y = cy + 1;
  hold(w, p1, 'magery.05'); assert.match(String(w.cast(p1.characterId, { op: 'release', nid: p2.nid })), /line of sight/i);
});

/* owner 2026-12-17 (gameplay audit III, item 6): the same for a grey or red's pet. A Greenhand's friendly spell at it is refused and
   stays held; Circle of Protection / Circle of Cure pass over it. An innocent's pet is helped as before, and a veteran helps any. */
test('O-03 (audit III): a Greenhand cannot heal, bless or ward a grey or red\'s pet; an innocent\'s pet is helped', () => {
  const { w, out } = world(); const p = openPatch(); const pop = w.populations.get('realm')!; pop.clear();
  const gh = join(w, 'Fern', p.x, p.y, GH.fresh()), red = join(w, 'Vesk', p.x + 3, p.y, GH.veteran()), grey = join(w, 'Mott', p.x + 3, p.y + 2, GH.veteran()), blue = join(w, 'Bo', p.x, p.y + 2, GH.veteran());
  w.step(); lawless(w, [grey], [red]);
  const key = DATA.spawners.find(s => s.type === 'hound' && !/^(sm|fx|mimic|pet|tm):/.test(s.key))!.key;
  const petOf = (o: Actor, dx: number, dy: number) => { const c = pop.spawnAt(key, p.x + dx, p.y + dy)!; assert.ok(c); c.pet = { owner: o.characterId, ownerName: o.info.name, row: '', order: 'stay', tgt: 0, ready: 0, loyal: SF.SK.LOYALTY.max } as any; c.hp = 5; return c; };
  const redPet = petOf(red, 1, 0), greyPet = petOf(grey, 1, 1), bluePet = petOf(blue, 0, 1);
  for (const c of [redPet, greyPet]) {
    hold(w, gh, 'magery.04'); const why = w.cast(gh.characterId, { op: 'release', nid: c.nid });
    assert.ok(why && why.includes(GH.RENOUNCE_LINE) && /still held/.test(why), 'refused with the prompt: ' + why);
    assert.ok(gh.mg.held, 'still held'); assert.equal(gh.mg.readyAt, 0, 'no recovery'); assert.equal(c.hp, 5, 'no heal');
    hold(w, gh, 'magery.15'); assert.ok(String(w.cast(gh.characterId, { op: 'release', nid: c.nid })).includes(GH.RENOUNCE_LINE), 'no ward either');
  }
  hold(w, gh, 'magery.04'); assert.equal(w.cast(gh.characterId, { op: 'release', nid: bluePet.nid }), null, 'an innocent\'s pet may be healed'); assert.ok(bluePet.hp > 5);
  /* Circle of Protection on the Greenhand: the innocent's pet is warded, the grey and red pets are passed over */
  out.length = 0; hold(w, gh, 'magery.26'); assert.equal(w.cast(gh.characterId, { op: 'release', nid: gh.nid }), null);
  const ev = out.map(m => m[2]).find(e => e.k === 'spell' && e.id === 'magery.26' && e.warded)!; assert.ok(ev, 'the ring went out');
  assert.ok(ev.warded.includes(bluePet.nid)); assert.ok(!ev.warded.includes(redPet.nid) && !ev.warded.includes(greyPet.nid), JSON.stringify(ev.warded));
  /* Circle of Cure the same: a poisoned red's pet is not cured by a Greenhand */
  redPet.poison = { tier: 1, ticks: 4, next: w.now + 5, src: 0 } as any; out.length = 0; hold(w, gh, 'magery.25'); assert.equal(w.cast(gh.characterId, { op: 'release', nid: gh.nid }), null);
  const cev = out.map(m => m[2]).find(e => e.k === 'spell' && e.id === 'magery.25' && e.cured)!; assert.ok(!cev.cured.includes(redPet.nid) && !cev.failed.includes(redPet.nid), JSON.stringify(cev));
  out.length = 0; hold(w, blue, 'magery.25'); assert.equal(w.cast(blue.characterId, { op: 'release', nid: redPet.nid }), null);
  const vev = out.map(m => m[2]).find(e => e.k === 'spell' && e.id === 'magery.25' && e.cured)!; assert.ok(vev.cured.includes(redPet.nid) || vev.failed.includes(redPet.nid), 'a veteran\'s ring does reach it: ' + JSON.stringify(vev));
  /* a veteran helps any pet (the law's own rules apply) */
  hold(w, blue, 'magery.04'); assert.equal(w.cast(blue.characterId, { op: 'release', nid: redPet.nid }), null); assert.ok(redPet.hp > 5);
  /* revoked: no longer refused */
  w.renounceGreenhand(gh.characterId); w.step(); w.renounceGreenhand(gh.characterId); assert.equal(GH.active(gh.gh), false);
  hold(w, gh, 'magery.04'); greyPet.hp = 5; assert.equal(w.cast(gh.characterId, { op: 'release', nid: greyPet.nid }), null); assert.ok(greyPet.hp > 5);
});
