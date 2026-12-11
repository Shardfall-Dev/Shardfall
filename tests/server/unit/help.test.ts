/* MP-08d: the help menu's rules (server/src/world/help.ts) and its protocol message (shared/protocol.js help). */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import P = require('../../../shared/protocol');
import { HELP, cleanText, pageRefusal, stuckRefusal, hear, heardFor, pageView, type Heard } from '../../../server/src/world/help';

const msg = (p: object) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'help', id: 'r1', p }));

test('protocol: help { op } validated, page needs a known category and bounded text', () => {
  assert.ok(P.CLIENT.includes('help'));
  for (const p of [{ op: 'page', cat: 'stuck', text: '' }, { op: 'page', cat: 'harass', text: 'rude words', about: crypto.randomUUID() }, { op: 'cancel' }, { op: 'status' }, { op: 'stuck' }, { op: 'stop' }])
    assert.equal(msg(p).ok, true, JSON.stringify(p));
  for (const p of [{ op: 'nope' }, { op: 'page', cat: 'spam', text: 'x' }, { op: 'page', cat: 'bug' }, { op: 'page', cat: 'bug', text: 'x'.repeat(P.HELP_TEXT_MAX + 1) },
    { op: 'page', cat: 'bug', text: 'ok', about: 'not-a-uuid' }, { op: 'page', cat: 'bug', text: 'ok', x: 1 }, { op: 'cancel', id: 3 }, { op: 'stuck', x: 1 }])
    assert.equal(msg(p).ok, false, JSON.stringify(p));
});

test('cleanText: control characters and line separators out, spaces collapsed, bounded', () => {
  assert.equal(cleanText('a\u0000b\n\tc d   e', 100), 'a b c d e');
  assert.equal(cleanText('x'.repeat(500), HELP.textMax).length, HELP.textMax);
  assert.equal(cleanText(42, 10), '');
});

test('pageRefusal: one open page, words needed (not for stuck), no self report, only someone in the realm, 2 minutes apart, 10 a day', () => {
  const now = 1e12, me = crypto.randomUUID(), other = crypto.randomUUID();
  const ok = { cat: 'bug', text: 'the door is stuck', self: me, aboutKnown: false };
  assert.equal(pageRefusal(ok, false, [], now), null);
  assert.equal(pageRefusal({ ...ok, cat: 'stuck', text: '' }, false, [], now), null);
  assert.match(pageRefusal({ ...ok, cat: 'x' }, false, [], now)!, /Choose/);
  assert.match(pageRefusal(ok, true, [], now)!, /already have a page/);
  assert.match(pageRefusal({ ...ok, text: 'help' }, false, [], now)!, /few words/);
  assert.match(pageRefusal({ ...ok, cat: 'harass', about: me }, false, [], now)!, /yourself/);
  assert.match(pageRefusal({ ...ok, cat: 'harass', about: other }, false, [], now)!, /not in this realm/);
  assert.equal(pageRefusal({ ...ok, cat: 'harass', about: other, aboutKnown: true }, false, [], now), null);
  assert.match(pageRefusal(ok, false, [{ at: now - 60_000 }], now)!, /moment ago/);
  const ten = Array.from({ length: 10 }, (_, i) => ({ at: now - 3_600_000 * (i + 1) }));
  assert.match(pageRefusal(ok, false, ten, now)!, /10 times today/);
  assert.equal(pageRefusal(ok, false, ten.slice(0, 9), now), null);
});

test('stuckRefusal: the account limit, criminals, recent combat, rooted', () => {
  const now = 1e12, s = { inWorld: true, ghost: false, criminal: false, sinceCombatS: Infinity, rooted: false };
  assert.equal(stuckRefusal(s, null, now), null);
  assert.match(stuckRefusal({ ...s, ghost: true }, null, now)!, /ghost can return/);
  assert.match(stuckRefusal({ ...s, heavy: true }, null, now)!, /carrying too much/);
  assert.match(stuckRefusal({ ...s, upstairs: true }, null, now)!, /walk down the stairs/);
  assert.match(stuckRefusal(s, now - 3_600_000, now)!, /once every 6 hours \(again in about 5 h\)/);
  assert.equal(stuckRefusal(s, now - HELP.stuckHours * 3_600_000, now), null);
  assert.match(stuckRefusal({ ...s, criminal: true }, null, now)!, /Criminals/);
  assert.match(stuckRefusal({ ...s, sinceCombatS: 30 }, null, now)!, /fought too recently/);
  assert.match(stuckRefusal({ ...s, rooted: true }, null, now)!, /cannot move/);
  assert.match(stuckRefusal({ ...s, inWorld: false }, null, now)!, /Not in the world/);
});

test('heard lines: bounded by count and age; a page takes the last 5 minutes', () => {
  const log: Heard[] = [], t0 = 1e12;
  for (let i = 0; i < HELP.heardMax + 5; i++) hear(log, { at: t0 + i, id: 'a', name: 'A', t: 'line ' + i }, t0 + i);
  assert.equal(log.length, HELP.heardMax); assert.equal(log[0].t, 'line 5');
  hear(log, { at: t0 + HELP.heardMs + 100, id: 'b', name: 'B', t: 'later' }, t0 + HELP.heardMs + 100);
  assert.deepEqual(log.map(l => l.t), ['later'], 'old lines fall away');
  const h = heardFor(log, t0 + HELP.heardMs + 200); assert.equal(h.length, 1); assert.equal(typeof h[0].at, 'string');
  assert.deepEqual(heardFor(undefined, t0), []);
});

test('pageView: what the player is shown (never the note or the GM)', () => {
  const v = pageView({ id: '7', category: 'bug', status: 'claimed', created_at: new Date(0), about_name: null, note: 'secret', claimed_by: 'x' } as any);
  assert.deepEqual(v, { id: 7, cat: 'bug', status: 'claimed', at: new Date(0).toISOString() });
  assert.equal(pageView(null), null);
});
