// usage: node tests/ambush.test.js Shardfall_v0.45.html — the pure merchant-ambush rules (src/world.js, Living World phase 7 step 1).
// Where the ambush is laid (ambushSpot: nearest the camp, never inside a town's jurisdiction), when a camp raids (raidReady),
// when the party calls it off (raidWithdraw), when the merchant abandons his cart (cargoDrop), how the plunder is shared
// (shareLoot: every item once, dearest first) and the saved raid state (ambushRows: unknown members, duplicates, bad items,
// a lost carrier's goods kept).
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.45.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const src = scripts.find(t => t.includes('SIM.VERSION'));
const m = { exports: {} }; new Function('module', 'globalThis', src)(m, {}); const SIM = m.exports;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const C = SIM.AMB_CFG;

// ---- the ambush point
const road = []; for (let i = 0; i <= 100; i++) road.push([i * 5, i * 2]);   // a straight road from (0,0) to (500,200)
const towns = [{ x: 0, y: 0 }, { x: 500, y: 200 }];
const s1 = SIM.ambushSpot(road, { x: 260, y: 60 }, towns, C);
eq(!!s1 && towns.every(t => Math.hypot(s1.x - t.x, s1.y - t.y) >= C.clear), true, 'the ambush point lies outside every town\'s jurisdiction');
const best = road.filter(p => towns.every(t => Math.hypot(p[0] - t.x, p[1] - t.y) >= C.clear)).reduce((a, p) => Math.hypot(p[0] - 260, p[1] - 60) < Math.hypot(a[0] - 260, a[1] - 60) ? p : a);
eq([s1.x, s1.y], best, 'and is the road point nearest the camp');
const s2 = SIM.ambushSpot(road, { x: 10, y: 0 }, towns, C);
eq(Math.hypot(s2.x, s2.y) >= C.clear && s2.i > 0, true, 'a camp right beside a town still gets a point beyond the jurisdiction');
eq(SIM.ambushSpot([[1, 1], [2, 2]], { x: 0, y: 0 }, [{ x: 0, y: 0 }], C), null, 'a road entirely inside a town has no ambush point');
eq(SIM.ambushSpot([[NaN, 1], null, [200, 0]], { x: 0, y: 0 }, [], C), { x: 200, y: 0, i: 2 }, 'broken road points are skipped');

// ---- when a camp raids
const ready = o => SIM.raidReady(Object.assign({ now: 1000, at: 900, members: 3, cargo: 150, leaving: true, escortNear: true, cleared: false }, o), C);
eq(ready({}).go, true, 'a full cart setting out, raid allowed, enough members: they go');
eq(/escort/.test(ready({}).why) && /no escort/.test(ready({ escortNear: false }).why), true, 'the reason says whether the escort is there');
eq(ready({ at: 1200 }).go, false, 'not before the gap since the last raid has run');
eq(ready({ leaving: false }).go, false, 'no cart setting out: no raid');
eq(ready({ cargo: 0 }).go, false, 'an empty cart is not worth it');
eq(ready({ members: C.minSize - 1 }).go, false, `fewer than ${C.minSize} at the camp: no raid`);
eq(ready({ cleared: true }).go, false, 'a cleared camp sends nobody');

// ---- calling it off
const wd = o => SIM.raidWithdraw(Object.assign({ phase: 'strike', start: 3, alive: 3, fit: 3, waited: 0, merchantDist: 5, merchantSafe: false, plunder: 0, carrying: false }, o), C);
eq(wd({}), null, 'striking, all fit, the merchant close: keep at it');
eq(wd({ alive: 0, fit: 0 }), 'all fallen', 'all fallen');
eq(wd({ phase: 'wait', waited: C.wait + 1 }), 'he never came', 'lying in wait past the time: he never came');
eq(wd({ phase: 'wait', waited: 10 }), null, 'lying in wait, early: keep waiting');
eq(wd({ phase: 'wait', waited: 10, alive: 1, fit: 1 }), 'too many down', 'half the party lost while lying in wait: no ambush, they go home');
eq(wd({ fit: 1 }), 'too many down', 'more than half the party out of the fight: too many down');
eq(wd({ merchantDist: C.reach + 1 }), 'he got away', 'the merchant beyond reach: he got away');
eq(wd({ merchantSafe: true }), 'he got away', 'the merchant on protected ground: he got away');
eq(wd({ merchantDist: C.reach + 1, plunder: 4 }), null, 'the cart dropped on the road: they stay for it even with the merchant gone');
eq(wd({ phase: 'plunder', plunder: 2 }), null, 'plundering with goods left: keep taking');
eq(wd({ phase: 'plunder', plunder: 0, carrying: true }), 'away with the goods', 'all taken: away with the goods');
eq(wd({ phase: 'plunder', plunder: 0, carrying: false }), 'nothing left to take', 'someone else took it all: nothing left to take');
eq(wd({ phase: 'plunder', plunder: 3, fit: 1 }), 'too many down', 'too many down even while plundering');

// ---- the merchant abandons his cart
eq(SIM.cargoDrop(C.drop - .01, 100, 1, C), true, 'badly hurt with a raider on him: he drops the cart');
eq(SIM.cargoDrop(C.drop + .01, 100, 3, C), false, 'still on his feet: he keeps running with it');
eq(SIM.cargoDrop(.1, 0, 2, C), false, 'nothing aboard: nothing to drop');
eq(SIM.cargoDrop(.1, 100, 0, C), false, 'no raider on him (a wolf, a fall): he keeps the cart');

// ---- sharing the plunder
const price = it => ({ ironbar: 30, hatchet: 25, bandage: 2, arrow: 1 })[it.id] || 0;
const items = [{ uid: 1, id: 'arrow', qty: 20 }, { uid: 2, id: 'ironbar', qty: 2 }, { uid: 3, id: 'bandage', qty: 5 }, { uid: 4, id: 'hatchet', qty: 1 }];
const sh = SIM.shareLoot(items, 2, price);
eq(sh.map(a => a.map(i => i.uid)), [[2, 1], [4, 3]], 'dearest stack first (60, 25, 20, 10 gold), round robin over the carriers');
eq(sh.flat().map(i => i.uid).sort(), [1, 2, 3, 4], 'every item exactly once');
eq(SIM.shareLoot(items, 0, price).length, 1, 'never fewer than one share');
eq(items.map(i => i.uid), [1, 2, 3, 4], 'the original list is left alone');

// ---- the saved state
const live = new Set(['mon:bandit:1', 'mon:bandit:2']);
const o = { validMember: id => live.has(id), validItem: it => it.qty > 0 && Number.isFinite(it.uid) };
const sv = { v: SIM.AMB_VERSION, in: 420, stats: { raids: 3, drops: 1, junk: 'x' },
  raid: { phase: 'strike', members: [{ id: 'mon:bandit:1', hx: 10, hy: 20 }, { id: 'mon:bandit:1', hx: 1, hy: 1 }, { id: 'mon:bandit:9', hx: 1, hy: 1 }, { id: 'mon:bandit:2', hx: 'x', hy: 1 }] },
  carry: [{ id: 'mon:bandit:1', items: [{ uid: 5, id: 'ironbar', qty: 2 }, { uid: 5, id: 'ironbar', qty: 2 }, { uid: 6, id: 'cloth', qty: 0 }] }, { id: 'mon:bandit:1', items: [] },
    { id: 'mon:bandit:7', items: [{ uid: 8, id: 'hatchet', qty: 1 }] }, { id: 3, items: [] }] };
const res = SIM.ambushRows(sv, o);
eq(res.inSec, 420, 'the time to the next raid comes back');
eq(res.stats, { raids: 3, drops: 1 }, 'the counters come back; anything not a number is dropped');
eq(res.members, [{ id: 'mon:bandit:1', hx: 10, hy: 20 }], 'only known, unique members with a home come back');
eq(res.carry.find(c => c.id === 'mon:bandit:1').items.map(i => i.uid), [5], 'a carrier keeps its goods; a repeated uid and an empty stack are dropped');
eq(res.carry.find(c => c.id === null).items.map(i => i.uid), [8], 'a carrier no longer in the world: its goods are kept for the camp, never lost or doubled');
eq(Object.entries(res.dropped).sort(), Object.entries({ carrier: 1, duplicate: 2, item: 2, member: 1, number: 1, shape: 1 }), 'everything dropped is counted');
eq(SIM.ambushRows({ v: 99 }, o).members.length + SIM.ambushRows(null, o).carry.length, 0, 'a missing or future block restores nothing');
eq(SIM.ambushRows(undefined, o).inSec, null, 'and leaves the next raid to be rolled');

console.log(fails ? `\n${fails} FAILED` : '\nall ambush rules pass'); process.exit(fails ? 1 : 0);
