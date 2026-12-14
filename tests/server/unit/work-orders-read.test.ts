/* QA-014 / QA-015 (issue #492): W.read must reject malformed or impossible work orders, never throw, and the title of a rejected
   order is "Work order (spoilt)". Every real craft and set is enumerated. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');

const R = adapter.load(); const SF = R.SF; const W = SF.WORK;
const wrap = (wo: any) => ({ id: 'work_order', qty: 1, wo });
const clone = (o: any) => JSON.parse(JSON.stringify(o));
const skillFor = (c: string, set: string) => Math.max(...W.SETS[c][set].map((id: string) => W.recipe(id).min), W.LARGE_FROM);

test('the generator output always reads back (every craft, every set)', () => {
  let large = 0;
  for (const c of W.CRAFT_IDS) for (let sk = 0; sk <= 100; sk += 5) for (let slot = 0; slot < 60; slot++) {
    const o = W.offer('who' + slot, c, sk, slot * W.SLOT_MS); if (!o) continue;
    if (o.k === 'l') large++;
    assert.ok(W.read(wrap(W.make(o).wo)), `${c} sk${sk} slot${slot} ${o.k} lost on read`);
  }
  assert.ok(large > 0);
});

test('QA-014: prototype keys and junk never pass or throw', () => {
  const base = W.offer('a', 'smith', 60, 0);
  const keys = ['toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', 'nope', '', null, 7, {}, []];
  for (const k of keys) {
    const o = clone(base); o.c = k;
    assert.equal(W.read(wrap(o)), null, 'craft ' + String(k));
    assert.equal(SF.itemName(wrap(o)), 'Work order (spoilt)');
  }
  for (const c of W.CRAFT_IDS) for (const k of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    const o = { v: 1, c, k: 'l', set: k, q: 5, x: 0, m: null, slot: 1, lines: [{ i: W.SETS[c][Object.keys(W.SETS[c])[0]][0], h: 0 }] };
    assert.equal(W.read(wrap(o)), null, c + ' set ' + k);
    assert.equal(SF.itemName(wrap(o)), 'Work order (spoilt)');
    const s = clone(o); s.k = 's'; s.set = null; s.lines[0].i = k; assert.equal(W.read(wrap(s)), null);
    s.lines[0].i = W.SETS[c][Object.keys(W.SETS[c])[0]][0]; s.m = k; assert.equal(W.read(wrap(s)), null);
  }
  assert.equal(W.offer('a', 'toString', 60, 0), null);
  assert.equal(W.offer('a', 'constructor', 60, 0), null);
});

test('QA-015: a large order below the generator minimum is spoilt; every legal shape reads', () => {
  for (const c of W.CRAFT_IDS) for (const set of Object.keys(W.SETS[c])) {
    const all = W.SETS[c][set].filter((id: string) => SF.RECIPE[id]), need = Math.min(3, W.SETS[c][set].length);
    const mk = (n: number, q = 5) => ({ v: 1, c, k: 'l', set, q, x: 0, m: null, slot: 1, lines: all.slice(0, n).map((i: string) => ({ i, h: 0 })) });
    for (let n = 1; n < need; n++) { const o = mk(n); assert.equal(W.read(wrap(o)), null, `${c}/${set} with ${n} line(s)`); assert.equal(SF.itemName(wrap(o)), 'Work order (spoilt)'); }
    for (let n = need; n <= all.length; n++) assert.ok(W.read(wrap(mk(n))), `${c}/${set} with ${n} line(s) is legal`);
  }
});
