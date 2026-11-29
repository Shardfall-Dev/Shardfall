// Loads the pure rules modules (SF, SF.PROC, SF.SK, SF.MAGERY, SF.EQ) from a built game, as the node tests do. No browser.
const fs = require('fs');
module.exports = file => {
  const html = fs.readFileSync(file, 'utf8'), sc = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const g = {}, m = { exports: {} };
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.METALS')))(m, g); g.SF = m.exports;
  new Function('module', 'globalThis', 'SF', sc.find(t => t.includes('SF.PROC = PROC')))({}, g, g.SF);
  new Function('module', 'globalThis', 'SF', sc.find(t => t.includes('SF.SK = SK')))({}, g, g.SF);
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.MAGERY = MG')))({}, g);
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.EQ = EQ')))({}, g);
  return g.SF;
};
