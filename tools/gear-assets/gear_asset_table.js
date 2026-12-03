// usage: node tools/gear-assets/gear_asset_table.js Shardfall_vX.Y.html [--write]   (GM equipment Stage 4)
// One table, per wearable or wieldable item id: which picture the backpack icon, the paper doll and the world sprite use, each marked
//   own     a dedicated picture of that item,
//   alias   another item's picture stands in (named in the note),
//   base    drawn by the base clothed figure (shirt, trousers, shoes...) with no piece of its own,
//   none    nothing is drawn (jewellery: too small at 128 px, accepted),
//   missing nothing exists and nothing stands in.
// The paper doll draws the world figure (paintPlayerDoll), so its status is the world's. The rules below mirror h3WeaponLook, h3Set,
// n3*Job and bagIcon in src/game.js and src/npc3d.js; tests/gear-assets.test.js fails on a "missing" row that is not accepted in
// docs/art/GEAR_ASSET_EXCEPTIONS.json and on a committed table that is out of date.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.argv[2], 'utf8'); const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const g = {}, m = { exports: {} };
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.METALS')))(m, g); g.SF = m.exports;
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.MAGERY = MG')))({}, g);
new Function('module', 'globalThis', scripts.find(t => t.includes('SF.EQ = EQ')))({}, g);
const SF = g.SF;
const grab = (name, re) => { const t = scripts.find(s => s.includes(name)); const mm = t && t.match(re); if (!mm) throw new Error('cannot find ' + name); return JSON.parse(mm[1]); };
const HERO3D = grab('const HERO3D =', /const HERO3D = (\{.*?\});\n/s), BAG = grab('const BAG_ICONS =', /const BAG_ICONS = (\{.*?\});\n/s);
const GART = grab('const GEAR_ART =', /const GEAR_ART = (\{.*?\});\n/s), GEARMAP = new Function('return ' + scripts.find(t => t.includes('GEAR.ART = {')).match(/GEAR\.ART = (\{[\s\S]*?\});/)[1])();
const H = HERO3D.have.male, hasJob = j => !!H[j] || H[j] === undefined && false, haveJob = j => Object.prototype.hasOwnProperty.call(H, j);
const FAMILY_LOOK = { Sword: 'sword', Glaive: 'glaive', Dagger: 'dagger', Hammer: 'hammer', Shortbow: 'shortbow', Crossbow: 'crossbow' };
const S = (st, note) => ({ st, note: note || '' });
function bag(id, d) { if (BAG.rect[id]) return S('own', 'painted tile'); if (d.icon && BAG.rect[d.icon]) return S('alias', 'painted tile of ' + d.icon);
  const a = GEARMAP[id]; if (a && GART.rect[a]) return a === id ? S('own', 'equipment-art piece, in its material') : S('alias', 'equipment-art piece ' + a + ', in its material'); return S('missing'); }
function weaponWorld(id) {
  const W = HERO3D.weapons, own = W[id]; if (own) return S('own', 'weapon_' + own[0]);
  const st = W[SF.WEAPON_ICON_STANDIN[id]], fam = SF.WEAPONS[id] && SF.WEAPONS[id].fam;
  if (st && (!fam || st[1] === fam)) return S('alias', 'weapon_' + st[0] + ' (stand-in ' + SF.WEAPON_ICON_STANDIN[id] + ')');
  const f = W[FAMILY_LOOK[fam]]; return f ? S('alias', 'weapon_' + f[0] + ' (family ' + fam + ')') : S('missing');
}
const setOf = id => /^plate/.test(id) ? 'plate' : /^(chain|ringmail)/.test(id) ? 'chain' : /^bone/.test(id) ? 'bone' : /^dragon/.test(id) ? 'dragon' : /^(leather|studded)/.test(id) ? 'leather' : null;
function world(id, d) {
  const sl = d.slot, ov = (map, pre) => { const k = map && map[id]; return k && haveJob(pre + k) ? S('own', pre + k) : S('missing'); };
  if (d.wpn || sl === 'weapon') return weaponWorld(id);
  if (sl === 'shield') return ov(HERO3D.shields, 'shield_');
  if (sl === 'head') return ov(HERO3D.helmets, 'helm_');
  if (sl === 'neck') return ov(HERO3D.necks, 'neck_');
  if (sl === 'belt') return ov(HERO3D.belts, 'belt_');
  if (['chest', 'arms', 'hands', 'legs', 'feet'].includes(sl)) { const s = setOf(id); if (s) return haveJob('piece_' + s + '_' + sl) ? S('own', 'piece_' + s + '_' + sl) : S('missing'); return haveJob('piece_common_' + sl) ? S('base', 'piece_common_' + sl) : S('missing'); }
  if (sl === 'shirt' || sl === 'trousers') return S('base', 'common clothes in the creator colour / dye');
  if (sl === 'robe') return haveJob('outfit_robe') ? S('own', 'outfit_robe') : S('missing');
  if (sl === 'cloak') return haveJob('outfit_cloak') ? S('own', 'outfit_cloak') : S('missing');
  if (sl === 'tunic') return id === 'tabard' && haveJob('outfit_tabard') ? S('own', 'outfit_tabard') : S('missing');
  if (['ring', 'bracelet', 'necklace'].includes(sl)) return S('none', 'jewellery is not drawn');
  return S('missing');
}
const rows = [];
for (const id of Object.keys(SF.ITEMS).sort()) { const d = SF.ITEMS[id]; if (!(d.slot || d.wpn)) continue; const w = world(id, d), b = bag(id, d);
  rows.push({ id, slot: d.slot || 'weapon', bag: b.st, bagNote: b.note, doll: w.st, world: w.st, worldNote: w.note }); }
const tsv = ['id\tslot\tbag\tbag_note\tdoll\tworld\tworld_note'].concat(rows.map(r => [r.id, r.slot, r.bag, r.bagNote, r.doll, r.world, r.worldNote].join('\t'))).join('\n') + '\n';
module.exports = { rows, tsv };
if (require.main === module) { const out = path.join(__dirname, '..', '..', 'docs', 'art', 'GEAR_ASSET_TABLE.tsv'); if (process.argv.includes('--write')) { fs.writeFileSync(out, tsv); console.log('wrote', out, rows.length, 'rows'); }
  else process.stdout.write(tsv); const c = {}; for (const r of rows) for (const k of ['bag', 'world']) { c[k + ':' + r[k]] = (c[k + ':' + r[k]] || 0) + 1; } console.error(JSON.stringify(c)); }
