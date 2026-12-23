'use strict';
/* What the page does with work, trades and windows that were open when the line dropped (src/online.js, src/housing-ui.js).
   The housing functions run for real, out of their file, with small stand-ins for the page around them. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), online = read('online.js'), housing = read('housing-ui.js');
const fn = (src, name) => { const at = src.indexOf(`\nfunction ${name}(`); assert.ok(at >= 0, name); return src.slice(at, src.indexOf('\n}', at) + 2); };
function deeds(HSU, items) {
  const said = [], c = vm.createContext({ HSU, P: { pack: { items } }, said, log: s => said.push(s), hsBarRender() { }, hsStop() { HSU.on = false; HSU.deed = null; HSU.placing = false; } });
  vm.runInContext(fn(housing, 'hsDeedTrack'), c); return { said, track: back => vm.runInContext(`hsDeedTrack(${back})`, c) };
}
test('the deed being placed is followed by its server id when the bag is sent again', () => {
  const HSU = { on: true, placing: true, deed: { sid: 'd1' } }, now = { sid: 'd1' }, d = deeds(HSU, [{ sid: 'x' }, now]);
  d.track(false); assert.strictEqual(HSU.deed, now); assert.equal(HSU.placing, true, 'still waiting for the answer');
  d.track(true); assert.equal(HSU.placing, false, 'after a dropped line the deed is still here: Place works again'); assert.equal(HSU.on, true);
});
test('after a dropped line a deed that is gone means the house was built, or the deed left the bag', () => {
  for (const placing of [true, false]) {
    const HSU = { on: true, placing, deed: { sid: 'd1' } }, d = deeds(HSU, []);
    d.track(false); assert.equal(HSU.on, true, 'an ordinary bag update decides nothing');
    d.track(true); assert.equal(HSU.on, false); assert.match(d.said[0], placing ? /Your house stands/ : /no longer in your backpack/);
  }
});
test('an open storage or sign window is asked for again once the line is back', () => {
  for (const [panel, op, id] of [['hstore', 'storage', 'S'], ['hsign', 'sign', 'G'], ['char', null]]) {
    const sent = [], c = vm.createContext({ PANEL: panel, HSU: { storeFor: 'S', signFor: 'G' }, SF_HOUSING: { OP_PACE_MS: 1 }, setTimeout, hsSend: (t, p) => { sent.push([t, p.op, p.id]); return true; } });
    vm.runInContext(fn(housing, 'hsBack') + ';hsBack()', c); assert.deepEqual(sent, op ? [['house', op, id]] : []);
  }
});
test('a resumed connection closes the dead trade and any work the server has dropped', () => {
  const r = fn(online, 'owResume'); assert.match(r, /trade was cancelled\. Nothing changed hands/); assert.match(r, /OW_TASK_STOP/); assert.match(r, /invBack = true/);
  assert.match(fn(online, 'owInventory'), /hsDeedTrack\(ONW\.invBack\)/);
});
test('dying closes the window of the body or the person being dealt with', () => {
  const l = online.split('\n').find(x => x.includes("the dead loot and deal with nobody")); assert.ok(l); assert.match(l, /if \(me\).*closePanel\(\)/);
});
test('others hear a wall rise, a step away and a chest spell, not only the caster', () => {
  assert.match(fn(online, 'owFieldEvent'), /if \(sp && p\.segs\[0\] && Math\.hypot\([^\n]*< 24\) try \{ spellSnd\(sp/);
  assert.match(online, /if \(a !== P\) try \{ sndAt\('magic\.blink'/); assert.match(online, /try \{ if \(sp\) spellSnd\(sp, at\); \} catch \(e\) \{ \} if \(a !== P\) return;/);
});
