/* What NPCs hold of people's things, in memory (server/src/world/npchold.ts, docs/server/NPC_CUSTODY.md): the answers to one
   transaction are taken in as a whole, and every item is in exactly one place afterwards. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import { NpcHold, type Pending } from '../../../server/src/world/npchold';
import type { Receipt } from '../../../server/src/world/custody';

const SF = adapter.load().SF;
const body = (id: string, owner: string, items: any[]): any => ({ id, realmId: 'realm', owner, pile: false, s: { x: 10, y: 10, sect: 0 }, name: id, cont: { items } });
const thing = (sid: string) => ({ id: 'dagger', qty: 1, sid });
function hold() {
  const moving = new Set<string>(), lost: any[] = [];
  const h = new NpcHold({ SF: () => SF, person: o => o === 'player', changed: () => {}, lying: () => true, lost: (_r, it) => { lost.push(it); }, log: () => {},
    rights: () => ({ at: 0, now: 1e6, owner: 'player', noto: 'murderer', gh: false, guarded: false } as any),
    taking: k => { moving.add(k); }, settling: k => { moving.add(k); }, settled: k => { moving.delete(k); } });
  h.on = true; return { h, moving, lost };
}
const taker = { npc: 'outlaw', name: 'Outlaw', outlaw: true, x: 10, y: 10, reach: 3 };
const no = { ok: false, why: 'refused' } as Receipt, laid = (...sids: string[]) => ({ ok: true, items: sids.map(s => [s, 'dagger', 1, {}]) } as unknown as Receipt);
const where = (sid: string, bodies: any[], h: NpcHold) => bodies.filter(b => b.cont.items.some((i: any) => i.sid === sid)).map(b => b.id).concat(h.list('realm', 'outlaw').some(i => i.sid === sid) ? ['outlaw'] : []);

for (const other of [true, false]) for (const together of [true, false])
  test(`a take refused after its taker died, ${other ? 'with' : 'without'} something else in hand, ${together ? 'answered together' : 'the death answered later'}: the item is back where it lay and nowhere else`, () => {
    const { h, moving, lost } = hold(), first = body('first', 'player', [thing('Y')]), end = body('end', 'outlaw', []);
    if (other) h.load('realm', { holds: { outlaw: [['X', 'dagger', 1, {}]] } } as any);
    h.take(first, taker, [first.cont.items[0]], () => {}); assert.deepEqual(where('Y', [first, end], h), ['outlaw']);
    h.died('outlaw', end); const line = h.waiting('realm').slice() as Pending[]; assert.deepEqual(line.map(p => p.k), ['take', 'drop']);
    const dropped = other ? laid('X') : no;   // the database had nothing to lay down when the take was all there was
    if (together) h.answered('realm', line, [no, dropped]); else { h.answered('realm', line.slice(0, 1), [no]); h.answered('realm', line.slice(1), [dropped]); }
    assert.deepEqual(where('Y', [first, end], h), ['first']); assert.deepEqual(where('X', [first, end], h), other ? ['end'] : []);
    assert.deepEqual(end.kept, other ? ['X'] : []); assert.equal(h.stats.dropped, other ? 1 : 0);
    assert.equal(moving.size, 0); assert.equal(h.waiting('realm').length, 0); assert.deepEqual(lost, []); assert.equal(h.any('realm'), false, 'nothing is left in its hands');
  });

test('a death that could not lay down everything: the rest lies on the body, what was kept back is in its hands for the next one', () => {
  const { h, moving } = hold(), end = body('end', 'outlaw', []), next = body('next', 'outlaw', []);
  h.load('realm', { holds: { outlaw: [['X', 'dagger', 1, {}], ['TWICE', 'dagger', 1, {}]] } } as any);
  h.died('outlaw', end); h.answered('realm', h.waiting('realm').slice() as Pending[], [laid('X')]);
  assert.deepEqual(where('X', [end], h), ['end']); assert.deepEqual(where('TWICE', [end], h), ['outlaw']); assert.deepEqual(end.kept, ['X']); assert.equal(h.stats.dropped, 1); assert.equal(moving.size, 0);
  h.died('outlaw', next); h.answered('realm', h.waiting('realm').slice() as Pending[], [no]); assert.deepEqual(where('TWICE', [end, next], h), ['outlaw']);
});
