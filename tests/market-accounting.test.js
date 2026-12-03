// usage: node tests/market-accounting.test.js Shardfall_v0.107.html — SF-QA-001 and SF-QA-002 (section 7) (QA report docs/qa/CONSOLIDATED_QA_V0106_2026-12-02.md):
// a shop's restock draws on the town's stores by what it actually makes, whatever the cadence it is brought up to date at
// (the 20 s market tick, a player looking at the shop, one catch-up after hours away, a save and reload in between).
// Before the fix one sword (price 64, 2 ore apiece) cost 60 ore when touched every 20 s, 2 ore in one touch, and 24 ore in one
// catch-up of a whole day (the planned output was paid for before it was clamped to the shelf).
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.107.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const src = scripts.find(t => t.includes('SIM.VERSION'));
const m = { exports: {} }; new Function('module', 'globalThis', src)(m, {}); const SIM = m.exports;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', msg); };
const near = (a, b, tol, msg) => { const ok = Math.abs(a - b) <= tol; if (!ok) { fails++; console.log('FAIL', msg, a, 'vs', b, '(tolerance ' + tol + ')'); } else console.log('ok  ', msg, '(' + +a.toFixed(3) + ' vs ' + +b.toFixed(3) + ')'); };

const HOUR = 300;
const sword = { id: 'sword', price: 64, stack: false, input: 'ore', ess: false };      // target 1, 2 ore apiece (ceil(64/8)/4)
const plate = { id: 'platemail', price: 300, stack: false, input: 'ore', ess: false };  // target 1, ~10 ore apiece
const arrow = { id: 'arrow', price: 2, stack: true, input: 'pine', ess: true };         // target 120, a quarter log apiece
const hide = { id: 'hide', price: 4, stack: true, input: null, ess: false };

/* run one shop from t0 to t1, touching at every `step` seconds (step 0: only at the end); returns made goods and drawn stores */
function run(items, start, stores, t1, step, opts) {
  opts = opts || {}; let shop = SIM.newShop(items); for (const id in start) shop.s[id] = start[id]; shop.t = 0;
  const st0 = Object.assign({}, stores), s0 = Object.assign({}, shop.s), times = [];
  if (step) for (let t = step; t < t1; t += step) times.push(t); times.push(t1);
  for (const t of times) {
    SIM.mktTouch(shop, items, t, HOUR, stores);
    for (const k in stores) if (!(stores[k] >= 0)) throw new Error('stores went negative: ' + k + '=' + stores[k]);
    if (opts.reload && t % opts.reload === 0) { const rows = SIM.mktRows({ k: shop }); shop = SIM.mktLoad(JSON.parse(JSON.stringify(rows))).shops.k; }
  }
  const made = {}, drawn = {}; for (const it of items) made[it.id] = shop.s[it.id] - s0[it.id]; for (const k in st0) drawn[k] = st0[k] - stores[k];
  return { shop, made, drawn };
}

// ---- 1. the same restock costs the same whatever the cadence (the reproduction from the report)
const cad = [['every 20 s (the market tick)', 20], ['every 30 s', 30], ['every 300 s', 300], ['one catch-up', 0], ['every second (a player looking)', 1]];
for (const T of [300, 1200]) {
  const ref = run([sword], { sword: 0 }, { ore: 100 }, T, 0);
  for (const [name, step] of cad) {
    const r = run([sword], { sword: 0 }, { ore: 100 }, T, step);
    near(r.made.sword, ref.made.sword, 0.01, `sword over ${T} s, ${name}: the same output`);
    near(r.drawn.ore, ref.made.sword * 2, 1, `sword over ${T} s, ${name}: ore drawn matches what was made (2 apiece)`);
  }
}
const one = run([sword], { sword: 0 }, { ore: 100 }, 1200, 20);
eq([+one.made.sword.toFixed(3), one.drawn.ore], [1, 2], 'the reported case: one sword restocked over 1200 s at 20 s ticks draws 2 ore, not 60');
for (const [name, step] of cad) {
  const r = run([arrow], { arrow: 0 }, { pine: 500 }, 1200, step);
  near(r.drawn.pine, r.made.arrow / 4, 1, `arrows over 1200 s, ${name}: logs drawn match arrows made (a quarter each)`);
}
const mix = cad.map(([, step]) => run([sword, plate, arrow, hide], { sword: 0, platemail: 0, arrow: 0, hide: 0 }, { ore: 200, pine: 200 }, 900, step));
for (let i = 1; i < mix.length; i++) { near(mix[i].drawn.ore, mix[0].drawn.ore, 1, `a whole smithy (${cad[i][0]}): the same ore as one catch-up`); near(mix[i].drawn.pine, mix[0].drawn.pine, 1, `a whole smithy (${cad[i][0]}): the same logs as one catch-up`); }

// ---- 2. the shelf caps what is made and so what is paid for
const day = run([sword], { sword: 0 }, { ore: 100 }, HOUR * 48, 0);
eq([+day.made.sword.toFixed(3), day.drawn.ore], [1, 2], 'a whole day away: one sword on a one-sword shelf costs 2 ore, not 24');
const full = run([sword], { sword: 1 }, { ore: 100 }, HOUR * 10, 20);
eq(full.drawn.ore, 0, 'a full shelf draws nothing');
const part = run([plate], { platemail: 0.5 }, { ore: 100 }, HOUR * 48, 0);
near(part.drawn.ore, 0.5 * 10, 1, 'half a suit short: about half a suit of ore (not the 48-hour plan)');

// ---- 3. stores never overdrawn; nothing made from ore that is not there
const dry = run([sword], { sword: 0 }, { ore: 0 }, 1200, 20);
eq(dry.drawn.ore, 0, 'no ore: none drawn');
near(dry.made.sword, 1 * SIM.MKT_CFG.restock * 4 * SIM.MKT_CFG.trickle, 0.01, 'no ore: only the trickle from afar (kept)');
const PER_PLATE = Math.ceil(300 / 8) / SIM.MKT_CFG.perInput, trick8 = 1 * SIM.MKT_CFG.restock * 8 * SIM.MKT_CFG.trickle;
const frac = run([plate], { platemail: 0 }, { ore: 1.5 }, HOUR * 8, 20);
eq(frac.drawn.ore <= 1.5 + 1e-9, true, 'a fractional store (1.5 ore) is never overdrawn');
eq(frac.shop.s.platemail <= 1.5 / PER_PLATE + trick8 + 1e-9, true, 'and makes no more armour than the ore pays for (plus the trickle)');
const frac2 = run([sword], { sword: 0 }, { ore: 1.5 }, HOUR * 8, 0);
eq(frac2.drawn.ore <= 1.5, true, 'one catch-up on 1.5 ore draws at most 1.5');

// ---- 4. two shops on one store: together they never draw more than it holds, nor make more than they paid for
{ const stores = { ore: 3 }, a = SIM.newShop([sword]), b = SIM.newShop([sword]); a.s.sword = b.s.sword = 0; a.t = b.t = 0;
  for (let t = 20; t <= HOUR * 8; t += 20) { SIM.mktTouch(a, [sword], t, HOUR, stores); SIM.mktTouch(b, [sword], t + 7 > HOUR * 8 ? t : t + 7, HOUR, stores); }
  const drawn = 3 - stores.ore;
  eq(stores.ore >= 0 && drawn <= 3, true, 'two smiths share three ore: never overdrawn');
  const tr = 2 * 1 * SIM.MKT_CFG.restock * 8 * SIM.MKT_CFG.trickle, tot = a.s.sword + b.s.sword;
  eq(drawn, 3, 'all three ore are drawn');
  eq(tot >= 1.5 - 1e-9 && tot <= 1.5 + tr + 1e-9, true, 'three ore make one and a half swords between them, plus no more than the trickle (' + tot.toFixed(3) + ')'); }
// ---- 5. save and reload in the middle of a fraction gives the same result as no reload; older rows load
const plain = run([sword, arrow], { sword: 0, arrow: 0 }, { ore: 100, pine: 100 }, 1200, 20);
const saved = run([sword, arrow], { sword: 0, arrow: 0 }, { ore: 100, pine: 100 }, 1200, 20, { reload: 100 });
near(saved.drawn.ore, plain.drawn.ore, 1, 'save and reload every 100 s: the same ore');
near(saved.drawn.pine, plain.drawn.pine, 1, 'save and reload every 100 s: the same logs');
near(saved.made.sword, plain.made.sword, 0.02, 'save and reload every 100 s: the same swords');
const old = SIM.mktLoad([{ k: 'old', t: 0, g: 600, s: { sword: 0 } }]).shops.old;
const so = { ore: 10 }; SIM.mktTouch(old, [sword], 1200, HOUR, so);
eq([+old.s.sword.toFixed(3), 10 - so.ore], [1, 2], 'a row saved before the fix (no remainder) loads and restocks normally');
eq(SIM.mktLoad([{ k: 'x', t: 0, g: 1, s: {}, m: { ore: 'q', pine: -3, fish: 0.5 } }]).shops.x.m || {}, { fish: 0.5 }, 'a bad remainder is dropped, a good one kept');

// ---- 6. essentials keep their emergency stock (unchanged)
{ const sh = SIM.newShop([arrow]); sh.s.arrow = 0; sh.t = 0; const st = { pine: 0 }; SIM.mktTouch(sh, [arrow], 20, HOUR, st);
  eq(SIM.mktHave(sh, arrow) >= SIM.MKT_CFG.minStack && SIM.mktBuy(sh, arrow, 5, 1000).ok && st.pine === 0, true, 'arrows with no logs: emergency stock still sells, no logs drawn'); }

// ---- 7. SF-QA-002: an NPC's order is one transaction: units sold = shelf drop + emergency stock, cost = the sum of each unit's
//         price = what the purse takes (below its cap); never more than the shelf holds or the gold covers; nothing changes on 0
if (SIM.mktBuyUpTo) {
  const ar = { id: 'arrow', price: 1, stack: true, ess: true }, dr = { id: 'draught', price: 25, stack: true, ess: true }, sw = { id: 'sword', price: 64, stack: false, ess: false };
  const unit = (it, n) => SIM.mktPrice({ s: { [it.id]: Math.max(0, n) } }, it);
  { const sh = { t: 0, g: 0, s: { arrow: 2 } }, r = SIM.mktBuyUpTo(sh, ar, 80, 1000); let c = 0; for (let i = 0; i < 10; i++) c += unit(ar, 2 - i);
    eq([r.qty, r.emergency, r.cost, sh.g, sh.s.arrow], [10, 8, c, c, 0], 'the report case: an order of 80 from a shelf of 2 (floor 10) sells 10 (2 + 8 emergency) for the sum of their prices'); }
  { const sh = { t: 0, g: 0, s: { draught: 10 } }, r = SIM.mktBuyUpTo(sh, dr, 2, 1000);
    eq([r.qty, r.cost, sh.g], [2, unit(dr, 10) + unit(dr, 9), unit(dr, 10) + unit(dr, 9)], 'rising price: each unit at its own price (' + unit(dr, 10) + ' then ' + unit(dr, 9) + ')'); }
  { const sh = { t: 0, g: 0, s: { arrow: 2 } }, r = SIM.mktBuyUpTo(sh, ar, 80, 10);
    eq([r.qty, r.cost, sh.g], [6, 10, 10], 'gold limit: 10 gold buys 1 + 1 + 4 × 2'); }
  { const sh = { t: 0, g: 7, s: { sword: 0 } }, r = SIM.mktBuyUpTo(sh, sw, 3, 1000);
    eq([r.qty, r.cost, sh.g, sh.s.sword], [0, 0, 7, 0], 'an empty shelf of a non-essential: nothing sold, nothing changed'); }
  { const sh = { t: 0, g: 7, s: { draught: 10 } }, r = SIM.mktBuyUpTo(sh, dr, 2, 10);
    eq([r.qty, r.cost, sh.g, sh.s.draught], [0, 0, 7, 10], 'cannot afford one: nothing sold, nothing changed'); }
  { const sh = { t: 0, g: SIM.MKT_CFG.purseCap - 3, s: { arrow: 2 } }, r = SIM.mktBuyUpTo(sh, ar, 10);
    eq([r.qty, sh.g], [10, SIM.MKT_CFG.purseCap], 'no gold limit; the purse stops at its cap (the rest is the documented sink)'); }
  { const sh = { t: 0, g: 0, s: { arrow: 30 } }, a = SIM.mktBuyUpTo(sh, ar, 5, 100), b = SIM.mktBuyUpTo(sh, ar, 5, 100);
    eq([a.qty + b.qty, a.cost + b.cost, sh.g, sh.s.arrow], [10, a.cost + b.cost, a.cost + b.cost, 20], 'two orders in a row: stock and gold conserved across both'); }
  { const sh = { t: 0, g: 0, s: { arrow: 7 } }; SIM.mktBuyUpTo(sh, ar, 3, 100); const back = SIM.mktLoad(JSON.parse(JSON.stringify(SIM.mktRows({ k: sh })))).shops.k;
    eq([back.s.arrow, back.g], [4, sh.g], 'saved and reloaded after an order: the shelf and purse it left'); }
} else { fails++; console.log('FAIL SIM.mktBuyUpTo is missing (SF-QA-002)'); }

console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
