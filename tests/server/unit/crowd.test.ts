/* Crowds (SF-QA-021, MP-03-01): the tick-cost work in the interest loop and the gateway's state text. The paced first view has its
   own test in movement.test.ts; the 200-bot load test is tests/server/load/bots.ts (SCENARIO=crowd). */
import test from 'node:test';
import assert from 'node:assert/strict';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, type Actor } from '../../../server/src/world/world';
import { encodeState } from '../../../server/src/realtime/gateway';
import path = require('node:path');

const T = loadTerrain(path.join(__dirname, '..', '..', '..')); const W = T.world;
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
