/* SBX-8 live events: a new herald's first line. World.step runs the events' once-a-second step BEFORE the interest pass of the same
   tick, so a herald placed between ticks whose next tick was the step's would cry its first line before anyone had it in view: the
   line reached nobody, and a repeating herald said it again only `every` seconds later. Seen as a CI timeout in
   tests/server/gm-events.test.ts ("a live event in the world …", the wait for "Hear ye!") on PR #499. The first line now waits one
   second, a full interest pass after the herald is placed; a new line for a herald already standing is said at the next step. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GmEvents, type GmEventsHost } from '../../../server/src/world/gmevents';

function host() {
  let now = 100; const said: string[] = [];
  const h: GmEventsHost = { now: () => now, nextNid: (() => { let n = 1; return () => n++; })(), stand: () => true, standFolk: () => true, spawn: () => null, banish: () => {}, alive: () => true,
    place: () => {}, unplace: () => {}, told: (_f, s) => { said.push(s); }, decorChanged: () => {} };
  return { h, said, advance: (s: number) => { now += s; } };
}

test('a new herald\'s first line is not cried in the step right after it is placed (before anyone has it in view)', () => {
  const { h, said, advance } = host(); const G = new GmEvents(h);
  const e = G.start('realm', 'Rat king rising', { accountId: 'gm', role: 'admin' }, 'ev1'); assert.ok(e.ok);
  const r = G.herald((e as any).v, { name: 'Wat', line: 'Hear ye!', every: 30, x: 10, y: 10 }); assert.ok(r.ok);
  advance(0.05); G.step(); assert.deepEqual(said, [], 'the very next tick: nobody has the herald in view yet');
  advance(1); G.step(); assert.deepEqual(said, ['Hear ye!'], 'a second later it is cried');
  /* a new line for a herald already standing: the next step */
  const r2 = G.herald((e as any).v, { herald: 'h1', line: 'Second call', x: 10, y: 10 }); assert.ok(r2.ok);
  advance(0.05); G.step(); assert.deepEqual(said, ['Hear ye!', 'Second call']);
});
