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
/* asking the server about a house, as the page does it: hsBack with its queue and its pace, real code; only the socket (owSend) stands in */
function asking(PANEL, HSU) {
  const sent = [], line = name => { const l = housing.split('\n').find(x => x.startsWith(`const ${name} =`) || x.startsWith(`function ${name}(`)); assert.ok(l, name); return l; };
  const c = vm.createContext({ PANEL, HSU: Object.assign({ storeFor: 'S', signFor: 'G', q: [], lastAsk: '', lastOp: 0 }, HSU), SF_HOUSING: { OP_PACE_MS: 1 }, setTimeout, Date, owSend: (t, p) => { sent.push([t, p.op, p.id]); return true; } });
  vm.runInContext([line('hsWait'), fn(housing, 'hsSend'), fn(housing, 'hsPress'), line('hsPump'), fn(housing, 'hsBack')].join('\n'), c); return { sent, back: () => vm.runInContext('hsBack()', c) };
}
test('an open storage or sign window is asked for again once the line is back', () => {
  for (const [panel, op, id] of [['hstore', 'storage', 'S'], ['hsign', 'sign', 'G'], ['char', null]]) {
    const w = asking(panel); w.back(); assert.deepEqual(w.sent, op ? [['house', op, id]] : []);
  }
});
test('that question waits its turn when another house request has just gone out, and is asked once', async () => {
  const w = asking('hstore', { lastOp: Date.now(), lastAsk: JSON.stringify({ op: 'storage', id: 'S' }) }); w.back(); w.back(); assert.deepEqual(w.sent, []);
  await new Promise(r => setTimeout(r, 200)); assert.deepEqual(w.sent, [['house', 'storage', 'S']]);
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
