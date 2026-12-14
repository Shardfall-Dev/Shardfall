/* Issue #492 campaign B (work orders): every registered craft x piece x material x quality, played through the real rules.
   Enumerates SF.WORK.CRAFTS / items / mats / SETS / REWARDS from the loaded rules, never from a hand-kept list. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');

const R = adapter.load(); const SF = R.SF; const W = SF.WORK;
const chOf = (c: string, sk: number) => ({ name: 'Maker', id: 'maker', skills: { [W.CRAFTS[c].skill]: { v: sk * 10 } } });
let uid = 1;
const sid = () => '00000000-0000-4000-9000-' + String(++uid).padStart(12, '0');
const orderItem = (o: any) => SF.newItem('work_order', 1, { wo: JSON.parse(JSON.stringify(o)), sid: sid() });
/* a piece exactly as the crafting rules emit it (SF.craftPlan + SF.craftOutputs) */
const made = (c: string, id: string, x: boolean, m?: string) => { const ch = chOf(c, 100), p = SF.craftPlan(ch, { items: [] }, SF.RECIPE[id], m);
  const it = SF.craftOutputs(ch, p, x, {})[0]; it.sid = sid(); return it; };

test('B1: every craft x piece x material x quality order reads, prices, names and is fulfilled by a really crafted piece', () => {
  let orders = 0, pieces = 0; const per: Record<string, number> = {};
  for (const c of W.CRAFT_IDS) {
    const items = W.items(c); assert.ok(items.length > 0, c + ' has pieces');
    for (const id of items) for (const x of [0, 1]) for (const m of [null, ...W.mats(id)]) {
      const o = { v: 1, c, k: 's', set: null, q: W.SMALL_Q[0], x, m, slot: 0, lines: [{ i: id, h: 0 }] };
      assert.ok(W.read(orderItem(o)), `reads: ${c} ${id} x=${x} m=${m}`);
      const pay = W.pay(o), title = W.title(o); assert.ok(pay >= W.PAY_MIN && pay <= W.PAY_MAX, `pay ${pay}`);
      assert.ok(!/undefined|NaN|null/.test(title), title);
      const it = made(c, id, !!x, m || undefined); pieces++;
      assert.ok(W.fits(o, o.lines[0], it), `a crafted ${id} (x=${x}, m=${m}) fits its own order`);
      if (!x) assert.ok(W.fits(Object.assign({}, o, { x: 0 }), o.lines[0], it));
      if (x) assert.ok(!W.fits(o, o.lines[0], made(c, id, false, m || undefined)), 'a normal piece never fills an exceptional order');
      if (m) assert.ok(!W.fits(o, o.lines[0], made(c, id, !!x, 'iron' === m ? 'copper' : (SF.WOODS.some((w: any) => w[0] === m) ? 'pine' : 'iron'))), 'another material never fills it');
      orders++; per[c] = (per[c] || 0) + 1;
    }
    for (const [set, ids] of Object.entries<string[]>(W.SETS[c])) for (const id of ids) assert.ok(W.items(c).includes(id), `${c} set ${set}: ${id} is a registered piece of the craft`);
  }
  console.log('B1 orders enumerated', orders, JSON.stringify(per), 'crafted pieces checked', pieces);
});

test('B2: every reward table entry makes a valid item that fits a pack, and the generator reaches every tier', () => {
  let n = 0;
  for (const c of W.CRAFT_IDS) { assert.equal(W.REWARDS[c].length, 5, c + ' has five tiers');
    W.REWARDS[c].forEach((tier: any[], t: number) => tier.forEach(([id, qty, extra]) => { const d = SF.ITEMS[id]; assert.ok(d, `${c} tier ${t} ${id}`);
      const it = d.stack ? SF.newItem(id, qty) : SF.newItem(id, 1, Object.assign({}, extra || {}));
      assert.ok(SF.itemShapeOk(Object.assign({}, it, { uid: it.uid })), `${id} shape`); assert.ok(!/undefined|NaN/.test(W.rewardName(it)), W.rewardName(it));
      const pack = SF.newContainer('pack'); assert.ok(SF.addItem(pack, it, { slots: 50, kg: 1000 }).ok); n++; })); }
  const seen: Record<string, Set<number>> = {}; for (const c of W.CRAFT_IDS) seen[c] = new Set();
  for (const c of W.CRAFT_IDS) for (let sk = 1; sk <= 100; sk += 3) for (let h = 0; h < 80; h++) { const o = W.offer('w' + h, c, sk, h * W.SLOT_MS); if (o) seen[c].add(W.tier(o)); }
  /* leather has no coloured material, so its offers top out at tier 3; tier 4 (dragon hide) comes only from the 15 % step up */
  for (const c of W.CRAFT_IDS) assert.deepEqual([...seen[c]].sort(), c === 'tailor' ? [0, 1, 2, 3] : [0, 1, 2, 3, 4], c + ' offers reach every tier the rules allow');
  console.log('B2 reward entries checked', n);
});

test('B3: an exceptional order is never offered for a piece the crafter has no chance to make exceptional (QA #492 campaign B)', () => {
  let offers = 0, bad = 0; const first: string[] = [];
  for (const c of W.CRAFT_IDS) for (let sk = 1; sk <= 100; sk++) for (let h = 0; h < 200; h++) {
    const o = W.offer('w' + h, c, sk, h * W.SLOT_MS); if (!o) continue; offers++;
    if (!o.x) continue;
    for (const l of o.lines) { const p = SF.craftPlan(chOf(c, sk), { items: [] }, SF.RECIPE[l.i], o.m || undefined);
      if (!(p.exc > 0)) { bad++; if (first.length < 3) first.push(`${c} skill ${sk}: ${o.name}`); break; } }
  }
  console.log('B3 offers enumerated', offers, 'exceptional with zero chance', bad);
  assert.equal(bad, 0, 'unmakeable exceptional offers, e.g. ' + first.join('; '));
});

test('B4: hand-in with a full pack rolls back whole, including when only the gold does not fit; a short purse and partial hand-ins keep the order', () => {
  const o = { v: 1, c: 'smith', k: 's', set: null, q: 5, x: 0, m: null, slot: 0, lines: [{ i: 'plate_helm', h: 0 }] };
  const snap = (p: any) => JSON.stringify(p.items);
  /* gold does not fit, the reward does */
  const pack = SF.newContainer('pack'), order = orderItem(o); pack.items.push(order); for (let i = 0; i < 5; i++) pack.items.push(made('smith', 'plate_helm', false));
  const before = snap(pack), cap = { slots: 1, kg: 1000 }; /* after the order and 5 helms go, 0 items remain: one slot, so the reward fits and the gold does not */
  const r = W.handIn(pack, order, 'smith', 1000, () => .5, cap);
  assert.equal(r.ok, false, 'the reward fits but the gold does not: refused'); assert.equal(snap(pack), before, 'the pack is exactly as it was'); assert.equal(order.wo.lines[0].h, 0);
  /* then with room it pays */
  const ok = W.handIn(pack, order, 'smith', 1000, () => .5, { slots: 50, kg: 1000 }); assert.ok(ok.ok && ok.paid && ok.gold === W.pay(o));
  /* merchant purse empty: order waits, pieces counted, nothing paid; repeated hand-in is idempotent */
  const p2 = SF.newContainer('pack'), o2 = orderItem(o); p2.items.push(o2); for (let i = 0; i < 5; i++) p2.items.push(made('smith', 'plate_helm', false));
  const s = W.handIn(p2, o2, 'smith', 0, () => .5, { slots: 50, kg: 1000 }); assert.ok(s.ok && s.done && !s.paid && s.short); assert.equal(SF.count(p2, 'gold'), 0); assert.ok(p2.items.includes(o2));
  const again = W.handIn(p2, o2, 'smith', 0, () => .5, { slots: 50, kg: 1000 }); assert.ok(again.ok && again.done && !again.paid && !again.handed.length, 'a second hand-in takes nothing more');
  const paid = W.handIn(p2, o2, 'smith', 600, () => .5, { slots: 50, kg: 1000 }); assert.ok(paid.ok && paid.paid); assert.equal(SF.count(p2, 'gold'), W.pay(o));
  const third = W.handIn(p2, o2, 'smith', 600, () => .5, { slots: 50, kg: 1000 }); assert.equal(third.ok, false, 'a paid order is gone from the pack and cannot be paid twice');
});

test('B5: the hour slot: one order per crafter per craft per hour, the same offer inside the hour, a new one on the boundary', () => {
  const t0 = 1000 * W.SLOT_MS;
  for (const c of W.CRAFT_IDS) {
    const a = W.offer('w', c, 100, t0), b = W.offer('w', c, 100, t0 + W.SLOT_MS - 1), n = W.offer('w', c, 100, t0 + W.SLOT_MS);
    assert.deepEqual(a, b, 'same hour, same offer'); assert.equal(n.slot, a.slot + 1);
    assert.equal(W.takeRefusal(a, a.slot, t0 + W.SLOT_MS - 1) !== null, true); assert.equal(W.takeRefusal(n, a.slot, t0 + W.SLOT_MS), null, 'the boundary frees the next order');
    assert.match(W.takeRefusal(a, a.slot, t0 + W.SLOT_MS - 1) as string, /1 minute\./);
  }
});
