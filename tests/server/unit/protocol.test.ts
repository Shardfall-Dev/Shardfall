/* shared/protocol.js — the realtime envelope and its validation (no server needed) */
import test from 'node:test';
import assert from 'node:assert/strict';
import P = require('../../../shared/protocol');

const env = (o: object) => JSON.stringify(Object.assign({ v: P.PROTOCOL_VERSION }, o));
const ID = '0b6f5c3e-8a1d-4c7e-9f2a-1d2e3f4a5b6c';

test('valid client messages parse', () => {
  assert.deepEqual(P.parseClient(env({ type: 'hello', id: 'r1', p: { characterId: ID } })), { ok: true, msg: { type: 'hello', id: 'r1', p: { characterId: ID } } });
  assert.equal(P.parseClient(env({ type: 'ping', p: { t: 5 } })).ok, true);
  assert.equal(P.parseClient(env({ type: 'resync' })).ok, true);
  assert.equal(P.parseClient(env({ type: 'hello', p: { characterId: ID, lastSeq: 12 } })).ok, true);
});

test('every gameplay message a client could forge is refused as not authoritative', () => {
  for (const type of ['teleport', 'position', 'attack', 'equip', 'pickup', 'drop', 'gold', 'skill', 'stat', 'inventory', 'damage', 'loot']) {
    const r = P.parseClient(env({ type, p: { gold: 1e9, x: 1, y: 2 } }));
    assert.equal(r.ok, false); assert.equal((r as any).code, 'not_authoritative', type);
  }
});

test('malformed frames are refused with a reason, never thrown', () => {
  const bad: [unknown, string][] = [
    [123, 'bad_frame'], ['not json', 'bad_json'], ['[]', 'bad_envelope'], [JSON.stringify({ type: 'ping' }), 'protocol_mismatch'],
    [JSON.stringify({ v: 99, type: 'ping' }), 'protocol_mismatch'], [env({ type: 'nope' }), 'unknown_type'], [env({ type: 'ping', extra: 1 }), 'bad_envelope'],
    [env({ type: 'hello', p: { characterId: 'abc' } }), 'bad_payload'], [env({ type: 'hello', p: { characterId: ID, gold: 5 } }), 'bad_payload'],
    [env({ type: 'hello', p: [] }), 'bad_payload'], [env({ type: 'ping', id: '' }), 'bad_envelope'], [env({ type: 'ping', id: 'x'.repeat(65) }), 'bad_envelope'],
    [env({ type: 'ping', p: { t: 'x' } }), 'bad_payload'], ['x'.repeat(P.MAX_MESSAGE_BYTES + 1), 'too_big'], [env({ type: '__proto__' }), 'unknown_type'],
  ];
  for (const [t, code] of bad) { const r = P.parseClient(t); assert.equal(r.ok, false); assert.equal((r as any).code, code, String(t).slice(0, 40)); }
});

test('movement intents: up to ten 50 ms steps, each a direction, a push and a sprint flag — never a position', () => {
  const ok = P.parseClient(env({ type: 'move', p: { inputs: [{ s: 1, x: .7, y: -.7, w: 1, r: true }, { s: 2, x: 0, y: 0, w: 0 }] } }));
  assert.equal(ok.ok, true);
  const bad: object[] = [{ inputs: [] }, { inputs: Array.from({ length: 11 }, (_, i) => ({ s: i, x: 1, y: 0, w: 1 })) }, { inputs: [{ s: 1, x: 1, y: 0, w: 1, px: 900 }] },
    { inputs: [{ s: -1, x: 1, y: 0, w: 1 }] }, { inputs: [{ s: 1, x: 99, y: 0, w: 1 }] }, { inputs: [{ s: 1, x: 1, y: 0, w: 2 }] }, { inputs: [{ s: 1, x: 1, y: 0, w: 1, r: 'yes' }] },
    { inputs: [{ s: 1.5, x: 1, y: 0, w: 1 }] }, { x: 5, y: 5 }];
  for (const p of bad) assert.equal((P.parseClient(env({ type: 'move', p })) as any).code, 'bad_payload', JSON.stringify(p));
});

test('encode / parseServer round trip carries id and sequence', () => {
  const t = P.encode('pong', { tick: 3 }, { id: 'a', seq: 7 }); const r = P.parseServer(t);
  assert.equal(r.ok, true); assert.deepEqual((r as any).msg, { v: P.PROTOCOL_VERSION, type: 'pong', p: { tick: 3 }, id: 'a', seq: 7 });
  assert.equal(P.parseServer(P.encode('move', {})).ok, false);
});

test('the server tick is the game simulation step', () => {
  const world = require('fs').readFileSync(require('path').join(__dirname, '../../../src/world.js'), 'utf8');
  assert.match(world, /50/); assert.equal(P.TICK_MS, 50);
});

test('the hotbar may carry the skill locks the player changed', () => {
  const ok = (p: object) => P.parseClient(env({ type: 'hotbar', id: 'h1', p })).ok;
  assert.ok(ok({ slots: [], skills: { mining: 'hold', magery: 'lower' } }));
  for (const skills of [{ mining: 'up' }, { 'a b': 'hold' }, ['hold'], 'hold', Object.fromEntries(Array.from({ length: 81 }, (_, i) => ['s' + 'a'.repeat(1 + i % 30) + String.fromCharCode(97 + i % 26) + String.fromCharCode(97 + (i / 26 | 0)), 'hold']))]) assert.equal(ok({ slots: [], skills }), false, JSON.stringify(skills));
});
test('the hotbar may carry the attribute locks, each raise, hold or lower, and nothing else', () => {
  const ok = (p: object) => P.parseClient(env({ type: 'hotbar', id: 'h1', p })).ok;
  assert.equal(ok({ slots: [] }), true); assert.equal(ok({ slots: [], locks: { str: 'raise', dex: 'hold', int: 'lower' } }), true);
  for (const locks of [null, 'hold', [], { str: 'raise', dex: 'hold' }, { str: 'raise', dex: 'hold', int: 'up' }, { str: 'raise', dex: 'hold', int: 'lower', gold: 'raise' }]) assert.equal(ok({ slots: [], locks }), false, JSON.stringify(locks));
});
