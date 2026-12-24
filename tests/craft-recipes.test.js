// usage: node tests/craft-recipes.test.js Shardfall_vX.html — CRAFT-05a: the seven weapons that used to come only from shops and
// loot can be smithed in any metal, and clasps and buckles are there as cheap goods for a high skill. No browser.
const SF = require('../tools/combat/load.js')(process.argv[2]);
let fails = 0; const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', msg, ok ? '' : `${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

for (const id of ['battleaxe', 'glaive', 'kryss', 'spear', 'mace', 'waraxe', 'hammer']) {
  const r = SF.RECIPE[id] || {};
  eq([r.out, r.skill, r.station, r.tool, r.prim, r.fixedMat || null], [id, 'blacksmithy', 'anvil', 'tongs', 'metal', null], `${id}: smithed at the anvil with tongs, in any metal`);
  eq((r.lines || []).some(l => l.form === 'ingot' && l.qty >= 1), true, `${id}: takes ingots`);
}
eq(['clasps', 'buckles'].map(id => { const r = SF.RECIPE[id] || {}; return [r.out, r.skill, r.min]; }), [['clasp', 'blacksmithy', 50], ['buckle', 'blacksmithy', 65]], 'clasps from 50 and buckles from 65 Blacksmithy');
eq(['clasp', 'buckle'].filter(id => !SF.ITEMS[id]), [], 'both are real items');
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
