'use strict';
/* whose pet an overhead name says it is (src/nameplate.js relation): your own green, another player's never */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'nameplate.js'), 'utf8').replace(/<\/?script[^>]*>/g, '');
const m = { exports: {} }; vm.runInNewContext(src, { module: m, globalThis: {} }); const NP = m.exports;
test('your pet and summon are green; another player\'s is grey, and red only when it is after you or hears nobody', () => {
  const rel = f => { const r = NP.relation(f); return [r.rel, r.tag]; };
  assert.deepStrictEqual(rel({ kind: 'pet', owned: true }), ['owned', '(tame)']); assert.deepStrictEqual(rel({ kind: 'pet', owned: true, summon: true }), ['owned', '(summoned)']);
  assert.deepStrictEqual(rel({ kind: 'mon', foreign: true }), ['neutral', null], 'a dire wolf at its master\'s heel is no enemy');
  assert.deepStrictEqual(rel({ kind: 'pet', foreign: true, summon: true }), ['neutral', '(summoned)']); assert.deepStrictEqual(rel({ kind: 'pet', foreign: true, summon: true, hostile: true }), ['hostile', '(summoned)']);
  assert.deepStrictEqual(rel({ kind: 'mon', hostile: true }), ['hostile', null]);
});
