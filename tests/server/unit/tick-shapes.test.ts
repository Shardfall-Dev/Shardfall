/* Tick cost at 200 players (2026-12-23): the savings that must change nothing. One object shape per kind of body (a field added later
   to some makes every look at them slow), open ground answered from one byte a tile, each cell's creatures and characters listed once,
   a held state written as text once, and a queue written as one string: each checked against the plain way it replaced. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import DR = require('../../../shared/dragons');
import WB = require('../../../shared/warband');
import path = require('node:path');
import { Duplex } from 'node:stream';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { plainStand } from '../../../server/src/world/openground';
import { World } from '../../../server/src/world/world';
import { Gateway, SEND_PACE, frameHead } from '../../../server/src/realtime/gateway';
const WS: any = require('ws');

const ROOT = path.join(__dirname, '..', '..', '..'); const T = loadTerrain(ROOT), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF, CR = SF.CREATION;
const DATA = loadPopulation(ROOT, T);
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch());
function world() { let t = 0; const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + t), seed: 5 }, combat: { SF, seed: 9 } }); w.setSink(() => {}); w.openRealm('anniabreen'); return { w, step: () => { t += 50; w.step(); } }; }
const add = (w: World, id: string, x: number, y: number) => w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info: { characterId: id, name: id, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: 50, ctx, ch: ch() }).actor;
let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

/* the optional fields of an interface, read from its source: a field added there and not at birth fails here */
function optional(file: string, name: string): string[] {
  const s = fs.readFileSync(path.join(ROOT, 'server/src/world', file), 'utf8'), i = s.indexOf('export interface ' + name + ' {'); assert.ok(i >= 0);
  const body = s.slice(s.indexOf('{', i) + 1, s.indexOf('\n}', i)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
  let d = 0, top = ''; for (const c of body) { if ('{([<'.includes(c)) d++; else if ('})]>'.includes(c)) d--; else if (d === 0) top += c; }
  return [...top.matchAll(/(\w+)\?:/g)].map(m => m[1]);
}
test('every optional field of a creature and of a character is there from birth, so each kind has one object shape', () => {
  const { w, step } = world(), a = add(w, 'a', T.spawns.quay.x, T.spawns.quay.y), b = add(w, 'b', T.spawns.quay.x + 1, T.spawns.quay.y);
  const cs = [...w.populations.get('anniabreen')!.creatures], cf = optional('creatures.ts', 'Creature'), af = optional('world.ts', 'Actor');
  assert.ok(cf.length > 25 && af.length > 30 && cs.length > 1000);
  for (const f of cf) assert.ok(f in cs[0], 'Creature.' + f + ' is set in Population.born');
  for (const f of af) assert.ok(f in a, 'Actor.' + f + ' is set in World.add');
  w.hide('a', 'start'); w.setWar('b', true); for (let i = 0; i < 40; i++) step();
  assert.equal(new Set(cs.map(c => Object.keys(c).join())).size, 1); assert.equal(Object.keys(a).join(), Object.keys(b).join()); assert.equal(Object.keys(a.s).join(), Object.keys(b.s).join());
  assert.equal(new Set(Object.values(DATA.species).map(d => Object.keys(d).join())).size, 1, 'one shape for every species');
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/data/population.json'), 'utf8')).species;
  const { ...have } = JSON.parse(JSON.stringify(DATA.species)); for (const t of DR.types()) { assert.ok(have[t] && !raw[t], t + ' comes from shared/dragons.js, not the export'); delete have[t]; }
  for (const t of Object.keys(WB.CHIEFS)) { assert.ok(have[t] && !raw[t], t + ' comes from shared/warband.js, not the export'); delete have[t]; }
  assert.deepEqual(have, raw, 'and nothing else about them changed');
});

test('canStand on primed ground answers as on plain ground: walls, doors, changed tiles, fields and houses', () => {
  const W = T.world as any, A: any = COL.view(W), B: any = COL.view(W); assert.ok(A.open, 'the server primes its ground'); delete B.open;
  const spots: [number, number][] = Object.values(T.spawns).map(s => [s.x, s.y] as [number, number]); for (const d of W.doors.slice(0, 60)) spots.push([d[0], d[1]]);
  const flat: [number, number][] = []; for (let i = 0; i < 4e5 && flat.length < 40; i++) { const x = Math.floor(rnd() * W.W), y = Math.floor(rnd() * W.H); if (W.open[y * W.W + x]) flat.push([x, y]); }
  for (const w of [A, B]) {
    flat.slice(0, 12).forEach(([x, y]) => COL.setTile(w, x, y, COL.WATER)); COL.setTile(w, flat[0][0], flat[0][1], null);
    COL.setFields(w, flat.slice(12, 24).map(([x, y]) => [x, y, 1])); COL.setHouses(w, flat.slice(24).map(([x, y]) => ({ walls: [[x, y, x + 3, y + .2]], floor: [[x, y, x + 3, y + 3]] })));
    for (let i = 0; i < W.doors.length; i += 2) COL.setDoor(w, i, false);
  }
  let yes = 0, no = 0; const same = (x: number, y: number) => { const g = COL.canStand(A, x, y); assert.equal(g, plainStand(B, x, y), x + ',' + y); if (g) yes++; else no++; };
  for (const [x, y] of flat.concat(spots)) for (let i = 0; i < 1500; i++) same(x + rnd() * 10 - 5, y + rnd() * 10 - 5);
  for (let i = 0; i < 200000; i++) same(rnd() * (W.W + 8) - 4, rnd() * (W.H + 8) - 4);
  for (const v of [NaN, Infinity, -1, W.W, W.W - .1]) { same(v, 5); same(5, v); }
  assert.ok(yes > 30000 && no > 30000, yes + ' / ' + no);
});

test('the creatures and characters near a point, and the list of creatures to step, are what the plain walk of the grid gives', () => {
  const { w, step } = world(), grid: Map<number, Set<any>> = (w as any).grid, host = (w as any).host, CELL = 16;
  const people = [...Array(12)].map((_, i) => add(w, 'p' + i, T.spawns.quay.x + (i % 4) * 2, T.spawns.quay.y + i / 4)); const cs = [...w.populations.get('anniabreen')!.creatures];
  let n = 0;
  for (let t = 0; t < 120; t++) {
    people.forEach((a, i) => w.input(a.characterId, [{ s: t, x: Math.cos(i), y: Math.sin(i), w: 1 }] as any)); step();
    if (t % 10 === 0) { const c = cs[Math.floor(rnd() * cs.length)]; if (c.cell >= 0) { c.s.x = people[0].s.x + 1; c.s.y = people[0].s.y; (w as any).place(c); } }
    if (t === 60) (w as any).unplace(cs.find(c => c.cell >= 0)); if (t === 70) w.remove('p3');
    for (let k = 0; k < 6; k++) {
      const c = k < 3 ? people[k] : cs[Math.floor(rnd() * cs.length)], x = c.s.x, y = c.s.y, r = [.7, 9, 40][k % 3];
      for (const [kind, fn] of [['creature', 'creaturesNear'], ['player', 'playersNear']]) {
        const got: any[] = [], want: any[] = []; host[fn]('anniabreen', x, y, r, (o: any) => got.push(o.nid));
        for (let gy = Math.floor((y - r) / CELL); gy <= Math.floor((y + r) / CELL); gy++) for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) for (const o of grid.get(gy * 4096 + gx) || []) if (o.kind === kind && (o.s.x - x) ** 2 + (o.s.y - y) ** 2 <= r * r) want.push(o.nid);
        assert.deepEqual(got, want); n += want.length;
      }
    }
    const got: number[] = [], want: number[] = [], taken = new Set<number>(); host.activeCreatures('anniabreen', 60, (c: any) => got.push(c.nid));
    for (const a of w.actors.values()) { const cx = Math.floor(a.s.x / CELL), cy = Math.floor(a.s.y / CELL); for (let gy = cy - 4; gy <= cy + 4; gy++) for (let gx = cx - 4; gx <= cx + 4; gx++) { const k = gy * 4096 + gx; if (taken.has(k)) continue; taken.add(k); for (const o of grid.get(k) || []) if (o.kind === 'creature') want.push(o.nid); } }
    assert.deepEqual(got, want); n += want.length;
  }
  assert.ok(n > 1000, 'something was near: ' + n);
});

/* a real ws socket over a stream that keeps every byte */
function wire() { const got: Buffer[] = []; const d = new Duplex({ read() {}, write(c: any, e: any, cb: any) { got.push(typeof c === 'string' ? Buffer.from(c, e) : c); cb(); }, decodeStrings: false } as any);
  const s = new WS(null, undefined, {}); s._isServer = true; s.setSocket(d, Buffer.alloc(0), { maxPayload: 1e6 }); return { s, bytes: () => Buffer.concat(got) }; }
const framed = (texts: string[]) => { const n = wire(); for (const t of texts) n.s.send(t); return n.bytes(); };   // as ws writes them

test('a frame head is the one ws writes, at every length it has a form for', () => {
  for (const n of [0, 1, 125, 126, 127, 128, 255, 256, 65535, 65536, 70000, 1 << 20]) assert.ok(framed(['x'.repeat(n)]).equals(Buffer.from(frameHead(n) + 'x'.repeat(n), 'latin1')), n + ' bytes');
});
test('what a connection is sent, held states and all, is byte for byte the plain encoding through ws', () => {
  const keep = SEND_PACE.busyAt; SEND_PACE.busyAt = 1;
  try {
    const log: any = { info() {}, warn() {}, error() {}, debug() {}, child: () => log }, w = new World(null, {});
    const gw: any = new Gateway({ admission: {}, queue: { max: 0, holdMs: 0 } } as any, {} as any, { SF } as any, w, log, {} as any), net = wire();
    const c: any = { id: 1, socket: net.s, characterId: 'a', seq: 0, outbox: [], outboxBytes: 0, urgent: false, ps: null, closed: false, log, openedAt: 0, bytesIn: 0, bytesOut: 0, msgsOut: 0 }; gw.conns.add(c);
    const want: string[] = []; let seq = 0, held: { s: number; m: number[][] } | null = null, merged = 0;   // the plain rule: a state alone waits on its odd tick; the next one takes its place with its newer rows first
    const you = { nid: 1, x: 10.123456789, y: 20 }; let q: string[] = [];
    for (let t = 1; t <= 400; t++) {
      (w as any).tick = t; let urgent = false;
      if (rnd() < .9) {
        const m = [...Array(Math.floor(rnd() * 6))].map((_, i) => [(i === 4 ? 3e6 : i === 3 ? 9000 : 0) + i * 3 + Math.floor(rnd() * 3), t + .125, 2, 0, 1.5]); gw.send(c, 'state', { tick: t, you, moves: m });
        if (held) { const nids = new Set(m.map(r => r[0])); held.m = m.concat(held.m.filter(r => !nids.has(r[0]))); merged++; q[0] = P.encode('state', { tick: t, you, moves: held.m }, { seq: held.s }); }
        else { held = { s: ++seq, m }; q.push(P.encode('state', { tick: t, you, moves: m }, { seq })); }
      }
      if (rnd() < .3) { const p = { from: 'gm', text: rnd() < .4 ? 'Zażółć gęślą jaźń' : 'plain words ' + 'x'.repeat(Math.floor(rnd() * 200)) }; gw.send(c, 'notice', p); q.push(P.encode('notice', p, { seq: ++seq })); urgent = true; }
      gw.flush();
      if (urgent || !(t & 1)) { want.push(...q); q = []; held = null; } else if (!q.length) held = null;
      if (rnd() < .05) { gw.send(c, 'pong', { t }, 'r' + t, true); want.push(...q, P.encode('pong', { t }, { id: 'r' + t, seq: ++seq })); q = []; held = null; }
    }
    gw.flushOne(c); want.push(...q); const plain = framed(want);
    assert.ok(merged > 50, 'states were merged: ' + merged); assert.ok(net.bytes().equals(plain), 'the same bytes, in the same order');
    assert.equal(c.msgsOut, want.length); assert.equal(c.bytesOut, want.reduce((n, t) => n + Buffer.byteLength(t), 0)); assert.equal(c.outboxBytes, 0);
  } finally { SEND_PACE.busyAt = keep; }
});
