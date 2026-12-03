// usage: node tests/gear-assets.test.js Shardfall_vX.Y.html — per-id icon / paper doll / world table, and the tooltip damage helper
const fs = require('fs'), path = require('path'); const html = process.argv[2];
const { rows, tsv } = require('../tools/gear-assets/gear_asset_table.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const ex = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs/art/GEAR_ASSET_EXCEPTIONS.json'), 'utf8')).accepted;
const miss = []; for (const r of rows) for (const k of ['bag', 'world']) if (r[k] === 'missing' && !ex[k + ':' + r.id]) miss.push(k + ':' + r.id);
ok(miss.length === 0, 'no unaccepted missing picture ' + miss.join(','));
const seen = new Set(rows.map(r => r.id)); const stale = Object.keys(ex).filter(k => { const [kind, id] = k.split(':'); const r = rows.find(x => x.id === id); return !r || r[kind] !== 'missing'; });
ok(stale.length === 0, 'every accepted exception is still missing (remove fixed ones) ' + stale.join(','));
ok(rows.length > 100, 'table covers ' + rows.length + ' ids');
ok(fs.readFileSync(path.join(__dirname, '..', 'docs/art/GEAR_ASSET_TABLE.tsv'), 'utf8') === tsv, 'committed docs/art/GEAR_ASSET_TABLE.tsv is current (node tools/gear-assets/gear_asset_table.js BUILD --write)');
// tooltip damage: SF.itemDamage for 3 materials x 3 qualities of one weapon
const scripts = [...fs.readFileSync(html, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]); const g = {}, m = { exports: {} };
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.METALS')))(m, g); g.SF = m.exports;
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.MAGERY = MG')))({}, g); new Function('module', 'globalThis', scripts.find(t => t.includes('SF.EQ = EQ')))({}, g);
const SF = g.SF, base = SF.WEAPONS[SF.ITEMS.waraxe.wpn].dmg;
for (const [mat, mb] of [['iron', 0], ['agapite', 5], ['valorite', 9]]) for (const [q, qb] of [['low', -4], ['normal', 0], ['exceptional', 4]]) {
  const d = SF.itemDamage({ id: 'waraxe', material: mat, quality: q }); ok(d.range[0] === base[0] + mb + qb && d.range[1] === base[1] + mb + qb && d.quality === qb && d.metal === mb, `waraxe ${mat} ${q}: ${d.range}`); }
const a = SF.itemDamage({ id: 'waraxe', material: 'iron' }), b = SF.itemDamage({ id: 'waraxe', material: 'valorite', quality: 'exceptional' });
ok(b.avg - a.avg === 13, 'iron normal vs exceptional valorite differs by 13 average damage (was 0 in the comparison)');
process.exit(fails ? 1 : 0);
