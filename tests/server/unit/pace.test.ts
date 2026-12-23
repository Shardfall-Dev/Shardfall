/* 2026-12-23 (SEND_PACE, World.pace): on a busy server a player's state is gathered only in the ticks it is sent. Two worlds with the
   same dice, one gathering every tick and one every second tick for each player: after every tick a player is written to, both have shown
   them the same bodies at the same places with the same speeds, and the same view of themselves; who comes and who goes is told in the
   same tick in both. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF, CR = SF.CREATION;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i))); };
const ctx = MV.ctxFor(SF, ch()), N = 24;

interface Seen { known: Map<number, string>; you: string; told: string[]; states: number }
function scene(paced: () => boolean, urgent: (i: number, tick: number) => boolean) {
  let now = 0; const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + now), seed: 7 } }), seen: Seen[] = [], at = new Map<Actor, number>(); let held = 0;
  w.setSink((a: Actor, type: string, p: any) => { const i = at.get(a); if (i === undefined) return; const s = seen[i];
    if (type === 'state') { s.states++; s.you = JSON.stringify(Object.assign({}, p.you, { t: 0 }));   // t: the world's clock when the state was made, a tick newer when the older one was left out
      for (const r of p.moves) if (s.known.has(r[0])) s.known.set(r[0], JSON.stringify(r)); }
    else { s.told.push(w.tick + type + (p.nid ?? '')); if (type === 'actor.enter') s.known.set(p.nid, ''); if (type === 'actor.leave') s.known.delete(p.nid); } });
  w.setPace({ on: paced, holds: a => { const i = at.get(a)!; return (i & 1) === (w.tick & 1) && !urgent(i, w.tick); }, held: () => { held++; } });
  const as: Actor[] = []; const s0 = DATA.spawners.filter(s => COL.canStand(T.world, s.x, s.y));
  for (let i = 0; i < N; i++) { const p = i < 14 ? T.spawns.quay : s0[(i * 37) % s0.length]; seen.push({ known: new Map(), you: '', told: [], states: 0 });
    const a = w.add({ characterId: 'p' + i, accountId: 'a' + i, realmId: 'realm', info: { characterId: 'p' + i, name: 'P' + i, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: ctx.stamMax, ctx }).actor; at.set(a, i); as.push(a); }
  return { w, seen, held: () => held, step(t: number) { now += 50; for (let i = 0; i < N; i++) if ((t + i * 5) % 40 < 30) w.input('p' + i, [{ s: t, x: Math.cos(t / 60 + i), y: Math.sin(t / 60 + i), w: 1, r: i % 3 === 0 } as any]); w.step(); } };
}
(performance as any).now = () => 0;   // path searches stop at a time limit: with a real clock the two worlds would part by themselves
const picture = (s: Seen) => s.you + [...s.known].sort((a, b) => a[0] - b[0]).join(' ');

test('a state left out of the tick it would wait in: the next one shows every player the same as before', () => {
  const urgent = (i: number, tick: number) => (i * 7 + tick) % 11 === 0;   // now and then something else is on its way to them: the state goes with it
  let busy = false; const A = scene(() => false, urgent), B = scene(() => busy, urgent); let same = 0;
  for (let t = 1; t <= 700; t++) {
    if (t === 60) busy = true; if (t === 400) busy = false; if (t === 431) busy = true;   // the realm gets busy, quiet and busy again
    A.step(t); B.step(t);
    for (let i = 0; i < N; i++) {
      assert.deepEqual(B.seen[i].told, A.seen[i].told, 'comings and goings, tick ' + t); A.seen[i].told.length = B.seen[i].told.length = 0;
      if (busy && (i & 1) === (B.w.tick & 1) && !urgent(i, B.w.tick)) continue;   // its state waits
      assert.equal(picture(B.seen[i]), picture(A.seen[i]), 'player ' + i + ', tick ' + t); same++;
    }
  }
  const n = (o: typeof A) => o.seen.reduce((k, s) => k + s.states, 0);
  assert.ok(same > 8000, same + ' pictures'); assert.ok(B.held() > 3000, B.held() + ' states left out'); assert.ok(n(B) < n(A) * .8, n(B) + ' of ' + n(A) + ' states');
});
