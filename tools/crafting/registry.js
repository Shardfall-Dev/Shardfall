#!/usr/bin/env node
'use strict';
/* CRAFT-01 crafting runtime registry (docs/design/CRAFTING_MASTERPLAN_V2.md, docs/audits/CRAFTING_CURRENT_STATE.md).
   Loads the game's own rules exactly as the server does (shared/game-rules-adapter.js: rules, procs, skills, magery, equipment,
   stats, creation, dyebooks, disguise, boards, workorders, furniture, house and ship deeds) and runs the dynamic Inscription
   registration (SF.SK.addInscription, as game.js and world.ts do). On 2026-12-16 this matched the built browser game exactly
   (same recipe ids and item ids; tools/crafting/README.md says how to re-check). Nothing here re-implements a rule: plans come
   from SF.craftPlan, outputs from SF.craftOutputs, buy-back from SF.sellPrice, skill gains from SF.SK.use.
     node tools/crafting/registry.js            write docs/crafting/manifests/*.json and print the summary
     node tools/crafting/registry.js --check    exit 1 if the committed manifests differ from the rules (no writes)
     node tools/crafting/registry.js --progress also run the seeded GM progression runs (5 seeds per crafting skill, ~1 min)
     node tools/crafting/registry.js --gate     exit 1 if a crafted good breaks the CRAFT-16a price rules (docs/design/PLAYER_ECONOMY_ARCHITECTURE.md
                                                section 6): a shop pays more for it than its expected input cost at GM, or an NPC sells it under that cost
   Prices: the cost of an input is its NPC list price (SF.PRICES), the same yardstick the independent audit used. That is a
   proxy, not a market price; docs/audits/CRAFTING_ECONOMY_AUDIT.md says what it does and does not show. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const ADP = require(path.join(ROOT, 'shared', 'game-rules-adapter.js')), { SF } = ADP.load(), SIM = ADP.loadSim();
SF.SK.addInscription();
const eco = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'economy.json'), 'utf8'));
const res = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'resources.json'), 'utf8'));
const pop = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'data', 'population.json'), 'utf8'));
const OUT = path.join(ROOT, 'docs', 'crafting', 'manifests');
const args = new Set(process.argv.slice(2));
const r2 = x => Math.round(x * 100) / 100;

/* ---- a character at a given skill (only the recipe's skill matters to SF.craftPlan) and a pack holding everything ---- */
const charAt = (skill, v) => { const skills = SF.newSkills(); skills[skill].v = Math.round(v * 10); return { name: 'Audit', id: 'audit', str: 100, dex: 50, int: 100, skills, statLocks: {} }; };
const richPack = () => ({ items: [], ver: 0, count: true });
const plan = (r, v, mat, sec) => { const ch = charAt(r.skill, v); const p = SF.craftPlan(ch, { items: [], ver: 0 }, r, mat, sec); return { ch, p }; };
const matsFor = prim => prim === 'metal' ? Object.keys(SF.METAL) : prim === 'wood' ? Object.keys(SF.WOOD) : prim === 'hide' ? Object.keys(SF.EQ.HIDES) : [];
const price = id => SF.PRICES[id] !== undefined ? SF.PRICES[id] : null;

/* who sells what (economy.json shops: role -> item ids, exported from the game build) */
const soldBy = {}; for (const [role, ids] of Object.entries(eco.shops)) for (const id of ids) (soldBy[id] = soldBy[id] || []).push(role);
const shopPosts = eco.posts.filter(p => p.kind === 'shop');
/* furniture keepers (src/furniture-ui.js F.SHOPS) are game-side; read their ids from the source text */
const furnSrc = fs.readFileSync(path.join(ROOT, 'src', 'furniture-ui.js'), 'utf8');
const furnShop = new Set((furnSrc.match(/F\.SHOPS\s*=\s*\{[\s\S]*?\};/) || [''])[0].match(/fn_[a-z_]+/g) || []);

/* where items appear outside recipes and shops: creature loot and skinning, gathering, quests, chests (string mentions in the
   exported world data and in the gathering code). A mention is evidence of a route, not a drop rate. */
const mentions = {}; const addM = (id, src) => { if (!SF.ITEMS[id]) return; (mentions[id] = mentions[id] || new Set()).add(src); };
const walk = (o, src) => { if (typeof o === 'string') return addM(o, src); if (Array.isArray(o)) return o.forEach(x => walk(x, src)); if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { addM(k, src); walk(v, src); } };
for (const sp of Object.values(pop.species)) { walk(sp.loot || {}, 'loot'); walk(sp.skin || {}, 'skinning'); }
walk(res.forage, 'gather'); walk(res.quests, 'quest');
const textScan = (file, src) => { const t = fs.readFileSync(path.join(ROOT, file), 'utf8'); for (const m of t.matchAll(/['"]([a-z][a-z0-9_.]{1,40})['"]/g)) addM(m[1], src); };
textScan('server/src/world/gather.ts', 'gather'); textScan('shared/deepsea.js', 'gather'); textScan('server/src/world/treasure.ts', 'loot');
textScan('server/src/world/chests.ts', 'loot'); textScan('src/tiers.js', 'loot');
for (const m of Object.values(SF.METAL)) { addM(SF.oreId(m.id), 'gather'); }
for (const w of Object.values(SF.WOOD)) addM(SF.logId(w.id), 'gather');
for (const h of Object.values(SF.EQ.HIDES)) addM(h.item, 'skinning');
['ore', 'pine', 'fish', 'meat', 'hide', 'sinew', 'bone', 'silk', 'dragonscale'].forEach(id => addM(id, id === 'fish' || id === 'ore' || id === 'pine' ? 'gather' : 'skinning'));
if (SF.REGIONS) walk(SF.REGIONS, 'gather');

/* tests that name a recipe or item id (a weak but honest coverage signal) */
const testText = (() => { const out = []; const rec = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/node_modules|baselines?|shots/.test(f.name)) rec(p); } else if (/\.(js|ts|py)$/.test(f.name) && fs.statSync(p).size < 2e6) out.push(fs.readFileSync(p, 'utf8')); } }; rec(path.join(ROOT, 'tests')); return out.join('\n'); })();
const named = id => new RegExp(`['"\`]${id.replace(/[.]/g, '\\.')}['"\`]`).test(testText);

/* ---- recipes ---- */
const recipes = [], outs = {};
for (const r of SF.RECIPES) {
  const d = SF.ITEMS[r.out] || {}, mats = r.prim ? matsFor(r.prim) : [], secs = r.sec ? matsFor(r.sec) : [];
  const { ch, p } = plan(r, 100, r.prim ? r.defMat : undefined, r.sec ? r.defSec : undefined);
  const p0 = plan(r, Math.max(r.min || 0, p.effMin), r.prim ? r.defMat : undefined, r.sec ? r.defSec : undefined).p;
  const sample = SF.craftOutputs(ch, p, false, {}, true)[0], sampleX = p.quality ? SF.craftOutputs(ch, p, true, { mark: true }, true)[0] : null;
  const lines = p.lines.map(l => ({ id: l.id, qty: l.qty, failLoss: l.fail, price: price(l.id) }));
  const inCost = lines.reduce((a, l) => a + (l.price || 0) * l.qty, 0), failCost = lines.reduce((a, l) => a + (l.price || 0) * l.failLoss, 0);
  const expCost = inCost + failCost * (1 - p.chance) / p.chance;   // expected inputs spent per success at GM (inputs at NPC list price)
  const outQty = r.qty || 1, unit = price(r.out);
  const buyback = d.trade && !d.nosell && unit !== null ? SF.sellPrice(Object.assign({}, sample)) * outQty : null;
  const matRows = mats.map(m => { const mp = plan(r, 100, m, r.sec ? r.defSec : undefined).p; return { mat: m, gate: SF.workGate(r, m) || (r.prim === 'hide' ? SF.EQ.HIDES[m].gate : 0), diff: mp.diff, chanceGM: r2(mp.chance), excGM: r2(mp.exc) }; });
  const row = {
    id: r.id, out: r.out, name: r.name || d.n || r.out, item: d.n || r.out, skill: r.skill, cat: r.cat || null, itemCat: d.cat || null,
    min: r.min || 0, diff: p.diff, station: r.station, tool: r.tool || null, qty: outQty, inputs: lines,
    prim: r.prim || null, defMat: r.defMat || null, fixedMat: r.fixedMat || null, sec: r.sec || null, defSec: r.defSec || null,
    materials: matRows, secondary: secs,
    chanceAtMin: r2(p0.chance), chanceGM: r2(p.chance), quality: !!p.quality, excGM: r2(p.exc), failLossShare: SF.CRAFT_FAIL_LOSS,
    seconds: SF.craftTime(r), toolWear: r.tool ? 1 : 0, kg: r2((d.kg || 0) * outQty * (sample.kgMul || 1)),
    qualityEffects: p.quality ? { durMul: SF.EQ.QUALITY.exceptional.dur, protMul: SF.EQ.QUALITY.exceptional.prot, valMul: SF.EQ.QUALITY.exceptional.val, omaxNormal: sample.omax, omaxExceptional: sampleX && sampleX.omax } : null,
    makersMark: !!(sampleX && sampleX.maker), creatorRecorded: !!sample.creatorId, stack: !!d.stack,
    npcSoldBy: soldBy[r.out] || (furnShop.has(r.out) ? ['furniture keeper'] : []), npcPrice: unit, npcBuyback: buyback, trade: !!d.trade, nosell: !!d.nosell,
    basePrice: SF.BASE_PRICES[r.out] !== undefined ? SF.BASE_PRICES[r.out] : null, buybackCap: SF.BUYBACK_CAP[r.out] !== undefined ? SF.BUYBACK_CAP[r.out] : null,
    insc: r.insc || null, online: true, offline: true,
    costs: { inputsAtList: r2(inCost), expectedPerSuccessGM: r2(expCost), listValueOfOutput: unit !== null ? unit * outQty : null, buybackOfOutput: buyback,
      costOverList: unit ? r2(expCost / (unit * outQty)) : null, buybackMargin: buyback !== null ? r2(buyback - expCost) : null },
    tested: named(r.id) || named(r.out),
  };
  recipes.push(row); (outs[r.out] = outs[r.out] || []).push(r.id);
}

/* ---- items and their acquisition routes ---- */
const INTENTIONAL = { battleaxe: 'shop and loot weapon since v0.30 (src/rules.js comment)', kryss: 'shop and loot weapon since v0.30', spear: 'shop and loot weapon since v0.30', mace: 'shop and loot weapon since v0.30', waraxe: 'shop and loot weapon since v0.30' };
const items = [];
for (const [id, d] of Object.entries(SF.ITEMS)) {
  const routes = [];
  if (outs[id]) routes.push(recipes.find(x => x.out === id).cat === 'Smelt' ? 'refinable' : 'craftable');
  const m = mentions[id] || new Set();
  if (m.has('gather')) routes.push('gatherable'); if (m.has('skinning')) routes.push('gatherable');
  if (soldBy[id] || furnShop.has(id)) routes.push('npc');
  if (m.has('loot')) routes.push('loot'); if (m.has('quest')) routes.push('quest');
  if (d.trade) routes.push('player-trade');
  if (d.deed) routes.push('npc');
  const own = [...new Set(routes)].filter(x => x !== 'player-trade');
  items.push({ id, n: d.n, cat: d.cat || null, stack: !!d.stack, kg: d.kg, trade: !!d.trade, nosell: !!d.nosell, price: price(id), recipes: outs[id] || [],
    routes: [...new Set(routes)], soldBy: soldBy[id] || [], mentions: [...m].sort(), noProductionRoute: !outs[id], note: INTENTIONAL[id] || null,
    acquisition: own.length ? own : ['unobtainable-or-unlisted'] });
}

/* ---- materials, quality profiles and tools as they are today ---- */
const materials = { metals: Object.values(SF.METAL).map(m => ({ id: m.id, n: m.n, mineGate: m.mine, smithGate: m.smith, dur: m.dur, mass: m.mass, armor: SF.EQ.METAL_ARMOR[m.id] || null, orePrice: price(SF.oreId(m.id)), ingotPrice: price(SF.ingotId(m.id)) })),
  woods: Object.values(SF.WOOD).map(w => ({ id: w.id, n: w.n, fellGate: w.fell, workGate: w.work, dur: w.dur, mass: w.mass, logPrice: price(SF.logId(w.id)) })),
  hides: Object.entries(SF.EQ.HIDES).map(([k, h]) => Object.assign({ id: k }, h, { price: price(h.item) })), fixed: SF.EQ.FIXED };
const qualityNow = { QUALITY_CATS: SF.QUALITY_CATS, EQ_QUALITY: SF.EQ.QUALITY, excFormula: 'clamp(0, .45, (skill - effMin - 10)/100 + (skill >= 100 ? .20 : 0)), only for item cats in QUALITY_CATS (src/rules.js SF.craftPlan)',
  exceptionalDurability: 'omax = 100 x material dur x 1.10 (SF.craftOutputs)', makersMark: 'exceptional + mark asked + skill >= 100 (SF.craftOutputs); creatorId/creatorName on every quality item',
  stacking: 'SF.canStack: same id, same q, no maker on either, same material, same poison',
  byCategory: Object.fromEntries(Object.entries(recipes.reduce((a, r) => { const k = r.itemCat || '?'; a[k] = a[k] || { recipes: 0, quality: 0 }; a[k].recipes++; if (r.quality) a[k].quality++; return a; }, {})).sort()) };
const toolNow = { WORK_TOOLS: SF.WORK_TOOLS, TOOL_USES: SF.TOOL_USES, rule: 'one use per resolved attempt that needs the tool, at 0 the tool is removed (SF.spendTool); a worn tool sells in proportion to uses left (SF.sellPrice)',
  tools: Object.keys(SF.ITEMS).filter(id => SF.ITEMS[id].cat === 'tool').map(id => ({ id, n: SF.ITEMS[id].n, worksAsCounted: !!SF.WORK_TOOLS[id], price: price(id), soldBy: soldBy[id] || [], recipe: outs[id] || [], usedBy: [...new Set(recipes.filter(r => r.tool === id).map(r => r.skill))] })),
  /* CRAFT-04: maximum uses per work tool, material and quality (SF.toolMaxFor) */
  maxUses: Object.fromEntries(Object.keys(SF.TOOL_DEF).map(id => { const T = SF.TOOL_DEF[id], mats = T.kind === 'metal' ? Object.keys(SF.METAL) : T.kind === 'wood' ? Object.keys(SF.WOOD) : [null];
    return [id, { base: T.base, kind: T.kind, byMaterial: Object.fromEntries(mats.map(m => [m || 'fixed', { low: SF.toolMaxFor(id, m, 'low'), normal: SF.toolMaxFor(id, m, 'normal'), exceptional: SF.toolMaxFor(id, m, 'exceptional') }])) }]; })),
  legacy: { noMaxu: SF.TOOL_USES, fine: SF.TOOL_LEGACY_FINE, rule: 'SF.toolMaxUses: an old tool never gains uses' } };

/* ---- NPC supply: who sells what, and the buy-back cap set by purses ---- */
const npc = { shopPosts: shopPosts.length, roles: Object.keys(eco.shops).length, sellRate: .4, purse: { start: 1000, refillPerHour: 150, cap: 3000, note: 'D-03, server/src/world/purses.ts; any shop buys any tradeable non-nosell item online, only as far as its purse pays' },
  realmBuybackCeilingPerHour: shopPosts.length * 150,
  restock: { perGameHour: SIM.MKT_CFG.restock, realMinutesPerGameHour: SIM.CLOCK.dayMinutes / 24, note: 'SIM.mktTouch: a quarter of the shelf target a game hour (a fifth of that without a town store); upper bound below assumes full restock' },
  craftedSupply: recipes.filter(r => r.npcSoldBy.length && r.npcPrice).map(r => { const posts = shopPosts.filter(p => (eco.shops[p.role] || []).includes(r.out)).length, d = SF.ITEMS[r.out], tg = SIM.mktTarget(r.npcPrice, !!d.stack);
    return { out: r.out, skill: r.skill, posts, shelfTarget: tg, unitsPerRealHourMax: Math.round(posts * tg * SIM.MKT_CFG.restock * 60 / (SIM.CLOCK.dayMinutes / 24)), npcPrice: r.npcPrice, priceBand: [Math.floor(r.npcPrice * SIM.MKT_CFG.lo), Math.ceil(r.npcPrice * SIM.MKT_CFG.hi)], expectedCostGM: r.costs.expectedPerSuccessGM }; }),
  shops: Object.fromEntries(Object.entries(eco.shops).map(([role, ids]) => [role, { posts: shopPosts.filter(p => p.role === role).length, items: ids.length, crafted: ids.filter(id => outs[id]).length, ids }])) };

/* ---- optional: GM progression runs with the real gain rules ---- */
function progression() {
  const mulberry = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const skills = [...new Set(SF.RECIPES.map(r => r.skill))], outp = {};
  for (const sk of skills) {
    const rows = [];
    for (let seed = 1; seed <= 5; seed++) {
      const rng = mulberry(seed * 7919), ch = charAt(sk, 0); let n = 0, gold = 0, rec = {};
      while (SF.sv(ch, sk) < 100 && n < 40000) {
        const v = SF.sv(ch, sk); let best = null, bs = -1;
        for (const r of SF.RECIPES) { if (r.skill !== sk) continue; const p = SF.craftPlan(ch, { items: [], ver: 0 }, r, r.defMat, r.defSec); if (v < p.effMin) continue; const w = SF.SK.CRAFT_WINDOW(p.diff); if (v < w[0] || v >= w[1]) continue;
          const cost = p.lines.reduce((a, l) => a + (price(l.id) || 1) * (p.chance * l.qty + (1 - p.chance) * l.fail), 0) || 1; const g = v < 10 ? 1 : SF.SK.gainChance(ch.skills[sk].v, p.chance, true) * p.chance + SF.SK.gainChance(ch.skills[sk].v, p.chance, false) * (1 - p.chance);
          const s = g / cost; if (s > bs) { bs = s; best = { r, p, w, cost }; } }
        if (!best) break;
        const hit = rng() < best.p.chance; gold += best.p.lines.reduce((a, l) => a + (price(l.id) || 1) * (hit ? l.qty : l.fail), 0);
        SF.SK.use(ch, sk, best.p.chance, hit, { rng, now: n * 10000, target: 'craft' }, best.w); n++; rec[best.r.id] = (rec[best.r.id] || 0) + 1;
      }
      rows.push({ seed, attempts: n, gold: Math.round(gold), reached: SF.sv(ch, sk), top: Object.entries(rec).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]) });
    }
    outp[sk] = { runs: rows, avgAttempts: Math.round(rows.reduce((a, x) => a + x.attempts, 0) / rows.length), avgGold: Math.round(rows.reduce((a, x) => a + x.gold, 0) / rows.length), allReachedGM: rows.every(x => x.reached >= 100) };
  }
  return { note: 'Greedy choice of the recipe with the best expected gain per gold inside the gain window; inputs at NPC list price; mana, travel, gathering and tool wear excluded. Same gross measure as the independent audit.', bySkill: outp };
}

/* ---- write ---- */
const files = {
  'recipes.json': { note: 'Generated by tools/crafting/registry.js from the loaded rules. Do not edit by hand.', recipes },
  'items.json': { note: 'Generated by tools/crafting/registry.js. routes: craftable/refinable/gatherable/npc/loot/quest/player-trade (mentions are string evidence in exported world data and gathering code).', items },
  'materials.json': { note: 'Generated. Current material tables (src/rules.js SF.METALS/SF.WOODS, src/equipment.js EQ.HIDES/EQ.FIXED).', materials },
  'quality_profiles_current.json': { note: 'Generated. Quality as the rules have it today (before CRAFT-03).', quality: qualityNow },
  'tool_durability_current.json': { note: 'Generated. Work tools with CRAFT-04 material and quality maximum uses.', tools: toolNow },
  'npc_supply.json': { note: 'Generated from server/data/economy.json (exported from the game build).', npc },
};
const summary = { recipes: recipes.length, baseRecipes: new Set(recipes.map(r => r.out)).size, items: items.length,
  bySkill: recipes.reduce((a, r) => (a[r.skill] = (a[r.skill] || 0) + 1, a), {}),
  combos: recipes.reduce((a, r) => a + Math.max(1, r.materials.length) * Math.max(1, r.secondary.length), 0),
  qualityRecipes: recipes.filter(r => r.quality).length,
  costOverList: recipes.filter(r => r.costs.costOverList !== null && r.costs.costOverList > 1).length,
  positiveBuyback: recipes.filter(r => r.costs.buybackMargin !== null && r.costs.buybackMargin > 0).length,
  untested: recipes.filter(r => !r.tested).length,
  noRouteItems: items.filter(i => i.acquisition[0] === 'unobtainable-or-unlisted').map(i => i.id) };
/* CRAFT-16a price rules: the most a shop can pay for one unit (exceptional, the highest buy-back premium, the curve's top and the
   richest town factor, then the cap) never reaches the expected input cost at GM; every crafted good an NPC sells has a list price at
   or above it, both against the good's cheapest recipe (SF.REF_COST). A good no shop buys (cap 0) passes, and so does the least payment, one coin,
   for a good that costs at least SF.REF.coinFloor to make (under that no shop buys it). */
const gate = [];
for (const r of recipes) {
  if (!r.trade || r.nosell || r.npcPrice === null) continue;
  const unit = SF.REF_COST[r.out] ? SF.REF_COST[r.out].gm : r.costs.expectedPerSuccessGM / r.qty, top = r.buybackCap === 0 ? 0 : SF.capBuyback(r.out, Math.ceil((r.npcBuyback / r.qty) * SF.GEAR_SELL.cap * SIM.MKT_CFG.hi * 1.25));
  if (top > unit && !(top === 1 && unit >= SF.REF.coinFloor)) gate.push(`${r.id}: a shop can pay ${top} for what costs ${r2(unit)} at GM`);
  if (r.npcSoldBy.length && r.npcSoldBy[0] !== 'furniture keeper' && r.npcPrice < unit) gate.push(`${r.id}: NPCs sell it at ${r.npcPrice}, under its ${r2(unit)} input cost at GM`);
}
summary.priceGate = gate.length; summary.raisedToReference = Object.keys(SF.BASE_PRICES).filter(id => SF.PRICES[id] !== SF.BASE_PRICES[id] && SF.ITEMS[id]).length;
summary.npcPlayerOnly = Object.keys(SF.ITEMS).filter(id => SF.npcPlayerOnly(id)).length; summary.noShopBuys = Object.keys(SF.BUYBACK_CAP).filter(id => SF.BUYBACK_CAP[id] === 0).sort();
files['summary.json'] = { note: 'Generated.', summary };
if (args.has('--gate')) { for (const g of gate) console.error('FAIL ' + g); if (gate.length) process.exit(1); console.log('ok   CRAFT-16a price rules: no shop buy-back over GM input cost, no NPC sale under it'); if (!args.has('--check')) process.exit(0); }
if (args.has('--progress')) files['progression.json'] = progression();
if (args.has('--check')) {
  let bad = 0; for (const [f, v] of Object.entries(files)) { if (f === 'progression.json') continue; const p = path.join(OUT, f); const now = JSON.stringify(v, null, 1) + '\n'; if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== now) { console.error('stale: ' + f); bad++; } }
  process.exit(bad ? 1 : 0);
}
fs.mkdirSync(OUT, { recursive: true });
for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1) + '\n');
console.log(JSON.stringify(summary, null, 1));
if (files['progression.json']) for (const [k, v] of Object.entries(files['progression.json'].bySkill)) console.log(k.padEnd(12), v.avgAttempts, v.avgGold, v.allReachedGM);
