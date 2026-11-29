// Prints the Weapon System V1.1 roster as a markdown table from a built game (used for docs/combat/WEAPON_V1_1_AUDIT.md).
// usage: node tools/combat/roster_md.js Shardfall_v0.61.html
const SF = require('./load.js')(process.argv[2]);
const NEW = new Set(SF.WEAPON_NEW), SK = { swordsmanship: 'S', fencing: 'F', macefighting: 'M', archery: 'A' };
const recipe = id => { const r = SF.RECIPES.filter(r => r.out === id); return r.length ? r.map(r => SF.SKILL[r.skill] ? SF.SKILL[r.skill].n : r.skill).join(', ') + (r.some(r => r.gen) ? ' (new)' : '') : 'none'; };
const types = w => Object.entries(w.types).filter(([, v]) => v > 0).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ');
console.log('| Item id | Weapon | Status | Skill | Hands | Damage | Speed s | STR | Types | Reach | Proc (PPM) | Innate | Recipe |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const w of Object.values(SF.WEAPONS)) {
  if (w.id === 'unarmed') continue;
  const it = SF.ITEMS[w.id] || {};
  console.log(`| \`${w.id}\` | ${w.n} | ${NEW.has(w.id) ? 'new' : 'existing' + (it.n && it.n !== w.n ? ` (item "${it.n}")` : '')} | ${SK[w.skill]} | ${w.two ? 2 : 1} | ${w.dmg[0]}–${w.dmg[1]} | ${w.int} | ${w.str} | ${types(w)} | ${w.ammo ? (w.range || '') + ' tiles, ' + w.ammo : w.reachTiles + ' tile' + (w.reachTiles > 1 ? 's' : '')} | ${SF.PROC.DEFS[w.proc].n} (${w.ppm}) | ${w.innText} | ${recipe(w.id)} |`);
}
