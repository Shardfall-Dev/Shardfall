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
// Weapon Balance v2: quality, metal and magic are shares of the roll (SF.QUALITY_PCT, SF.MAT_DMG), shown to a tenth
const r1 = v => Math.round(v * 10) / 10;
for (const [mat, mb] of [['iron', 0], ['agapite', .05], ['valorite', .08]]) for (const [q, qb] of [['low', -.08], ['normal', 0], ['exceptional', .08]]) {
  const d = SF.itemDamage({ id: 'waraxe', material: mat, quality: q }); ok(Math.abs(d.range[0] - base[0] * (1 + mb + qb)) <= .051 && Math.abs(d.range[1] - base[1] * (1 + mb + qb)) <= .051 && Math.abs(d.quality - qb) < 1e-9 && Math.abs(d.metal - mb) < 1e-9, `waraxe ${mat} ${q}: ${d.range}`); }
const a = SF.itemDamage({ id: 'waraxe', material: 'iron' }), b = SF.itemDamage({ id: 'waraxe', material: 'valorite', quality: 'exceptional' });
ok(Math.abs(b.avg / a.avg - 1.16) < .01, 'exceptional valorite rolls 16 % over plain iron (v2; was a flat +13)');
process.exit(fails ? 1 : 0);
