// usage: node tests/phase7c.test.js Shardfall_v0.85.html — the pure rules of the last Living World phase 7 steps (src/world.js, v0.85):
// NPC recovery (recoverRate, needsCare, tendPick), the market (mktTarget, mktTouch restock and raw materials, prices within bounds,
// buying, selling against the purse, essentials never sold out, deliveries, save rows), road trips (ROADTRIP), bandages inside a
// settled fight (resolveEncounter heal) and dungeon expeditions (expReady, expDepth, expNext, expRows).
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.85.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const src = scripts.find(t => t.includes('SIM.VERSION'));
const m = { exports: {} }; new Function('module', 'globalThis', src)(m, {}); const SIM = m.exports;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const seeded = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- recovery
const R = SIM.REC_CFG;
eq(SIM.recoverRate({ rest: true }) > SIM.recoverRate({}) * 3 && SIM.recoverRate({}) > SIM.recoverRate({ road: true }), true, 'rest heals far faster than work, and work faster than the road');
eq([SIM.recoverRate({ rest: true, fight: true }), SIM.recoverRate({ rest: true, poisoned: true })], [0, 0], 'nobody heals by resting in a fight or while poisoned');
eq(SIM.needsCare({ hp: 40, max: 100 }), 'heal', `below ${R.careAt * 100}% a person goes for care`);
eq(SIM.needsCare({ hp: 60, max: 100 }), null, 'above it, not');
eq(SIM.needsCare({ hp: 80, max: 100, seeking: true }), 'heal', `once seeking, until ${R.fitAt * 100}% (no back and forth on the line)`);
eq(SIM.needsCare({ hp: 95, max: 100, poisoned: true }), 'cure', 'poison sends anyone for a cure');
eq([SIM.needsCare({ hp: 10, max: 100, ghost: true }), SIM.needsCare(null)], [null, null], 'a ghost or nobody needs no care');
const pats = [{ id: 'a', hp: 70, max: 100, d: 1 }, { id: 'b', hp: 30, max: 100, d: 2 }, { id: 'c', hp: 10, max: 100, d: 9 }, { id: 'd', hp: 90, max: 100, d: 1, poisoned: true }, { id: 'e', hp: 5, max: 100, d: 1, fight: true }];
eq(SIM.tendPick(pats, 3).id, 'd', 'a medic treats poison first');
eq(SIM.tendPick(pats.slice(0, 3), 3).id, 'b', 'then the most hurt within reach (not the one out of reach)');
eq(SIM.tendPick([pats[4]], 3), null, 'never someone in a fight');
eq(SIM.tendPick([{ id: 'x', hp: 80, max: 100, d: 1 }], 3), null, `nobody above ${R.tendAt * 100}% is treated`);

// ---- market
const C = SIM.MKT_CFG, sword = { id: 'sword', price: 70, stack: false, input: 'ore' }, band = { id: 'bandage', price: 2, stack: true, ess: true }, hide = { id: 'hide', price: 4, stack: true };
eq([SIM.mktTarget(70, false), SIM.mktTarget(2, true) >= 100, SIM.mktTarget(500, false)], [1, true, 1], 'targets: costly pieces few, cheap stackables many');
const sh = SIM.newShop([sword, band, hide]);
eq(sh.s.sword === SIM.mktTarget(70) && sh.g === C.purse, true, 'a new shop starts at its targets with a full purse');
eq(SIM.mktPrice(sh, sword), 70, 'at its target a good sells at the usual price');
const b1 = SIM.mktBuy(sh, sword, 1, 1000); eq(b1.ok && b1.cost === 70 && sh.s.sword === 0, true, 'buying takes it off the shelf');
eq(SIM.mktBuy(sh, sword, 1, 1000).ok, false, 'a sold-out good cannot be bought');
eq(SIM.mktPrice(sh, sword), Math.round(70 * C.hi), `scarce: the top price (×${C.hi})`);
const bb = SIM.newShop([band]); bb.s.bandage = 0; eq(SIM.mktHave(bb, band) >= C.minStack && SIM.mktBuy(bb, band, 5, 1000).ok, true, 'essentials never run out (emergency stock)');
eq(SIM.mktPrice(bb, band), Math.round(2 * C.hi), 'emergency stock sells at the top price');
const glut = SIM.newShop([hide]); glut.s.hide = SIM.mktTarget(4, true) * 3; eq(SIM.mktPrice(glut, hide) <= Math.ceil(4 * C.lo) && SIM.mktSellMul(glut, hide) === C.sellLo, true, 'a glut: cheaper to buy, and the keeper pays the least');
const poor = SIM.newShop([hide]); poor.g = 10; const sl = SIM.mktSell(poor, hide, 20, 2); eq([sl.ok, sl.qty, poor.g], [true, 5, 0], 'selling is limited by the keeper\'s purse');
eq(SIM.mktSell(poor, hide, 1, 2).ok, false, 'an empty purse buys nothing');
const rich = SIM.newShop([sword]); rich.g = C.purseCap - 5; SIM.mktBuy(rich, sword, 1, 999); eq(rich.g, C.purseCap, 'the purse never grows past its cap (no gold printed)');
// restock and raw materials
const smith = SIM.newShop([sword]); smith.s.sword = 0; smith.t = 0; const stores = { ore: 100 };
let r = SIM.mktTouch(smith, [sword], 300 * 4, 300, stores); eq(smith.s.sword === 1 && stores.ore < 100 && r.used.ore > 0, true, 'four game hours restock a sold-out sword from the town\'s ore (stores drawn on)');
const idle = SIM.newShop([sword]); idle.s.sword = 0; idle.t = 0; const none = { ore: 0 }; SIM.mktTouch(idle, [sword], 300 * 4, 300, none); eq(idle.s.sword > 0 && idle.s.sword < .5, true, 'with no ore in the stores only a trickle');
const hs = SIM.newShop([hide]); hs.s.hide = 200; hs.t = 0; SIM.mktTouch(hs, [hide], 300 * 2, 300, null); eq(hs.s.hide < 200 && hs.s.hide > SIM.mktTarget(4, true), true, 'stock above its target is sold off slowly');
const pz = SIM.newShop([hide]); pz.g = 0; pz.t = 0; SIM.mktTouch(pz, [hide], 300 * 10, 300, null); eq(pz.g, C.purse, 'the purse refills to its baseline, not beyond');
const back = SIM.newShop([hide]); back.t = 1000; SIM.mktTouch(back, [hide], 10, 300, null); eq(back.t, 10, 'time running backwards (a new session) only resets the clock');
eq(SIM.mktDeliver(SIM.newShop([sword]), sword, 9), 1, 'a delivery stocks up to twice the target, no more');
const rows = SIM.mktRows({ k1: sh, bad: null }, id => id !== 'hide'); eq(rows.length === 1 && rows[0].k === 'k1' && rows[0].s.hide === undefined, true, 'save rows: one per shop, unknown items left out');
const ld = SIM.mktLoad(rows.concat([{ k: 'x', s: { sword: -4, bandage: 'q' } }, { nope: 1 }]), null); eq([Object.keys(ld.shops).length, ld.dropped, ld.shops.k1.s.sword], [2, 3, 0], 'loading drops bad rows and counts, keeps the good');
eq(SIM.mktLoad(undefined).dropped, 0, 'an older save without the market loads (every shop starts full)');

// ---- road trips
eq([SIM.ROADTRIP.lizardman.kind, SIM.ROADTRIP.bandit.kind, SIM.ROADTRIP.orc.kind], ['patrol', 'lurk', 'patrol'], 'lizardmen patrol the road, bandits lie in wait beside it, orcs as before');
eq(['harpy', 'troll', 'ettin', 'giant_spider'].every(k => SIM.ROADTRIP_KEEP[k] && !SIM.ROADTRIP[k]), true, 'harpies, trolls, ettins and spiders keep their ground');

// ---- a settled fight with bandages
const fight = (heal, seed) => SIM.resolveEncounter([{ id: 'a', side: 'a', hp: 60, max: 60, atk: 70, def: 60, dmg: [6, 10], every: 2.5, heal }, { id: 'm', side: 'b', hp: 120, max: 120, atk: 60, def: 50, dmg: [6, 11], every: 2 }], { rng: seeded(seed), hit: (a, d) => .5 + (a - d) / 200 });
let wNo = 0, wYes = 0, used = 0; for (let s = 1; s <= 60; s++) { if (fight(null, s).winner === 'a') wNo++; const f = fight({ amt: [10, 20], every: 8, uses: 5, at: .7 }, s); if (f.winner === 'a') wYes++; used = Math.max(used, f.rows[0].used); }
eq(wYes > wNo && used > 0 && used <= 5, true, `bandages between blows win more fights (${wYes} v ${wNo} of 60) and are counted (at most the 5 carried)`);
eq(fight(null, 3).rows[0].used, 0, 'a row with nothing to heal with uses nothing');

// ---- expeditions
const X = SIM.EXP_CFG, fit = { power: 72, hpF: 1, inTown: true, ghost: false, crim: false, mode: 'town' };
eq(SIM.expReady({ a: fit, b: fit, dungeon: { levels: 3, busy: false, restUntil: 0 }, now: 10 }), { ok: true, deep: 2 }, 'two fit 72-skill adventurers in town may go, two levels deep');
eq(SIM.expReady({ a: fit, b: Object.assign({}, fit, { hpF: .5 }), dungeon: { levels: 3 }, now: 0 }).ok, false, 'not while one is still hurt');
eq(SIM.expReady({ a: fit, b: Object.assign({}, fit, { crim: true }), dungeon: { levels: 3 }, now: 0 }).ok, false, 'never with an outlaw');
eq(SIM.expReady({ a: fit, b: fit, dungeon: { levels: 3, busy: true }, now: 0 }).why, 'another party is inside', 'one party per dungeon');
eq(SIM.expReady({ a: fit, b: fit, dungeon: { levels: 3, restUntil: 100 }, now: 50 }).why, 'the dungeon was visited lately', 'the dungeon rests between expeditions');
eq(SIM.expReady({ a: fit, b: Object.assign({}, fit, { power: 40 }), dungeon: { levels: 3 }, now: 0 }).ok, false, 'the weaker of the two decides: too weak, no trip');
eq([SIM.expDepth(90, 3), SIM.expDepth(60, [{ power: 50 }, { power: 70 }]), SIM.expDepth(10, 2)], [3, 1, 0], 'depth by skill, with per-level needs from the registry');
const mem = (o) => Object.assign({ hpF: 1, bandages: 10, draughts: 2, reagents: 10, caster: false, archer: false, arrows: 0, ghost: false }, o);
const base = { members: [mem(), mem()], level: 1, deep: 2, kills: 0, levelKills: 0, haul: 0, t: 10, levelT: 10 };
eq(SIM.expNext(base).act, 'stay', 'fresh on level 1: explore it');
eq(SIM.expNext(Object.assign({}, base, { levelKills: X.levelKills, kills: X.levelKills })).act, 'deeper', `after ${X.levelKills} kills on a level, down a level`);
eq(SIM.expNext(Object.assign({}, base, { level: 2, cleared: true })).act, 'retreat', 'as deep as they dare and nothing left: home');
eq(SIM.expNext(Object.assign({}, base, { members: [mem({ hpF: .3, draughts: 0 }), mem()] })).why, 'one of us is badly hurt', 'one badly hurt with no draught: retreat');
eq(SIM.expNext(Object.assign({}, base, { members: [mem({ hpF: .3 }), mem()] })).act, 'stay', 'badly hurt but with a draught to drink: not yet');
eq(SIM.expNext(Object.assign({}, base, { members: [mem({ bandages: 1 }), mem()] })).why, 'supplies running low', 'out of bandages: retreat');
eq(SIM.expNext(Object.assign({}, base, { members: [mem({ ghost: true }), mem()] })).why, 'one of us fell', 'a partner dead: retreat');
eq(SIM.expNext(Object.assign({}, base, { kills: X.kills })).why, 'enough for one trip', `at most ${X.kills} kills a trip (the world is not stripped)`);
eq(SIM.expNext(Object.assign({}, base, { t: X.time })).why, 'time to head back', 'the time limit');
eq(SIM.expRows({ bell: { restUntil: 99.6, trips: 2, kills: 7 }, x: {} }), [{ k: 'bell', restUntil: 100, trips: 2, kills: 7 }], 'save rows for the dungeons\' rest timers');
eq(['ExpeditionStarted', 'ExpeditionEnded'].every(t => SIM.EVENT_TYPES.includes(t)), true, 'expedition event types are registered');

console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
