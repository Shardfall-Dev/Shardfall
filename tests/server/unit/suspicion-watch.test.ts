/* PL-03-06 — the suspicious-activity watch (server/src/gm/watch.ts): every signal raises one flag when it passes its limit, never
   below it, at most once per window; journal rows count net gains; the thresholds table refuses malformed input. Pure, no I/O. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SuspicionWatch, DEFAULT_THRESHOLDS, SIGNALS, parseThresholds, journalGains, addressKey, type Flag, type Signal } from '../../../server/src/gm/watch';

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
function make(t0 = 1_800_000_000_000) {
  let now = t0; const flags: Flag[] = [];
  const w = new SuspicionWatch(JSON.parse(JSON.stringify(DEFAULT_THRESHOLDS)), false, f => flags.push(f), 'test-key', () => now);
  return { w, flags, tick: (ms: number) => { now += ms; } };
}

test('every signal flags once at its limit and not below it', () => {
  for (const s of SIGNALS) {
    const { w, flags } = make(), t = DEFAULT_THRESHOLDS[s];
    if (s === 'accounts_per_ip') {
      for (let i = 0; i < t.limit - 1; i++) w.entered('acct-' + i, '203.0.113.7');
      assert.equal(flags.length, 0, s + ' below its limit');
      w.entered('acct-x', '203.0.113.7'); w.entered('acct-y', '203.0.113.7');
    } else if (s === 'signin_failed') {
      for (let i = 0; i < t.limit - 1; i++) w.signInFailed('198.51.100.4');
      assert.equal(flags.length, 0, s + ' below its limit');
      w.signInFailed('198.51.100.4'); w.signInFailed('198.51.100.4');
    } else {
      w.note(s, A, t.limit - 1, { accountId: B, characterId: A });
      assert.equal(flags.length, 0, s + ' below its limit');
      w.note(s, A, 1, { accountId: B, characterId: A }); w.note(s, A, 5, { accountId: B, characterId: A });
    }
    assert.equal(flags.length, 1, s + ': one flag, not one per event');
    assert.equal(flags[0].signal, s); assert.ok(flags[0].value >= t.limit); assert.equal(flags[0].limit, t.limit); assert.equal(flags[0].minutes, t.minutes);
    if (s === 'accounts_per_ip' || s === 'signin_failed') { assert.match(flags[0].subject, /^a:[0-9a-f]{16}$/, 'an address is only ever a keyed hash'); assert.ok(!JSON.stringify(flags[0]).includes('203.0.113') && !JSON.stringify(flags[0]).includes('198.51.100')); }
    assert.equal(w.info().flags, 1); assert.equal(w.info().bySignal[s], 1);
  }
});

test('the window slides: old counts fall out, and a new flag comes only after a window', () => {
  const { w, flags, tick } = make(), t = DEFAULT_THRESHOLDS.gold_gain;
  w.note('gold_gain', A, t.limit - 10); tick((t.minutes + 1) * 60_000); w.note('gold_gain', A, 20);
  assert.equal(flags.length, 0, 'gold from more than an hour ago does not count');
  w.note('gold_gain', A, t.limit); assert.equal(flags.length, 1);
  tick(10 * 60_000); w.note('gold_gain', A, t.limit); assert.equal(flags.length, 1, 'no second row inside the window'); assert.equal(w.info().suppressed, 1);
  tick(t.minutes * 60_000); w.note('gold_gain', A, t.limit); assert.equal(flags.length, 2, 'again after a window');
  w.note('gold_gain', B, t.limit); assert.equal(flags.length, 3, 'each subject on its own');
});

test('gold put down and picked up again nets nothing', () => {
  const { w, flags } = make(), t = DEFAULT_THRESHOLDS.gold_gain;
  for (let i = 0; i < 10; i++) { w.note('gold_gain', A, -(t.limit / 2)); w.note('gold_gain', A, t.limit / 2); }
  assert.equal(flags.length, 0);
});

test('loopback is ignored for addresses unless switched off (bots and tests share 127.0.0.1)', () => {
  const { w, flags } = make();
  for (let i = 0; i < 50; i++) { w.entered('acct-' + i, '127.0.0.1'); w.signInFailed('::1'); }
  assert.equal(flags.length, 0);
  w.ignoreLoopback = false; for (let i = 0; i < 5; i++) w.entered('acct-' + i, '127.0.0.1');
  assert.equal(flags.length, 1);
});

test('IPv6 addresses of one /64 are one address; another key gives another hash', () => {
  assert.equal(addressKey('2001:db8:1:2::5', 'k'), addressKey('2001:db8:1:2:aaaa::9', 'k'));
  assert.notEqual(addressKey('2001:db8:1:2::5', 'k'), addressKey('2001:db8:1:3::5', 'k'));
  assert.notEqual(addressKey('203.0.113.7', 'k'), addressKey('203.0.113.7', 'other'));
  assert.equal(addressKey('::ffff:203.0.113.7', 'k'), addressKey('203.0.113.7', 'k'));
});

test('journal rows: what counts as a gain', () => {
  const g = (e: any) => Object.fromEntries([...journalGains(Object.assign({ actor: A, category: null, gold: 0, moves: {}, items: [] }, e))].map(([k, v]) => [k === A ? 'A' : k === B ? 'B' : k, v]));
  assert.deepEqual(g({ op: 'sell', category: 'shop_sell', gold: 120, moves: { [A]: 120 } }), { A: { gold: 120, items: 0, deal: false } }, 'a source');
  assert.deepEqual(g({ op: 'take', moves: { ground: -300, [A]: 300 }, items: [{ def: 'gold', qty: 300, from: 'r1', to: A }, { def: 'katana', qty: 1, from: 'r1', to: A }] }), { A: { gold: 300, items: 1, deal: false } }, 'off the ground; gold is not an item');
  assert.deepEqual(g({ op: 'drop', moves: { ground: 300, [A]: -300 }, items: [{ def: 'katana', qty: 1, from: A, to: 'r1' }] }), { A: { gold: -300, items: -1, deal: false } }, 'put down takes back');
  assert.deepEqual(g({ op: 'trade', moves: { [A]: -500, [B]: 500 }, items: [{ def: 'ingot', qty: 40, from: A, to: B }], detail: { with: B } }), { A: { gold: 0, items: 0, deal: true }, B: { gold: 500, items: 1, deal: true } }, 'a trade: the taker gains, both dealt');
  assert.deepEqual(g({ op: 'note_cash', category: 'note_cash', gold: 5000, moves: { [A]: 5000 } }), {}, 'a cashed note is not new gold');
  assert.deepEqual(g({ op: 'gm.grant', category: 'gm_grant', gold: 5000, moves: { [A]: 5000 } }), {}, 'a GM grant is not counted');
  assert.deepEqual(g({ op: 'vendor.collect', moves: { 'vendor:v1': -900, [A]: 900 } }), { A: { gold: 0, items: 0, deal: true } }, 'taking your own vendor\'s takings is a deal, not new gold');
  assert.deepEqual(g({ op: 'vendor.buy', moves: { [A]: -50, 'vendor:v1': 50 }, items: [{ def: 'bow', qty: 1, from: 'vendor:v1', to: A }] }), { A: { gold: 0, items: 1, deal: true } });
  assert.deepEqual(g({ op: 'craft', items: [{ def: 'bow', qty: 1, to: A }] }), {}, 'made things are paced by the action');
});

test('SUSPICION_THRESHOLDS: partial tables keep the defaults; malformed ones stop the server', () => {
  const d = parseThresholds(undefined); assert.equal(d.secret, false); assert.deepEqual(d.table, DEFAULT_THRESHOLDS);
  const p = parseThresholds('{"gold_gain":{"limit":9000,"minutes":30}}'); assert.equal(p.secret, true);
  assert.deepEqual(p.table.gold_gain, { limit: 9000, minutes: 30 }); assert.deepEqual(p.table.item_gain, DEFAULT_THRESHOLDS.item_gain);
  for (const bad of ['nope', '[]', '{"gold":{"limit":1,"minutes":1}}', '{"gold_gain":{"limit":0,"minutes":5}}', '{"gold_gain":{"limit":5,"minutes":1.5}}', '{"gold_gain":{"limit":5}}'])
    assert.throws(() => parseThresholds(bad), /SUSPICION_THRESHOLDS/, bad);
});

test('a failing sink never throws into the game', () => {
  const w = new SuspicionWatch(DEFAULT_THRESHOLDS, false, () => { throw new Error('db down'); });
  assert.doesNotThrow(() => w.note('skill_gain' as Signal, A, 10_000)); assert.equal(w.info().sinkErrors, 1);
});
