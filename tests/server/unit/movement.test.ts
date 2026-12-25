/* Movement: shared/movement.js + shared/collision.js on the exported game world, and the world loop's rules (credit, interest). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, ENTER_PER_TICK, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const W = T.world;
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
/* a straight east-west strip of open ground (found by search, so the test follows the map) */
function openStrip(len: number) { for (let y = 300; y < 1400; y += 3) for (let x = 700; x < 2500; x += 5) { let ok = true; for (let k = 0; k <= len * 4 && ok; k++) ok = COL.canStand(W, x + k / 4, y + .5) && COL.tileAt(W, Math.floor(x + k / 4), Math.floor(y + .5)) !== MV.SHALLOWS; if (ok) return { x, y: y + .5 }; } throw new Error('no open strip'); }

test('the exported world loads, matches its manifest, and every town spawn is standable', () => {
  assert.equal(W.W, 2620); assert.equal(W.H, 1520); assert.match(T.hash, /^[0-9a-f]{8}$/);
  for (const [town, s] of Object.entries(T.spawns)) assert.ok(COL.canStand(W, s.x, s.y), town);
  assert.equal(COL.canStand(W, -5, -5), false, 'outside the map is water');
  assert.equal(COL.hash(COL.decode(COL.encode(W))), T.hash, 'encode/decode round trip');
});

test('the world speed constant is one number: shared/movement.js MOVE_SCALE equals SF.MOVE_SCALE (src/rules.js)', () => {
  assert.equal(MV.MOVE_SCALE, SF.MOVE_SCALE);
});

test('walk and sprint speeds are the game’s: 4.1 and 5.3 m/s × MOVE_SCALE tiles per metre', () => {
  const p = openStrip(9); const s = { x: p.x, y: p.y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 };
  for (let i = 0; i < 20; i++) MV.step(W, s, { x: 1, y: 0, want: 1 }, ctx, COL);
  assert.ok(near(s.x - p.x, 4.1 * MV.MOVE_SCALE * (1 - ctx.armourSpd) * ctx.enc.speed, 1e-9), 'walked ' + (s.x - p.x));
  const q = { x: p.x, y: p.y, stam: ctx.stamMax, sect: 0, t: 0, lastDrain: -99 };
  for (let i = 0; i < 20; i++) MV.step(W, q, { x: 1, y: 0, want: 1, sprint: true }, ctx, COL);
  assert.ok(near(q.x - p.x, 5.3 * MV.MOVE_SCALE * (1 - ctx.armourSpd) * ctx.enc.speed, 1e-9), 'sprinted ' + (q.x - p.x));
  assert.ok(near(q.stam, ctx.stamMax - SF.SPRINT_DRAIN * ctx.enc.stam * 1, 1e-9), 'one second of sprint drains SPRINT_DRAIN');
  const g = { x: p.x, y: p.y, stam: ctx.stamMax, sect: 0, t: 0 }; for (let i = 0; i < 20; i++) MV.step(W, g, { x: 1, y: 0, want: .2 }, ctx, COL);
  assert.ok(near(g.x - p.x, 4.1 * MV.MOVE_SCALE * .6 * (1 - ctx.armourSpd) * ctx.enc.speed, 1e-9), 'a light push walks at 60 %');
});

test('no stamina, no sprint; stamina comes back after the delay', () => {
  const p = openStrip(9); const s = { x: p.x, y: p.y, stam: 0, sect: 0, t: 0, lastDrain: 0 };
  for (let i = 0; i < 10; i++) MV.step(W, s, { x: 1, y: 0, want: 1, sprint: true }, ctx, COL);
  assert.ok(near(s.x - p.x, 4.1 * MV.MOVE_SCALE * .5 * (1 - ctx.armourSpd) * ctx.enc.speed, 1e-9), 'walks, does not sprint');
  assert.equal(s.stam, 0, 'no regeneration within the delay');
  for (let i = 0; i < 20; i++) MV.step(W, s, { x: 0, y: 0, want: 0 }, ctx, COL);
  assert.ok(s.stam > 0, 'regenerating after the delay');
});

test('walls, water and trees cannot be crossed: every step ends where a body can stand', () => {
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const town of Object.keys(T.spawns)) {
    const sp = T.spawns[town]; const s = { x: sp.x, y: sp.y, stam: ctx.stamMax, sect: 0, t: 0 };
    for (let i = 0; i < 4000; i++) { const a = Math.floor(i / 40) * 2.4 + rnd(); MV.step(W, s, { x: Math.cos(a), y: Math.sin(a), want: 1, sprint: rnd() < .5 }, ctx, COL); assert.ok(COL.canStand(W, s.x, s.y), town + ' step ' + i); }
  }
});

test('doorways let a body in: a slide does not catch on the jamb, and a push beside the gap steps into it', () => {
  // the Great Hall's south door in Abeerdoom: wall y = 964, the gap in tile x = 313 (314.28 is where a player stuck on 2026-12-23)
  const I = W.doors.findIndex(d => d[0] === 313 && d[1] === 964), wasOpen = !W.shut[I]; assert.ok(I >= 0); COL.setDoor(W, I, true);
  const go = (x: number, y: number, dx: number, dy: number, n = 40) => { const s = { x, y, stam: ctx.stamMax, sect: 0, t: 0 }; for (let i = 0; i < n; i++) { MV.step(W, s, { x: dx, y: dy, want: 1 }, ctx, COL); assert.ok(COL.canStand(W, s.x, s.y)); } return s; };
  try {
    for (const x of [313.2, 313.35, 313.5, 313.65, 313.8]) assert.ok(go(x, 965.4, 0, -1).y < 962, 'straight at the door from x ' + x);
    assert.ok(go(314.28, 964.351, -.206, -.979).y < 962, 'leaning on the wall beside it');
    assert.ok(go(316, 965.4, -1, -1).y < 962, 'sliding along the wall into it');
    assert.ok(go(315.5, 964.345, -1, 0).x < 310, 'walking past along the wall is not stopped by the frame');
    const w = go(318.5, 965.4, 0, -1); assert.ok(w.y > 964 && Math.abs(w.x - 318.5) < .1, 'a bare wall is still a wall');
    COL.setDoor(W, I, false); assert.ok(go(313.5, 965.4, 0, -1).y > 964, 'a shut door is still shut');
  } finally { COL.setDoor(W, I, wasOpen); }
});

/* issue #732 (QAF-068): a walk at a doorway a little askew met the far jamb and slid off along the wall. Every door of the world, from both
   sides, walking and running, up to 35° off straight, wherever the line of the walk crosses the opening. Nothing here is drawn by chance. */
test('every doorway lets in whoever walks at it a little askew, and none of them while it is shut', () => {
  const w = COL.view(W); w.stairK = new Map(); let n = 0, doors = 0; const caught: string[] = [], through: string[] = [], inWall: string[] = [];
  w.doors.forEach((d, i) => {
    const m = COL.doorMid(d), at = (side: number, fore: number) => d[2] ? { x: m[0] + fore, y: m[1] + side } : { x: m[0] + side, y: m[1] + fore };
    for (let f = -1.6; f <= 1.2; f += .1) { const p = at(0, f); if (!COL.canStand(w, p.x, p.y)) return; }   // something stands before it
    doors++;
    for (const dir of [1, -1]) for (const sprint of [false, true]) for (const deg of [-35, -25, -15, -5, 0, 5, 15, 25, 35]) for (const hit of [-.48, -.25, 0, .25, .48]) for (const open of [true, false]) {
      const a = deg * Math.PI / 180, p = at(hit - Math.tan(a) * 1.2, -dir * 1.2), v = at(Math.sin(a), dir * Math.cos(a)); if (!COL.canStand(w, p.x, p.y)) continue;
      COL.setDoor(w, i, open); const s = { ...p, stam: 1e9, sect: 0, t: 0 }, name = `door ${i} ${deg}° at ${hit}${sprint ? ' running' : ''}`; let past = false, by = 0;   // by: how far to the side it crossed (a few walls end, or open again, right beside the door)
      const steps = Math.ceil(1.7 / Math.cos(a) / (sprint ? 5.3 : 4.1) / MV.STEP) + 12;
      for (let k = 0; k < steps && !past; k++) { MV.step(w, s, { x: v.x - m[0], y: v.y - m[1], want: 1, sprint }, ctx, COL); if (!COL.canStand(w, s.x, s.y)) inWall.push(name); const f = (d[2] ? s.x - m[0] : s.y - m[1]) * dir; if (f < 0) by = Math.abs(d[2] ? s.y - m[1] : s.x - m[0]); past = f > .5; }
      n++; if (open && !past) caught.push(name); if (!open && past && by < .5) through.push(name);
    }
    COL.setDoor(w, i, true);
  });
  assert.ok(doors > 120 && n > 25000, `${doors} doors, ${n} walks`);
  assert.deepEqual(inWall.slice(0, 5), []); assert.deepEqual(through.slice(0, 5), [], 'nobody gets through a shut door');
  assert.deepEqual(caught.slice(0, 5), [], `${caught.length} of ${n / 2} walks caught on a jamb`);
});

test('only a doorway draws you back: at the open end of a wall, or a gap too narrow, you slide the way you lean', () => {
  const run = (boxes: number[][], x: number, dx: number, dy: number) => { const can = (px: number, py: number) => !boxes.some(b => px > b[0] && px < b[2] && py > b[1] && py < b[3]);
    const q = { x, y: .5 }; for (let i = 0; i < 40; i++) MV.walk(can, q, dx * .205, dy * .205); return q; };
  const a = 15 * Math.PI / 180, sx = Math.sin(a), fy = -Math.cos(a);
  const end = run([[0, -.35, 9, .35]], .2, sx, fy); assert.ok(end.x > .2 && end.y > .35, 'the end of a wall at x 0 is no doorway');
  const slit = run([[-9, -.35, .001, .35], [0, -.35, 9, .35]], .2, sx, fy); assert.ok(slit.y > .35, 'no way through a wall');
  const door = run([[-9, -.35, -.24, .35], [0, -.35, 9, .35]], .2, sx, fy); assert.ok(door.y < -.35, 'the same place with a post on the other side is a doorway');
});

test('intents are only intents: bad numbers stop, long vectors are cut to unit length', () => {
  assert.deepEqual(MV.cleanInput({ x: NaN, y: 1, want: 1 }), { x: 0, y: 0, want: 0, sprint: false });
  assert.deepEqual(MV.cleanInput({ x: 1000, y: 0, want: 50 }), { x: 1, y: 0, want: 1, sprint: false });
  assert.deepEqual(MV.cleanInput(null), { x: 0, y: 0, want: 0, sprint: false });
});

test('too heavy to move: no movement at all', () => {
  const c = ch(); c.pack.items.push({ id: 'ore', qty: 100000 }); const heavy = MV.ctxFor(SF, c);
  assert.equal(heavy.enc.speed, 0); const p = openStrip(3); const s = { x: p.x, y: p.y, stam: 10, sect: 0, t: 0 };
  MV.step(W, s, { x: 1, y: 0, want: 1 }, heavy, COL); assert.equal(s.x, p.x);
});

test('facing follows the game: 8 sectors, kept within 27.5°', () => {
  assert.equal(MV.facing(undefined, 1, 1), 0); assert.equal(MV.facing(0, .1, .1), 0, 'too slow to turn');
  assert.equal(MV.facing(0, 1, .7), 0, 'within the hysteresis');
  assert.equal(MV.facing(0, -1, -1), 4);
});

function world(radius = 40) { const w = new World(T, { viewRadius: radius }); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out }; }
const info = (n: string) => ({ characterId: n, name: n, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
const add = (w: World, id: string, x: number, y: number) => w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info: info(id), position: { x, y }, stam: 50, ctx }).actor;

test('a crowd’s first view is paced (SF-QA-021): 600 bodies in view arrive nearest first, ENTER_PER_TICK a tick, none twice', () => {
  const { w, out } = world(); const p = openStrip(12);
  const v = add(w, 'viewer', p.x, p.y); const N = 600;
  for (let i = 0; i < N; i++) { const a = (i * 2.399963) % (2 * Math.PI), r = 1 + 25 * Math.sqrt(i / N); add(w, 'c' + i, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); w.detach('c' + i); }
  const seen: number[] = []; let ticks = 0;
  while (seen.length < N && ticks < 100) {
    out.length = 0; w.step(); ticks++;
    const enters = out.filter(([x, t]) => x === v && t === 'actor.enter').map(([, , q]) => q);
    assert.ok(enters.length <= ENTER_PER_TICK, `tick ${ticks}: ${enters.length} enters`);
    for (const q of enters) seen.push(q.nid);
    assert.ok(out.some(([x, t]) => x === v && t === 'state') || ticks > 1, 'the viewer still gets its state while the crowd arrives');
  }
  assert.equal(seen.length, N, 'everyone in view was announced'); assert.equal(new Set(seen).size, N, 'nobody was announced twice');
  assert.equal(ticks, Math.ceil(N / ENTER_PER_TICK));
  const d = (nid: number) => { const o = [...w.actors.values()].find(a => a.nid === nid)!; return Math.hypot(o.s.x - v.s.x, o.s.y - v.s.y); };
  const firstMax = Math.max(...seen.slice(0, ENTER_PER_TICK).map(d)), lastMin = Math.min(...seen.slice(-ENTER_PER_TICK).map(d));
  assert.ok(firstMax <= lastMin, `nearest first: ${firstMax} ≤ ${lastMin}`);
  assert.ok(w.stats.entersDeferred > 0);
  out.length = 0; w.step(); assert.equal(out.filter(([x, t]) => x === v && t === 'actor.enter').length, 0, 'nothing more to announce');
  assert.equal(out.filter(([x, t]) => x === v && t === 'actor.leave').length, 0, 'no body was dropped while the rest arrived');
});

/* Train F, 2026-12-23: beside the post on Rivet Row at Mynoc's forge the sidestep went against the way the walk leaned, the lean took
   it back on the next step, and a walk to the forge rocked there for good. A walk to a point gets past whatever the plain slide does. */
const walkTo = (can: (x: number, y: number) => boolean, from: number[], to: number[], len: number, move: (p: { x: number; y: number }, dx: number, dy: number) => void) => {
  const q = { x: from[0], y: from[1] }; for (let i = 0; i < 160; i++) { const dx = to[0] - q.x, dy = to[1] - q.y, d = Math.hypot(dx, dy); if (d < .45) return true; move(q, dx / d * len, dy / d * len); } return false; };
test('a walk past a post does not rock beside it: Rivet Row at the forge, and thousands of made-up posts', () => {
  const can = (x: number, y: number) => COL.canStand(W, x, y);
  assert.ok(!can(1405, 388) && can(1405, 388.45) && can(1404.5, 388), 'the post stands where the smoke run met it');
  for (const len of [.15, .205, .3]) for (let x = 1404.4; x < 1405.7; x += .05) assert.ok(walkTo(can, [x, 389], [1404.5, 386.9], len, (q, dx, dy) => { MV.walk(can, q, dx, dy); }), `from ${x.toFixed(2)} in steps of ${len}`);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let past = 0; const lost: number[] = [];
  for (let n = 0; n < 6000; n++) {
    const posts = Array.from({ length: 1 + (rnd() * 3 | 0) }, () => { const w = .3 + rnd() * 1.6, h = .3 + rnd() * 1.6, x = -1.5 + rnd() * 3, y = -1.5 + rnd() * 3; return [x, y, x + w, y + h]; });
    const free = (x: number, y: number) => !posts.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
    const a = rnd() * 6.283, from = [Math.cos(a) * 4, Math.sin(a) * 4], to = [-from[0] + rnd() * 2 - 1, -from[1] + rnd() * 2 - 1], len = [.15, .205, .3][n % 3]; if (!free(from[0], from[1]) || !free(to[0], to[1])) continue;
    const plain = walkTo(free, from, to, len, (q, dx, dy) => { if (free(q.x + dx, q.y)) q.x += dx; if (free(q.x, q.y + dy)) q.y += dy; });
    if (!plain) continue; past++;
if (!walkTo(free, from, to, len, (q, dx, dy) => { MV.walk(free, q, dx, dy); })) lost.push(n);
  }
  assert.ok(past > 3000, `enough of them: ${past}`);
  assert.ok(lost.length <= 25, `the plain slide gets there and the walk does not: ${lost.length} of ${past} (${lost.slice(0, 12)})`);   // a gap the slide jumps over may lead into a dead end
});

test('at most one intent per tick on average; a short stall may catch up three; a flood is dropped', () => {
  const { w } = world(); const p = openStrip(12); const a = add(w, 'a', p.x, p.y);
  w.input('a', Array.from({ length: 10 }, (_, i) => ({ s: i, x: 1, y: 0, w: 1 }))); w.step();
  assert.equal(a.acked, 0, 'one intent in the first tick');
  for (let i = 0; i < 5; i++) w.step();   // the queue drains at one per tick (credit catches up to 3 at most)
  const x6 = a.s.x; assert.ok(a.acked >= 5 && a.acked <= 8);
  const before = w.stats.inputsDropped; w.input('a', Array.from({ length: 60 }, (_, i) => ({ s: 100 + i, x: 1, y: 0, w: 1 }))); assert.ok(w.stats.inputsDropped > before, 'queue bounded');
  w.input('a', [{ s: 3, x: -1, y: 0, w: 1 }]); assert.ok(w.stats.inputsLate > 0, 'old sequence numbers are ignored');
  for (let i = 0; i < 40; i++) w.step();
  const walked = a.s.x - p.x; const max = 4.1 * MV.MOVE_SCALE * .05 * (w.stats.ticks);
  assert.ok(walked <= max + 1e-9, `never faster than real time: ${walked} ≤ ${max}`); assert.ok(a.s.x > x6);
});

test('a bad line (2026-12-23): two seconds of steps let go at once are all walked, at the pace of the tick, and end where the page drew them', () => {
  const { w } = world(); const p = openStrip(12); const a = add(w, 'a', p.x, p.y);
  const steps = Array.from({ length: 40 }, (_, i) => ({ s: i, x: i < 20 ? 1 : -1, y: 0, w: 1 }));
  const page = { ...a.s }; for (const i of steps) MV.step(T.world, page, { x: i.x, y: i.y, want: i.w, sprint: false }, a.ctx, COL);
  for (let i = 0; i < 60; i++) w.step();   // the stall: standing still saves up no more than MAX_CREDIT
  const late = w.stats.inputsDropped; for (let i = 0; i < 40; i += 2) w.input('a', steps.slice(i, i + 2));
  assert.equal(w.stats.inputsDropped, late, 'an honest page never has more than this on the way');
  for (let i = 0; i < 10; i++) w.step(); assert.ok(a.acked <= 12, `ten ticks walk ten steps and the credit of two more, not ${a.acked + 1}`);
  for (let i = 0; i < 30; i++) w.step(); assert.equal(a.acked, 39);
  assert.ok(Math.hypot(a.s.x - page.x, a.s.y - page.y) < 1e-9, 'no correction');
});

test('interest: near characters are announced, far ones are not, and leaving the radius drops them', () => {
  const { w, out } = world(10); const p = openStrip(12);
  const a = add(w, 'a', p.x, p.y), b = add(w, 'b', p.x + 5, p.y), c = add(w, 'c', p.x + 200, p.y);
  w.step();
  const enters = (v: Actor) => out.filter(([x, t]) => x === v && t === 'actor.enter').map(([, , q]) => q.characterId);
  assert.deepEqual(enters(a), ['b']); assert.deepEqual(enters(b), ['a']); assert.deepEqual(enters(c), []);
  const st = out.filter(([x, t]) => x === a && t === 'state').pop()![2]; assert.equal(st.you.nid, a.nid); assert.ok(Number.isFinite(st.you.x));
  out.length = 0; b.s.x = p.x + 30; b.dirty = true; (w as any).place(b); w.step();
  assert.ok(out.some(([x, t, q]) => x === a && t === 'actor.leave' && q.nid === b.nid));
  out.length = 0; w.remove('a'); assert.equal(out.length, 0, 'b no longer knew a');
});

/* SF-QA-016: a reconnect (or a reloaded page) is a new connection that numbers its intents from 0 again. The resumed character
   must take them, not drop them as older than the last connection's numbers. */
test('SF-QA-016: after a reconnect within the grace, intents numbered from 0 again move the character', () => {
  const { w } = world(); const p = openStrip(12); const a = add(w, 'r', p.x, p.y);
  w.input('r', Array.from({ length: 3 }, (_, i) => ({ s: 500 + i, x: 1, y: 0, w: 1 }))); for (let i = 0; i < 4; i++) w.step();
  assert.equal(a.acked, 502); w.detach('r');
  const again = w.add({ characterId: 'r', accountId: 'acc-r', realmId: 'anniabreen', info: info('r'), position: { x: p.x, y: p.y }, stam: 50, ctx });
  assert.equal(again.resumed, true); assert.equal(again.actor, a);
  assert.equal(w.selfPayload(a).ack, -1, 'the welcome tells the new connection nothing of it is acknowledged yet');
  const x0 = a.s.x; const late = w.stats.inputsLate;
  assert.equal(w.input('r', [{ s: 0, x: 1, y: 0, w: 1 }, { s: 1, x: 1, y: 0, w: 1 }]), 2, 'both taken');
  for (let i = 0; i < 3; i++) w.step();
  assert.equal(w.stats.inputsLate, late); assert.equal(a.acked, 1); assert.ok(a.s.x > x0, 'it walked');
});
