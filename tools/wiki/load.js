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
  for (const marker of ['SF.SK = SK', 'SF.MAGERY = MG', 'SF.EQ = EQ', 'SF.STATS = ', 'SF.CREATION = CR', 'SF.BOOK = B;', 'SF.CONTRACT = C;']) {   // SBX-4: the boards' contract rules (after the books' text cleaning)
    const s = scripts.find(t => t.includes(marker));
    if (s) new Function('module', 'globalThis', 'SF', s)({}, g, g.SF);
  }
  const SF = g.SF;
  const version = (file.match(/Shardfall_v([\d.]+)\.html/) || [])[1];
  return { SF, EQ: SF.EQ, MAGERY: SF.MAGERY, SK: SF.SK, CR: SF.CREATION, version, file, MON: loadCreatures() };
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

module.exports = { loadGame, latestBuild, ROOT };
