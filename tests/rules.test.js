// usage: node tests/rules.test.js Shardfall_v0.16.html  — runs the pure rules module (the <script> that defines SF) with no browser
const fs = require('fs'); const html = fs.readFileSync(process.argv[2] || 'Shardfall_v0.16.html', 'utf8');
const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(t => t.includes('SF.METALS'));
const m = { exports: {} }; new Function('module', 'globalThis', src)(m, {}); const SF = m.exports;
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', msg, a, '!=', b); } else console.log('ok  ', msg); };
const near = (a, b, msg) => eq(Math.abs(a - b) < 1e-9, true, msg + ` (${a} ≈ ${b})`);
const seq = arr => { let i = 0; return () => arr[i++ % arr.length]; };
const ch = (skills) => { const c = { id: 'p1', name: 'Tess', skills: SF.newSkills(), pack: SF.newContainer('pack') }; for (const k in skills) c.skills[k].v = skills[k] * 10; return c; };
const cap = { slots: 45, kg: 999 };
// worked smith roll §4
let c = ch({ blacksmithy: 80 }); SF.addItem(c.pack, SF.newItem('ingot_copper', 3)); SF.addItem(c.pack, SF.newItem('strap', 1));
let p = SF.craftPlan(c, c.pack, SF.RECIPE.sword, 'copper');
eq([p.effMin, p.diff], [50, 65], 'copper sword effMin/diff'); near(p.chance, .7375, 'copper sword success'); near(p.exc, .20, 'exceptional conditional'); near(p.perExc, .1475, 'per-attempt exceptional');
let r = SF.craftAttempt(c, c.pack, p, seq([.1, .9]), cap, {}); eq([r.success, r.exceptional, r.items[0].omax, r.items[0].maxc, r.items[0].material, r.items[0].maker], [true, false, 110, 110, 'copper', undefined], 'normal copper sword 110/110');
eq(SF.itemName(r.items[0]), 'Copper longsword', 'display name');
c = ch({ blacksmithy: 80 }); SF.addItem(c.pack, SF.newItem('ingot_copper', 3)); SF.addItem(c.pack, SF.newItem('strap', 1)); p = SF.craftPlan(c, c.pack, SF.RECIPE.sword, 'copper');
r = SF.craftAttempt(c, c.pack, p, seq([.1, .1]), cap, { mark: true }); eq([r.exceptional, r.items[0].omax, r.items[0].maker], [true, 121, undefined], 'exceptional 121/121, mark hidden at 80');
c = ch({ blacksmithy: 80 }); SF.addItem(c.pack, SF.newItem('ingot_copper', 3)); SF.addItem(c.pack, SF.newItem('strap', 1)); p = SF.craftPlan(c, c.pack, SF.RECIPE.sword, 'copper');
r = SF.craftAttempt(c, c.pack, p, seq([.9]), cap, {}); eq([r.success, SF.count(c.pack, 'ingot_copper'), SF.count(c.pack, 'strap')], [false, 2, 0], 'failure costs 1 copper + 1 strap');
c = ch({ blacksmithy: 80 }); SF.addItem(c.pack, SF.newItem('ingot_copper', 2)); SF.addItem(c.pack, SF.newItem('ingot_golden', 1)); SF.addItem(c.pack, SF.newItem('strap', 1));
p = SF.craftPlan(c, c.pack, SF.RECIPE.sword, 'copper'); eq(p.ok, false, '2 copper + 1 golden cannot make a copper sword');
eq(SF.count(c.pack, 'ironbar'), 0, 'ironbar count ignores coloured ingots');
// S6 odds
c = ch({ blacksmithy: 100 }); const gb = { id: 'gb', out: 'sword', qty: 1, skill: 'blacksmithy', min: 95, prim: 'metal', defMat: 'iron', lines: [{ form: 'ingot', qty: 8 }] };
p = SF.craftPlan(c, c.pack, gb, 'valorite'); near(p.chance, .55, 'S6 success 55%'); near(p.exc, .15, 'S6 exceptional 15%'); near(p.perExc, .0825, 'S6 8.25% per attempt');
// iron compatibility
c = ch({ blacksmithy: 30 }); SF.addItem(c.pack, SF.newItem('ironbar', 3)); SF.addItem(c.pack, SF.newItem('strap', 1)); p = SF.craftPlan(c, c.pack, SF.RECIPE.sword);
eq([p.mat, p.diff, p.lines.map(l => l.id + ':' + l.qty)], ['iron', 35, ['ironbar:3', 'strap:1']], 'iron sword keeps authored diff and costs');
r = SF.craftAttempt(c, c.pack, p, seq([0]), cap, {}); eq([SF.count(c.pack, 'ironbar'), SF.count(c.pack, 'strap'), r.items[0].omax], [0, 0, 100], 'iron sword consumes 3 bars + strap');
// rivets and hinges
c = ch({ blacksmithy: 0 }); SF.addItem(c.pack, SF.newItem('ironbar', 2)); p = SF.craftPlan(c, c.pack, SF.RECIPE.rivets);
eq([p.diff, p.ok], [15, true], 'rivets at Blacksmithy 0'); near(p.chance, .3625, 'rivet chance at 0');
r = SF.craftAttempt(c, c.pack, p, seq([0]), cap, {}); eq([SF.countMat(c.pack, 'rivet', 'iron'), r.items[0].material], [8, 'iron'], '8 iron rivets');
c.skills.blacksmithy.v = 100; p = SF.craftPlan(c, c.pack, SF.RECIPE.hinges, 'iron'); r = SF.craftAttempt(c, c.pack, p, seq([0]), cap, {}); eq([SF.countMat(c.pack, 'rivet', 'iron'), SF.countMat(c.pack, 'hinge', 'iron')], [4, 2], 'hinges take 4 matching rivets');
SF.addItem(c.pack, SF.newItem('rivet', 4, { material: 'copper' })); eq(c.pack.items.filter(i => i.id === 'rivet').length, 2, 'copper rivets stack apart from iron');
// rivets lying in a cache or a purse carry no metal: they are iron, lie in the iron heap and go into every recipe (hunt 2027-01-01)
c = ch({ blacksmithy: 10 }); SF.addItem(c.pack, SF.newItem('rivet', 3)); SF.addItem(c.pack, SF.newItem('rivet', 1, { material: 'iron' })); SF.addItem(c.pack, SF.newItem('ironbar', 2)); eq([c.pack.items.filter(i => i.id === 'rivet').length, SF.countMat(c.pack, 'rivet', 'iron'), SF.countMat(c.pack, 'rivet', 'copper'), SF.itemName(c.pack.items[0])], [1, 4, 0, 'Iron rivet'], 'loose rivets are iron');
p = SF.craftPlan(c, c.pack, SF.RECIPE.hinges, 'iron'); eq(p.ok, true, 'and make a hinge pair'); r = SF.craftAttempt(c, c.pack, p, seq([0]), cap, {}); eq([SF.countMat(c.pack, 'rivet', 'iron'), SF.countMat(c.pack, 'hinge', 'iron')], [0, 2], 'and are used up');
// smelting gates
c = ch({ mining: 64.9 }); p = SF.craftPlan(c, c.pack, SF.RECIPE.smelt_dull_copper); eq(p.ok, false, '64.9 cannot smelt dull copper');
eq([SF.strokeMaterial('mining', 'dull_copper', 64.9, () => 0), SF.strokeMaterial('mining', 'dull_copper', 65, () => 0)], ['iron', 'dull_copper'], '65.0 Mining gate for Dull Copper');
eq([SF.strokeMaterial('mining', 'copper', 74.9, () => 0), SF.strokeMaterial('mining', 'copper', 75, () => 0)], ['iron', 'copper'], '75.0 for Copper');
eq([SF.strokeMaterial('mining', 'valorite', 98.9, () => 0), SF.strokeMaterial('mining', 'valorite', 99, () => 0)], ['iron', 'valorite'], '99.0 for Valorite');
eq([SF.strokeMaterial('lumberjacking', 'frostwood', 99.9, () => 0), SF.strokeMaterial('lumberjacking', 'frostwood', 100, () => 0)], ['pine', 'frostwood'], '100.0 for GM woods');
// repair
const it = { id: 'sword', qty: 1, cond: 32, maxc: 100 }; SF.repair(it); eq([it.cond, it.maxc], [97, 97], 'repair 32/100 → 97/97');
const ex = { id: 'sword', qty: 1, cond: 32, maxc: 121, omax: 121 }; SF.repair(ex); eq([ex.cond, ex.maxc], [117, 117], 'exceptional 32/121 → 117/117');
eq(SF.repairPlan({ id: 'sword', qty: 1, cond: 10, maxc: 42 }).ok, false, 'reject 42 → 39 under 40');
eq(SF.repairPlan({ id: 'sword', qty: 1, cond: 97, maxc: 97 }).ok, false, 'reject full condition');
// capacity
c = ch({ blacksmithy: 50 }); SF.addItem(c.pack, SF.newItem('ironbar', 1)); p = SF.craftPlan(c, c.pack, SF.RECIPE.rivets);
r = SF.craftAttempt(c, c.pack, p, seq([.99]), { slots: 45, kg: .7 }, {}); eq([r.ok, r.free, SF.count(c.pack, 'ironbar')], [false, true, 1], 'insufficient post-exchange capacity costs nothing');
// tool uses
c = ch({}); SF.addItem(c.pack, SF.newItem('pickaxe', 1)); const pk = SF.findTool(c.pack, 'pickaxe'); for (let i = 0; i < 99; i++) SF.spendTool(c.pack, pk); eq([pk.uses, SF.count(c.pack, 'pickaxe')], [1, 1], '99 uses spent'); SF.spendTool(c.pack, pk); eq(SF.count(c.pack, 'pickaxe'), 0, 'tool breaks at 0');
// mass multiplier
eq(+SF.itemKg({ id: 'sword', qty: 1, kgMul: .8 }).toFixed(2), 2, 'golden sword is 0.8 × mass');
// v0.61.3: one sale price for the Sell tab and the payout; a worn work tool is worth its remaining uses
{ const fresh = SF.newItem('pickaxe', 1), worn = Object.assign(SF.newItem('pickaxe', 1), { uses: 1 }), half = Object.assign(SF.newItem('pickaxe', 1), { uses: 50 });
  eq(SF.sellPrice(fresh), Math.max(1, Math.floor(SF.PRICES.pickaxe * .4)), 'a fresh pickaxe sells for 40% of its price');
  eq(SF.sellPrice(half), Math.max(1, Math.floor(SF.PRICES.pickaxe * .4 * .5)), 'a pickaxe with half its uses sells for half that');
  eq(SF.sellPrice(worn), 1, 'a pickaxe with 1 of 100 uses sells for 1 gold, never less');
  eq(SF.sellPrice(SF.newItem('ironbar', 5)), Math.floor(SF.PRICES.ironbar * .4), 'a stack is priced per unit, wear does not apply'); }
// Hollowdeep ore (v0.83): every table is a whole 100, uses real metals, and gets better with depth and above the surface tiers
{ const D = SF.DUNGEON_ORE, rk = SF.oreRank;
  for (const z of ['hd1', 'hd2', 'hd3']) eq([Object.values(D[z].ore).reduce((a, b) => a + b, 0), Object.keys(D[z].ore).every(k => SF.METAL[k])], [100, true], z + ' ore table sums to 100 and names real metals');
  eq(rk(D.hd1.ore) < rk(D.hd2.ore) && rk(D.hd2.ore) < rk(D.hd3.ore), true, `better ore deeper: mean metal rank ${rk(D.hd1.ore).toFixed(2)} < ${rk(D.hd2.ore).toFixed(2)} < ${rk(D.hd3.ore).toFixed(2)}`);
  eq(rk(D.hd1.ore) > rk(SF.REGIONS[2].ore) && rk(D.hd3.ore) > rk(SF.REGIONS[3].ore), true, 'level 1 beats the G2 frontier table, level 3 beats G3 (the Bell seams)');
  eq((D.hd1.ore.valorite || 0) === 0 && D.hd3.ore.valorite < 25, true, 'no valorite on the first level; under a quarter of the specialty rolls even at the bottom');
  eq(D.hd1.stock < D.hd2.stock && D.hd2.stock < D.hd3.stock && D.hd1.stock > SF.REGIONS[3].stock, true, 'deeper faces hold more strokes, all more than a surface seam'); }
// Liar's Keep ore (tier 2): whole tables of real metals, better deeper, between the surface tiers and Hollowdeep, no valorite
{ const D = SF.DUNGEON_ORE, rk = SF.oreRank;
  for (const z of ['lk1', 'lk2', 'lk3']) eq([Object.values(D[z].ore).reduce((a, b) => a + b, 0), Object.keys(D[z].ore).every(k => SF.METAL[k]), D[z].ore.valorite || 0], [100, true, 0], z + ' ore table sums to 100, names real metals, holds no valorite');
  eq(rk(D.lk1.ore) < rk(D.lk2.ore) && rk(D.lk2.ore) < rk(D.lk3.ore), true, `Liar's Keep: better ore deeper (${rk(D.lk1.ore).toFixed(2)} < ${rk(D.lk2.ore).toFixed(2)} < ${rk(D.lk3.ore).toFixed(2)})`);
  eq(rk(D.lk1.ore) > rk(SF.REGIONS[1].ore) && rk(D.lk3.ore) < rk(D.hd1.ore), true, "Liar's Keep sits between the G1 table and Hollowdeep's first level");
  eq(D.lk1.stock < D.lk2.stock && D.lk2.stock < D.lk3.stock && D.lk3.stock < D.hd1.stock, true, "Liar's Keep faces hold more strokes deeper, fewer than Hollowdeep's"); }
// Gilt Maw ore (tier 4): whole tables of real metals, better deeper, golden and agapite the main finds, valorite rare, no mithril
{ const D = SF.DUNGEON_ORE, rk = SF.oreRank;
  for (const z of ['gm1', 'gm2', 'gm3']) eq([Object.values(D[z].ore).reduce((a, b) => a + b, 0), Object.keys(D[z].ore).every(k => SF.METAL[k]), (D[z].ore.valorite || 0) <= 4, D[z].ore.mithril || 0], [100, true, true, 0], z + ' ore table sums to 100, names real metals, valorite at most 4%, no mithril');
  eq(rk(D.gm1.ore) < rk(D.gm2.ore) && rk(D.gm2.ore) < rk(D.gm3.ore), true, `Gilt Maw: better ore deeper (${rk(D.gm1.ore).toFixed(2)} < ${rk(D.gm2.ore).toFixed(2)} < ${rk(D.gm3.ore).toFixed(2)})`);
  eq(rk(D.gm1.ore) > rk(D.hd1.ore) && rk(D.gm1.ore) > rk(D.lk3.ore), true, "Gilt Maw's first level beats Hollowdeep's first and Liar's Keep's last");
  eq(['gm1', 'gm2', 'gm3'].every(z => (D[z].ore.golden || 0) + (D[z].ore.agapite || 0) >= 30), true, 'Gilt Maw is the golden dungeon: golden and agapite are at least 30% of every level'); }
// Sorrowstone ore (tier 5): whole tables of real metals, better deeper, above Gilt Maw level for level, under Hollowdeep's deepest, valorite rare
{ const D = SF.DUNGEON_ORE, rk = SF.oreRank;
  for (const z of ['sr1', 'sr2', 'sr3', 'sr4']) eq([Object.values(D[z].ore).reduce((a, b) => a + b, 0), Object.keys(D[z].ore).every(k => SF.METAL[k]), (D[z].ore.valorite || 0) <= 6, D[z].ore.mithril || 0], [100, true, true, 0], z + ' ore table sums to 100, names real metals, valorite at most 6%, no mithril');
  eq(rk(D.sr1.ore) < rk(D.sr2.ore) && rk(D.sr2.ore) < rk(D.sr3.ore) && rk(D.sr3.ore) < rk(D.sr4.ore), true, `Sorrowstone: better ore deeper (${['sr1', 'sr2', 'sr3', 'sr4'].map(z => rk(D[z].ore).toFixed(2)).join(' < ')})`);
  eq(rk(D.sr1.ore) > rk(D.gm1.ore) && rk(D.sr2.ore) > rk(D.gm2.ore) && rk(D.sr4.ore) > rk(D.gm3.ore) && rk(D.sr4.ore) < rk(D.hd3.ore), true, "Sorrowstone sits above Gilt Maw and under Hollowdeep's deepest seam");
  eq(D.sr1.stock < D.sr2.stock && D.sr2.stock < D.sr3.stock && D.sr3.stock < D.sr4.stock, true, 'Sorrowstone faces hold more strokes deeper'); }
// Wyrmhold ore (tier 6): whole tables of real metals, better deeper, above Sorrowstone level for level, the best valorite chance at the bottom (still under a quarter), no mithril
{ const D = SF.DUNGEON_ORE, rk = SF.oreRank, Z = ['wh1', 'wh2', 'wh3', 'wh4'];
  for (const z of Z) eq([Object.values(D[z].ore).reduce((a, b) => a + b, 0), Object.keys(D[z].ore).every(k => SF.METAL[k]), (D[z].ore.valorite || 0) < 25, D[z].ore.mithril || 0], [100, true, true, 0], z + ' ore table sums to 100, names real metals, valorite under a quarter, no mithril');
  eq(rk(D.wh1.ore) < rk(D.wh2.ore) && rk(D.wh2.ore) < rk(D.wh3.ore) && rk(D.wh3.ore) < rk(D.wh4.ore), true, `Wyrmhold: better ore deeper (${Z.map(z => rk(D[z].ore).toFixed(2)).join(' < ')})`);
  eq(['1', '2', '3', '4'].every(n => rk(D['wh' + n].ore) > rk(D['sr' + n].ore)), true, 'Wyrmhold sits above Sorrowstone level for level');
  eq(Object.keys(D).every(z => (D[z].ore.valorite || 0) <= D.wh4.ore.valorite), true, "the Red Altar has the best valorite chance in Anniabreen");
  eq(D.wh1.stock < D.wh2.stock && D.wh2.stock < D.wh3.stock && D.wh3.stock < D.wh4.stock, true, 'Wyrmhold faces hold more strokes deeper'); }
// SF-QA-010: potion, tonic and flask cooldowns and the shared consumable gap survive a save as seconds left, validated on load
{ const ok = typeof SF.consumeCdSave === 'function' && typeof SF.consumeCdLoad === 'function'; eq(ok, true, 'SF-QA-010: consumable cooldowns have a save and a load');
  if (ok) {
    const sv = SF.consumeCdSave({ heal: 116, stam: 90, mana: 100 }, 101.2, 100); eq(sv, { heal: 16, _gap: 1.2 }, 'saved: only running timers, as seconds left (expired and exactly-expired dropped)');
    const back = SF.consumeCdLoad(JSON.parse(JSON.stringify(sv)), 500); eq([back.cd.heal, back.gap], [516, 501.2], 'loaded at another game time: the same seconds left');
    eq(SF.consumeCdLoad(undefined, 50), { cd: {}, gap: 0 }, 'an older save without the field: no cooldowns, as before');
    eq(SF.consumeCdLoad({ heal: 'x', stam: -3, cure: null, bogus: 5, flask: NaN }, 0), { cd: {}, gap: 0 }, 'damaged, negative, missing and unknown entries are dropped');
    eq(SF.consumeCdLoad({ heal: 1e9, mana: 5, _gap: 99 }, 10), { cd: { heal: 26, mana: 15 }, gap: 11.2 }, 'a tampered save is clamped to each family\'s own cooldown and the 1.2 s gap');
    eq(SF.consumeCdLoad([3, 4], 0), { cd: {}, gap: 0 }, 'an array instead of an object is ignored');
    eq(Object.keys(SF.CONSUME_FAMS()).sort(), ['cure', 'flask', 'heal', 'mana', 'stam'], 'every consumable family is known to the loader'); } }
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
