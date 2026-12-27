/* Crowds (SF-QA-021, MP-03-01): the tick-cost work in the interest loop and the gateway's state text. The paced first view has its
   own test in movement.test.ts; the 200-bot load test is tests/server/load/bots.ts (SCENARIO=crowd). */
import test from 'node:test';
import assert from 'node:assert/strict';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, numText, rowText, type Actor } from '../../../server/src/world/world';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { encodeState } from '../../../server/src/realtime/gateway';
import { notoShort } from '../../../server/src/world/law';
import { veilLeft } from '../../../server/src/world/veil';
import GH = require('../../../shared/greenhand');
import path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..'); const T = loadTerrain(ROOT); const W = T.world;
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
function openStrip(len: number) { for (let y = 300; y < 1400; y += 3) for (let x = 700; x < 2500; x += 5) { let ok = true; for (let k = 0; k <= len * 4 && ok; k++) ok = COL.canStand(W, x + k / 4, y + .5) && COL.tileAt(W, Math.floor(x + k / 4), Math.floor(y + .5)) !== MV.SHALLOWS; if (ok) return { x, y: y + .5 }; } throw new Error('no open strip'); }
function world(radius = 10) { const w = new World(T, { viewRadius: radius }); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out }; }
const info = (n: string) => ({ characterId: n, name: n, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} });
const add = (w: World, id: string, x: number, y: number) => w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info: info(id), position: { x, y }, stam: 50, ctx }).actor;
const of = (out: [Actor, string, any][], v: Actor, type: string) => out.filter(([x, t]) => x === v && t === type).map(([, , q]) => q);

test('a state written by the gateway is exactly the text P.encode writes, and a shared move row is written once', () => {
  const row = [7, 1.5, -2.25, 3, 0.125]; const you = { nid: 1, x: 10.5, y: 20, sect: 2, stam: 49.5, ack: 12, hp: 50, ghost: false, armed: 0, war: false };
  for (const [payload, opts] of [[{ tick: 9, you, moves: [row, [8, 0, 0, 0, 0], row] }, { seq: 4 }], [{ tick: 10, you, moves: [] }, { seq: 5 }], [{ tick: 11, you, moves: [row] }, { id: 'r1', seq: 6 }]] as const) {
    assert.equal(encodeState(payload as any, opts as any), P.encode('state', payload, opts as any));
    assert.ok(P.parseServer(encodeState(payload as any, opts as any)).ok);
  }
});

test('interest: one body’s move row is the same array for every viewer in a tick, and it carries the new position', () => {
  const { w, out } = world(); const p = openStrip(12);
  const a = add(w, 'a', p.x, p.y), b = add(w, 'b', p.x + 2, p.y), m = add(w, 'm', p.x + 4, p.y);
  w.step(); out.length = 0;
  w.input('m', [{ s: 0, x: 1, y: 0, w: 1 }] as any); w.step();
  const rowFor = (v: Actor) => of(out, v, 'state').pop().moves.find((r: number[]) => r[0] === m.nid);
  const ra = rowFor(a), rb = rowFor(b); assert.ok(ra, 'a sees m move'); assert.equal(ra, rb, 'the same row'); assert.ok(ra[1] > p.x + 4, 'moved east');
});

test('interest: a grid slot taken by a new body after the old one left never reads as already known', () => {
  const { w, out } = world(); const p = openStrip(12);
  const v = add(w, 'v', p.x, p.y); const old = add(w, 'old', p.x + 3, p.y); w.step();
  assert.deepEqual(of(out, v, 'actor.enter').map(q => q.characterId), ['old']);
  out.length = 0; const slot = old.slot; w.remove('old');
  assert.deepEqual(of(out, v, 'actor.leave').map(q => q.nid), [old.nid], 'the viewer is told at once');
  const next = add(w, 'next', p.x + 5, p.y); assert.equal(next.slot, slot, 'the freed slot is reused'); w.step();
  assert.deepEqual(of(out, v, 'actor.enter').map(q => q.characterId), ['next'], 'the newcomer is announced');
});

test('interest: a body moved far away in one go (a teleport) leaves the view, and a viewer’s resync shows everyone again', () => {
  const { w, out } = world(); const p = openStrip(12);
  const v = add(w, 'v', p.x, p.y), b = add(w, 'b', p.x + 3, p.y), c = add(w, 'c', p.x + 4, p.y); w.step(); out.length = 0;
  b.s.x = p.x + 400; (w as any).place(b); w.step();
  assert.deepEqual(of(out, v, 'actor.leave').map(q => q.nid), [b.nid]); assert.equal(v.known.size, 1);
  out.length = 0; w.reannounce('v'); w.step();
  assert.deepEqual(of(out, v, 'actor.enter').map(q => q.nid), [c.nid], 'resync announces what is in view again');
});

/* tick cost (2026-12-18): a viewer keeps the cells it knew every body of (Known.sVer) while their bodies stay put. A body the viewer
   forgot (it walked off and the body left its view) must be shown again when it comes back, even though nothing in the body's cell
   changed: forgetting it unsettles that cell */
test('interest: a viewer that walks off and comes back is shown the bodies of an unchanged cell again', () => {
  const { w, out } = world(); const p = openStrip(12);
  const v = add(w, 'v', p.x, p.y), b = add(w, 'b', p.x + 3, p.y); w.step(); w.step(); out.length = 0;
  v.s.x = p.x + 18; (w as any).place(v); w.step();   // 15 away: beyond the leave radius (14), its cell still in the square scanned
  assert.deepEqual(of(out, v, 'actor.leave').map(q => q.nid), [b.nid]);
  out.length = 0; v.s.x = p.x; (w as any).place(v); w.step();
  assert.deepEqual(of(out, v, 'actor.enter').map(q => q.nid), [b.nid], 'shown again');
  w.step(); out.length = 0; v.s.x = p.x + 18; w.step(); v.s.x = p.x + 1; w.step();   // settled again, then off and back without being placed (its cell stays)
  assert.deepEqual(of(out, v, 'actor.leave').map(q => q.nid), [b.nid]); assert.deepEqual(of(out, v, 'actor.enter').map(q => q.nid), [b.nid]);
});

/* tick cost (crowd tick): the interest scan reads each grid cell from a snapshot made once a tick (CellView) and finds the leavers
   while it scans. This plays a busy random scene (walkers, teleports, hiding, a second realm, piles on the ground, joins and
   leaves) and checks, tick by tick and viewer by viewer, that what is sent is what the plain scan it replaced sends: the same
   enters in the same order, the same move rows in the same order, the same leavers. */
test('interest: the cell snapshots send exactly what the plain per-body scan sent', () => snapshotsMatchPlain(10, { leaves: 300 }));
/* tick cost (200 players, 2026-12-17): at the real view radius (P.VIEW_RADIUS, 40) most cells lie wholly inside a viewer's view, and
   such a cell is read without a realm or radius test per body (a cell shared with the second realm, or reaching past the radius,
   still takes the full test): the same scene there */
test('interest: at the real view radius, cells wholly in view send exactly what the plain scan sent', () => snapshotsMatchPlain(P.VIEW_RADIUS, { leaves: 30 }));
/* tick cost (200 players, 2026-12-18): a cell's snapshot reuses its list of bodies until one comes or goes, and a viewer keeps its
   settled cells by their place in the square it is scanned over, carried over by cell when it walks into another square or a cell of
   the square is made or emptied. A crowd spread wide (viewers crossing cells all the time, cells made and emptied, teleports far
   off) with creatures hiding and showing in their cells: still exactly what the plain scan sends */
test('interest: viewers crossing cells, cells made and emptied, creatures hiding: exactly what the plain scan sent', () => snapshotsMatchPlain(P.VIEW_RADIUS, { leaves: 30, spread: 140, hideCreatures: true }));
test('interest: the same wide scene at a short view radius (most cells only partly in view)', () => snapshotsMatchPlain(12, { leaves: 100, spread: 140, hideCreatures: true }));
/* tick cost (2026-12-19, ground piles last an hour): piles that never move are scanned from each cell's static list, kept until one
   is dropped or taken away, and a viewer skips them while it has not walked far enough to change what it sees of them. Piles dropped
   and taken away all the time, at both radii: still exactly what the plain scan sends */
test('interest: piles dropped and taken away, real radius: exactly what the plain scan sent', () => snapshotsMatchPlain(P.VIEW_RADIUS, { leaves: 30, spread: 140, hideCreatures: true, piles: true }));
test('interest: piles dropped and taken away, short radius: exactly what the plain scan sent', () => snapshotsMatchPlain(12, { leaves: 100, spread: 140, piles: true }));
function snapshotsMatchPlain(RAD: number, min: { leaves: number; spread?: number; hideCreatures?: boolean; piles?: boolean }) {
  const SPREAD = min.spread || 40;
  const CELL = 16, LEAVE_MARGIN = 4, ENTER = 40;
  const w = new World(T, { viewRadius: RAD, creatures: { data: loadPopulation(ROOT, T), sim: adapter.loadSim(), clock: worldClock(adapter.loadSim(), () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  /* tick cost (2026-12-18): the scan hands each state its move rows already joined as text (MOVES_TEXT); the gateway's text of every
     state must still be exactly P.encode's, and every 'you' exactly what the spread-built selfPayload made */
  let texts = 0; const out: [Actor, string, any][] = [];
  w.setSink((a, t, q: any) => { out.push([a, t, q]); if (t === 'state') { assert.equal(encodeState(q, { seq: 5 }), P.encode('state', q, { seq: 5 })); assert.equal(JSON.stringify(q.you), JSON.stringify(spreadSelf(w, a))); texts++; } });
  w.openRealm('anniabreen'); const p = openStrip(12);
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const grid: Map<number, Set<any>> = (w as any).grid;
  for (let i = 0; i < 70; i++) (w as any).addRemains('anniabreen', { name: 'dropped items', items: [{ id: 'gold', qty: 1 }], x: p.x + rnd() * SPREAD, y: p.y + rnd() * 6 - 3, sect: 0, life: 3600, pile: true });
  const people: Actor[] = []; let made = 0;
  const join = () => { const id = 'p' + made++, realm = made % 7 === 0 ? 'elsewhere' : 'anniabreen';
    people.push(w.add({ characterId: id, accountId: 'acc-' + id, realmId: realm, info: info(id), position: { x: p.x + rnd() * SPREAD, y: p.y + rnd() * 2 }, stam: 50, ctx }).actor); };
  for (let i = 0; i < 60; i++) join();
  const ref = new Map<Actor, Map<number, any>>();   // the plain scan's own known bodies, per viewer
  const R2 = RAD * RAD, L2 = (RAD + LEAVE_MARGIN) ** 2, span = Math.ceil((RAD + LEAVE_MARGIN) / CELL), LS2 = Math.min(RAD + 8, span * CELL) ** 2;   // piles and corpses leave 8 past the view (STILL_MARGIN), inside the scanned square
  const plain = (v: Actor) => {
    let known = ref.get(v); if (!known) ref.set(v, known = new Map());
    const vx = v.s.x, vy = v.s.y, cx = Math.floor(vx / CELL), cy = Math.floor(vy / CELL); const moves: number[] = []; const fresh: [number, any][] = []; let kept = 0;
    for (let gy = cy - span; gy <= cy + span; gy++) for (let gx = cx - span; gx <= cx + span; gx++) {
      const g = grid.get(gy * 4096 + gx); if (!g) continue;
      for (const o of g) {
        if (o === v || o.realmId !== v.realmId || ((o.kind === 'player' || o.kind === 'creature') && o.hidden)) continue;
        const still = o.kind === 'remains' && !o.ship, d2 = (o.s.x - vx) ** 2 + (o.s.y - vy) ** 2; if (d2 > (still ? LS2 : L2)) continue;
        if (known.has(o.nid)) { kept++; if (o.changed) moves.push(o.nid); } else if (d2 <= R2) fresh.push([d2, o]);
      }
    }
    const leaves: number[] = [];
    if (kept < known.size) for (const o of known.values()) if (o.realmId !== v.realmId || o.cell < 0 || ((o.kind === 'player' || o.kind === 'creature') && o.hidden) || (o.s.x - vx) ** 2 + (o.s.y - vy) ** 2 > (o.kind === 'remains' && !o.ship ? LS2 : L2)) { known.delete(o.nid); leaves.push(o.nid); }
    if (fresh.length > ENTER) { fresh.sort((a, b) => a[0] - b[0]); fresh.length = ENTER; }
    for (const [, o] of fresh) known.set(o.nid, o);
    return { enters: fresh.map(([, o]) => o.nid), moves, leaves: leaves.sort((a, b) => a - b) };
  };
  let checked = 0, enters = 0, leaves = 0, moves = 0, quiet = 0; let hides = 0, pilesMade = 0, pilesGone = 0;
  /* whether a state is sent: as the text signature decided it before 2026-12-18 (World selfChanged keeps the values instead) */
  const lastSig = new Map<Actor, string>();
  const sigOf = (self: any) => `${self.x},${self.y},${self.sect},${Math.round(self.stam * 10)},${self.ack},${self.hp},${self.ghost},${self.armed},${self.war},${self.mana},${self.manaMax},${self.hid ? self.qs : -1},${self.gh ?? 0},${self.noto ?? ''}${self.cl ?? ''},${self.sh ?? 0}`;
  for (let t = 0; t < 160; t++) {
    for (const a of people) if (rnd() < (a.nid % 6 === 0 ? .02 : .8)) { const d = rnd() * 6.283;   // a few mostly stand: a view with nothing new sends nothing
      w.input(a.characterId, [{ s: t, x: Math.cos(d), y: Math.sin(d), w: 1, r: rnd() < .3 }] as any); }
    if (rnd() < .3) { const a = people[Math.floor(rnd() * people.length)]; a.hidden = !a.hidden; }   // hiding and showing
    if (rnd() < .1) { const a = people[Math.floor(rnd() * people.length)]; a.s.x += rnd() < .5 ? 30 : -30; (w as any).place(a); }   // a teleport
    if (min.hideCreatures && rnd() < .3) {   // a creature in view hides or shows (MP-04-04c), staying in its cell
      const cs: any[] = []; for (const g of grid.values()) for (const o of g) if (o.kind === 'creature' && Math.abs(o.s.x - p.x - SPREAD / 2) < SPREAD / 2 + RAD && Math.abs(o.s.y - p.y) < RAD) cs.push(o);
      if (cs.length) { const c = cs[Math.floor(rnd() * cs.length)]; c.hidden = !c.hidden; hides++; }
    }
    if (min.piles && rnd() < .4) {   // a pile is dropped or taken away (ground piles are scanned from a per-cell static list, 2026-12-19)
      const rs: any[] = [...(w as any).remains.values()].filter((r: any) => r.pile);
      if (rnd() < .5 && rs.length) { const r = rs[Math.floor(rnd() * rs.length)]; (w as any).removeRemains(r); for (const k of ref.values()) k.delete(r.nid); pilesGone++; }
      else { (w as any).addRemains('anniabreen', { name: 'dropped items', items: [{ id: 'gold', qty: 1 }], x: p.x + rnd() * SPREAD, y: p.y + rnd() * 6 - 3, sect: 0, life: 3600, pile: true }); pilesMade++; }
    }
    if (rnd() < .05) { const a = people.splice(Math.floor(rnd() * people.length), 1)[0]; w.remove(a.characterId); for (const k of ref.values()) k.delete(a.nid); ref.delete(a); }   // leaves the world (told at once)
    if (rnd() < .05) join();
    out.length = 0; w.step();
    for (const v of people) {
      const want = plain(v), got = { enters: of(out, v, 'actor.enter').map(q => q.nid), moves: (of(out, v, 'state').pop()?.moves || []).map((r: number[]) => r[0]), leaves: of(out, v, 'actor.leave').map(q => q.nid).sort((a, b) => a - b) };
      assert.deepEqual(got, want, `tick ${t}, viewer ${v.characterId}`); checked++;
      const sent = of(out, v, 'state').pop(), sig = sigOf(sent ? sent.you : w.selfPayload(v));
      const due = want.moves.length > 0 || sig !== lastSig.get(v) || w.tick % 20 === 0;
      assert.equal(!!sent, due, `tick ${t}, viewer ${v.characterId}: a state is sent exactly when it was before`); if (sent) lastSig.set(v, sig); else quiet++; enters += want.enters.length; leaves += want.leaves.length; moves += want.moves.length;
    }
  }
  assert.ok(texts > 7000 && quiet > (RAD > 20 ? -1 : 30), `${texts} states written, ${quiet} views with nothing to send`);   // at the real radius everyone sees a mover
  if (min.piles) assert.ok(pilesMade > 20 && pilesGone > 20, `${pilesMade} piles dropped, ${pilesGone} taken away`);
  if (min.hideCreatures) assert.ok(hides > 20, `${hides} creatures near the crowd hid or showed`);
  assert.ok(checked > 8000 && enters > 500 && leaves > min.leaves && moves > 5000, `a busy scene (${checked} views, ${enters} enters, ${leaves} leaves, ${moves} rows)`);
}

test('move rows: numText and rowText write exactly what JSON.stringify writes', () => {
  let seed = 9; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; let n = 0;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const fixed = [0, -0, 1, -1, 0.5, -0.5, 0.05, 0.005, 0.001, -0.001, 0.999, 0.1 + 0.2, 1 / 3, 2620.999, 1519.5, 1e9, -1e9, 1e9 + 0.5, 123456789.123, 9007199254740993, 1e15, 1e21, 1e-7, NaN, Infinity, -Infinity, Number.MAX_VALUE, Number.MIN_VALUE];
  for (const v of fixed) { assert.equal(numText(v), JSON.stringify(v), String(v)); n++; }
  for (let i = 0; i < 300000; i++) {
    const scale = [1, 10, 100, 3000, 1e6, 1e9][i % 6], raw = (rnd() * 2 - 1) * scale, v = i % 5 === 4 ? raw : r3(raw);
    assert.equal(numText(v), JSON.stringify(v), String(v)); n++;
  }
  for (let m = -3000; m <= 3000; m++) { const v = m / 1000; assert.equal(numText(v), JSON.stringify(v)); n++; }
  for (const row of [[7, 1.5, -2.25, 3, 0.125], [8, 0, -0, 0, 0], [1, NaN, 2, undefined as any, 3], [12, 2619.999, 1519.001, 7, 6.5]]) assert.equal(rowText(row), JSON.stringify(row));
  assert.ok(n > 300000);
});

/* World.selfPayload as it was written before 2026-12-18 (from spread pieces): the reference for the field-by-field one */
function spreadSelf(w: World, a: Actor) { const W = w as any, SFx = W.SF; return { nid: a.nid, x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0, stam: a.s.stam, stamMax: a.ctx.stamMax, ack: a.acked, t: a.s.t, ld: a.s.lastDrain, sc: a.s.sc ?? 0, ...(a.s.sl && a.s.sl > (a.s.t || 0) ? { sl: a.s.sl } : {}),
  hp: Math.ceil(a.hp), hpMax: a.ch ? SFx.maxHp(a.ch) : 0, ghost: a.ghost, armed: a.armed, war: a.war, ...(GH.active(a.gh) ? { gh: Math.ceil(GH.left(a.gh) / 60) } : {}), ...(a.guide ? { gd: 1 } : {}),
  ...(a.noto && a.noto !== 'innocent' ? { noto: notoShort(a.noto), ...(a.noto === 'criminal' ? { cl: Math.ceil(W.lawOf(a.realmId).flagLeft(a.characterId, w.now)) } : {}) } : {}),
  mana: Math.floor(a.mana), manaMax: a.ch ? SFx.maxMana(a.ch) : 0, ...(a.ship ? { sh: a.ship } : {}), ...(a.ch && a.ch.mount ? { rd: a.ch.mount } : {}), ...(a.hidden ? { hid: true, qs: a.quiet ? Math.max(0, a.quiet.left) : 0, ...(a.veil ? { iv: veilLeft(a.veil, w.now) } : {}) } : {}) }; }

test('selfPayload: built field by field, the same fields in the same order as the spread-built one, in every state a character can be in', () => {
  const w = new World(T, { viewRadius: 10, combat: { SF, seed: 9 } }); const p = openStrip(12);
  const a = w.add({ characterId: 'me', accountId: 'acc-me', realmId: 'anniabreen', info: info('me'), position: { x: p.x, y: p.y }, stam: 50, ctx, ch: ch(), greenhand: { s: 600 } } as any).actor as any;
  const b = add(w, 'bare', p.x + 2, p.y) as any;
  let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; let n = 0;
  for (let i = 0; i < 400; i++) {
    for (const x of [a, b]) {
      x.s.sl = rnd() < .3 ? (x.s.t || 0) + rnd() * 4 - 1 : undefined; x.guide = rnd() < .2; x.noto = ['innocent', 'criminal', 'murderer', undefined][Math.floor(rnd() * 4)];
      x.ship = rnd() < .2 ? 40 + i : undefined; if (x.ch) x.ch.mount = rnd() < .3 ? 'horse' : undefined;
      x.hidden = rnd() < .3; x.quiet = rnd() < .5 ? { left: Math.floor(rnd() * 20) - 2 } : null; x.veil = x.hidden && rnd() < .5 ? { until: w.now + rnd() * 30 } : null;
      x.ghost = rnd() < .1; x.war = rnd() < .5; x.armed = Math.floor(rnd() * 3); x.hp = rnd() * 60; x.mana = rnd() * 40;
      const got = w.selfPayload(x), want = spreadSelf(w, x);
      assert.deepEqual(Object.keys(got), Object.keys(want)); assert.equal(JSON.stringify(got), JSON.stringify(want)); n++;
    }
    w.step();
  }
  assert.ok(n === 800);
});

/* tick cost (200 players, 2026-12-17): the creatures that step each tick (activeCreatures) are found once per grid cell the characters
   stand in, with a mark per cell instead of a set; they must be the same creatures in the same order as the plain walk (the order
   is the order they step in, and so how the realm's random numbers fall) */
test('creatures that step: the same creatures in the same order as the plain walk over every character\'s cells', () => {
  const CELL = 16, sim = adapter.loadSim();
  const w = new World(T, { creatures: { data: loadPopulation(ROOT, T), sim, clock: worldClock(sim, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  w.setSink(() => {}); w.openRealm('anniabreen'); w.openRealm('elsewhere');
  const grid: Map<number, Set<any>> = (w as any).grid, host = (w as any).host;
  const plain = (realm: string, r: number) => {
    const span = Math.ceil(r / CELL), cells = new Set<number>();
    for (const a of w.actors.values()) { if (a.realmId !== realm) continue; const cx = Math.floor(a.s.x / CELL), cy = Math.floor(a.s.y / CELL); for (let gy = cy - span; gy <= cy + span; gy++) for (let gx = cx - span; gx <= cx + span; gx++) cells.add(gy * 4096 + gx); }
    const list: number[] = []; for (const k of cells) { const g = grid.get(k); if (g) for (const o of g) if (o.kind === 'creature' && o.realmId === realm) list.push(o.nid); }
    return list;
  };
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const spots = Object.values(T.spawns) as { x: number; y: number }[]; let made = 0, compared = 0, most = 0;
  for (let round = 0; round < 12; round++) {
    for (let i = 0; i < 25; i++) {   // a crowd in one town (many characters in one cell), others spread, a few in a second realm, one at the map's edge
      const s = round % 4 === 3 && i === 0 ? { x: 3, y: 3 } : i < 10 ? spots[0] : rnd() < .5 ? spots[Math.floor(rnd() * spots.length)] : { x: rnd() * W.W, y: rnd() * W.H };
      const id = 'c' + made++; w.add({ characterId: id, accountId: 'acc-' + id, realmId: i % 9 === 8 ? 'elsewhere' : 'anniabreen', info: info(id), position: { x: s.x + rnd() * 30 - 15, y: s.y + rnd() * 30 - 15 }, stam: 50, ctx });
    }
    for (let t = 0; t < 5; t++) w.step();
    for (const realm of ['anniabreen', 'elsewhere']) for (const r of [56, 46, 20]) {
      const got: number[] = []; host.activeCreatures(realm, r, (c: any) => got.push(c.nid));
      assert.deepEqual(got, plain(realm, r), `round ${round}, ${realm}, radius ${r}`); compared++; most = Math.max(most, got.length);
    }
  }
  assert.ok(compared === 72 && most > 200, `compared ${compared} walks, up to ${most} creatures`);
});

test('memory: the interest scan lets go of the squares of cells nobody has stood in for a minute (2026-12-27: they were kept for every cell ever crossed)', () => {
  const { w, out } = world(); const p = openStrip(12); const a = add(w, 'a', p.x, p.y), b = add(w, 'b', p.x + 2, p.y); w.step();
  const hoods = (w as any).hoods as Map<number, unknown>, go = (x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); w.step(); };
  for (let i = 0; i < 60; i++) go(200 + i * 30, 400);
  assert.ok(hoods.size > 40, 'the walk left its squares behind'); go(p.x, p.y);
  for (let i = 0; i < 2500; i++) w.step();
  assert.ok(hoods.size <= 4, `only where somebody stands (${hoods.size})`);
  out.length = 0; w.input('b', [{ s: 0, x: 1, y: 0, w: 1 }] as any); w.step(); w.step();
  assert.ok(of(out, a, 'state').some(q => q.moves.some((r: number[]) => r[0] === b.nid)), 'and they still see each other');
});
