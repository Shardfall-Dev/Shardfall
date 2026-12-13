/* UOR-9c: Greenhand guides' rules and desk (server/src/world/guides.ts) and the protocol message (shared/protocol.js guide). */
import test from 'node:test';
import assert from 'node:assert/strict';
import P = require('../../../shared/protocol');
import { GUIDE, LINES, GuideDesk, callRefusal, guideRefusal, stepRefusal, callView, listView, type GuideFacts } from '../../../server/src/world/guides';

const msg = (p: object) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'guide', id: 'r1', p }));
const facts = (o: Partial<GuideFacts> = {}): GuideFacts => Object.assign({ realmId: 'r', x: 10, y: 10, ghost: false, criminal: false, murderer: false, sinceCombatS: Infinity, rooted: false,
  heavy: false, upstairs: false, pocket: false, aboard: false, standard: false, greenhand: false, guide: false }, o);

test('protocol: guide { op } validated; call takes bounded text, take a call number, the rest nothing', () => {
  assert.ok(P.CLIENT.includes('guide'));
  for (const p of [{ op: 'call', text: '' }, { op: 'call', text: 'where do I train?' }, { op: 'cancel' }, { op: 'status' }, { op: 'take', id: 3 }, { op: 'goto' }, { op: 'return' }, { op: 'done' }])
    assert.equal(msg(p).ok, true, JSON.stringify(p));
  for (const p of [{ op: 'nope' }, { op: 'call' }, { op: 'call', text: 'x'.repeat(P.GUIDE_TEXT_MAX + 1) }, { op: 'call', text: 'a', id: 1 }, { op: 'take' }, { op: 'take', id: 0 },
    { op: 'take', id: 'x' }, { op: 'goto', id: 1 }, { op: 'done', x: 1 }])
    assert.equal(msg(p).ok, false, JSON.stringify(p));
});

test('callRefusal: Greenhands only, one call at a time, 2 minutes apart, a few an hour', () => {
  const now = 1e12, gh = facts({ greenhand: true });
  assert.equal(callRefusal(null, false, [], now), 'Not in the world.');
  assert.equal(callRefusal(facts(), false, [], now), LINES.notGreenhand);
  assert.equal(callRefusal(gh, false, [], now), null);
  assert.equal(callRefusal(facts({ greenhand: true, ghost: true }), false, [], now), null, 'a Greenhand ghost may call too');
  assert.equal(callRefusal(gh, true, [], now), LINES.hasCall);
  assert.equal(callRefusal(gh, false, [now - 60_000], now), LINES.gap);
  assert.equal(callRefusal(gh, false, [now - GUIDE.callGapMs], now), null);
  const many = Array.from({ length: GUIDE.perHour }, (_, i) => now - 3_000_000 + i * 400_000);
  assert.equal(callRefusal(gh, false, many, now), LINES.hour);
});

test('guideRefusal and stepRefusal: appointed, innocent, alive; steps out of combat, light, free, never into a pocket, an upper floor or a deck', () => {
  const g = facts({ guide: true });
  assert.equal(guideRefusal(facts()), LINES.notGuide);
  assert.equal(guideRefusal(facts({ guide: true, greenhand: true })), LINES.guideGreenhand);
  assert.equal(guideRefusal(facts({ guide: true, criminal: true })), LINES.guideGrey);
  assert.equal(guideRefusal(facts({ guide: true, murderer: true })), LINES.guideGrey);
  assert.equal(guideRefusal(facts({ guide: true, ghost: true })), LINES.guideGhost);
  assert.equal(guideRefusal(g), null);
  const to = facts({ greenhand: true, x: 400 });
  assert.equal(stepRefusal(g, to), null);
  assert.equal(stepRefusal(facts({ guide: true, sinceCombatS: 30 }), to), LINES.fought);
  for (const [k, line] of [['rooted', LINES.rooted], ['heavy', LINES.heavy], ['standard', LINES.standard], ['upstairs', LINES.upstairs], ['aboard', LINES.aboard]] as const)
    assert.equal(stepRefusal(facts({ guide: true, [k]: true }), to), line, k);
  assert.equal(stepRefusal(g, facts({ greenhand: true, realmId: 'other' })), LINES.ghElsewhere);
  assert.equal(stepRefusal(g, facts({ greenhand: true, pocket: true })), LINES.ghPocket);
  assert.equal(stepRefusal(g, facts({ greenhand: true, upstairs: true })), LINES.ghUpstairs);
  assert.equal(stepRefusal(g, facts({ greenhand: true, aboard: true })), LINES.ghAboard);
  assert.equal(stepRefusal(g, null), null, 'stepping back has no Greenhand to check');
});

test('the desk: call, take by one guide only (never the same account), release on leaving, end, expiry, ways back, steps per hour', () => {
  const D = new GuideDesk(), now = 1e12;
  const c = D.call({ realmId: 'r', gh: 'gh1', ghAccount: 'acc1', ghName: 'Wren', text: 'lost' }, now);
  assert.equal(D.callOf('gh1'), c); assert.deepEqual(D.recent('gh1', now), [now]);
  assert.deepEqual(callView(c, now + 1000), { id: c.id, status: 'waiting', left: GUIDE.callTtlMs / 1000 - 1 });
  assert.deepEqual(D.take(c.id, { id: 'alt', account: 'acc1', name: 'Alt', realmId: 'r' }), { why: LINES.own });
  assert.deepEqual(D.take(c.id, { id: 'g1', account: 'acc2', name: 'Guide', realmId: 'other' }), { why: LINES.gone }, 'another realm');
  assert.equal(D.take(c.id, { id: 'g1', account: 'acc2', name: 'Guide', realmId: 'r' }), c);
  assert.equal(D.take(c.id, { id: 'g1', account: 'acc2', name: 'Guide', realmId: 'r' }), c, 'taking again changes nothing');
  assert.deepEqual(D.take(c.id, { id: 'g2', account: 'acc3', name: 'Other', realmId: 'r' }), { why: LINES.taken });
  const c2 = D.call({ realmId: 'r', gh: 'gh2', ghAccount: 'acc4', ghName: 'Ash', text: '' }, now + 10);
  assert.deepEqual(D.take(c2.id, { id: 'g1', account: 'acc2', name: 'Guide', realmId: 'r' }), { why: LINES.holding }, 'one call at a time');
  assert.equal(callView(c, now)!.status, 'coming'); assert.equal(callView(c, now)!.guide, 'Guide');
  assert.deepEqual(D.open('r').map(x => x.id), [c.id, c2.id], 'oldest first');
  assert.equal(listView(c2, { x: 10.4, y: 20.6, near: 'Abeerdoom' }, now).near, 'Abeerdoom');

  D.stepped(c, { realmId: 'r', x: 1, y: 2, until: now + GUIDE.returnMs }, now);
  assert.equal(c.went, true); assert.ok(D.backOf('g1', now)); assert.equal(D.stepsOf('acc2', now), 1);
  /* the guide leaves: the call waits again, the way back is gone */
  const l = D.leave('g1'); assert.equal(l.released, c); assert.equal(c.guide, null); assert.equal(c.went, false); assert.equal(D.backOf('g1', now), null);
  assert.equal(D.heldBy('g1'), null);
  /* the Greenhand leaves: its call ends */
  assert.equal(D.leave('gh1').ended, c); assert.equal(D.callOf('gh1'), null); assert.equal(D.calls.has(c.id), false);
  /* expiry */
  assert.deepEqual(D.expire(now + GUIDE.callTtlMs + 20).map(x => x.id), [c2.id]); assert.equal(D.calls.size, 0);
  D.backs.set('g9', { realmId: 'r', x: 0, y: 0, until: now + 5 }); D.expire(now + 6); assert.equal(D.backs.has('g9'), false);
  assert.equal(D.stepsOf('acc2', now + 3_600_001), 0, 'steps count only the last hour');
});
