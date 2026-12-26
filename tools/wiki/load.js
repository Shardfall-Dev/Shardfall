// Loads the game's pure data modules from the built game (or src) in node, the way the rules tests do. No DOM, no browser.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');

function latestBuild() {
  const f = fs.readdirSync(ROOT).filter(n => /^Shardfall_v[\d.]+\.html$/.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!f.length) throw new Error('no Shardfall_v*.html in the repo root');
  return f[f.length - 1];
}

function loadGame(file) {
  file = file || latestBuild();
  const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const g = {}; const m = { exports: {} };
  const rules = scripts.find(t => t.includes('SF.METALS'));
  new Function('module', 'globalThis', rules)(m, g); g.SF = m.exports;
  for (const marker of ['SF.SK = SK', 'SF.MAGERY = MG', 'SF.EQ = EQ', 'SF.STATS = ', 'SF.CREATION = CR', 'SF.BOOK = B;', 'SF.CONTRACT = C;', 'SF.FURN = F', 'SF.DEEDS = D;']) {
    const s = scripts.find(t => t.includes(marker));
    if (s) new Function('module', 'globalThis', 'SF', s)({}, g, g.SF);
  }
  const SF = g.SF;
  const version = (file.match(/Shardfall_v([\d.]+)\.html/) || [])[1];
  return { SF, EQ: SF.EQ, MAGERY: SF.MAGERY, SK: SF.SK, CR: SF.CREATION, version, file, MON: loadAllCreatures() };
}

// Creature table: game.js declares MON as plain data (lines up to the Lich Lord) and ecology.js adds deer, hare and bear.
// Evaluated here from the source text, so the wiki never keeps a hand copy. Damage is doubled once, as the game does at start-up.
function loadCreatures() {
  const game = fs.readFileSync(path.join(ROOT, 'src/game.js'), 'utf8').split('\n');
  const end = game.findIndex(l => l.startsWith('Object.assign(MON.wisp'));
  if (end < 0) throw new Error('creature table moved in src/game.js: update tools/wiki/load.js');
  const start = game.findIndex(l => l.startsWith('const MON = {'));
  let code = game.slice(start, end + 1).join('\n');
  const eco = fs.readFileSync(path.join(ROOT, 'src/ecology.js'), 'utf8').split('\n').filter(l => /^\s*MON\.(deer|hare|bear) = x2\(/.test(l));
  code += '\nconst x2 = d => d;\n' + eco.join('\n') + '\nreturn MON;';
  const MON = new Function(code)();
  for (const k in MON) { const d = MON[k]; d.dmg = d.dmg.map(v => v * 2); }
  return MON;
}

// Full creature set: server/data/population.json is exported from the running game by tools/export-world.py (and checked
// against it in CI), so it lists every species in the world: dungeon creatures, bosses, the Crimson Tithe, Bestiary 2.0
// and the later wilds. It already has the game's start-up damage doubling applied. The literal above is kept as a fallback
// for ids the export does not carry.
function loadAllCreatures() {
  const MON = loadCreatures();
  const file = path.join(ROOT, 'server', 'data', 'population.json');
  if (!fs.existsSync(file)) return MON;
  const species = JSON.parse(fs.readFileSync(file, 'utf8')).species || {};
  for (const k of Object.keys(species)) { if (species[k] && Array.isArray(species[k].dmg)) MON[k] = Object.assign({}, MON[k] || {}, species[k]); }
  return MON;
}

module.exports = { loadGame, latestBuild, ROOT };
