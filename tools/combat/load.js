// Loads the pure rules modules (SF, SF.PROC, SF.SK, SF.MAGERY, SF.EQ) from a built game, as the node tests do. No browser.
// No file given: the build committed in the repository (the `gates` job of ci.yml calls the tools that way).
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const committed = () => { const v = f => f.match(/\d+/g).map(Number), L = fs.readdirSync(ROOT).filter(f => /^Shardfall_v[\d.]+\.html$/.test(f)).sort((a, b) => { const x = v(a), y = v(b); return x[0] - y[0] || x[1] - y[1] || (x[2] || 0) - (y[2] || 0); }); if (!L.length) throw new Error('no Shardfall_v*.html in ' + ROOT); return path.join(ROOT, L[L.length - 1]); };
module.exports = file => {
  if (!file || file.startsWith('--')) file = committed();
  const html = fs.readFileSync(file, 'utf8'), sc = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const g = {}, m = { exports: {} };
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.METALS')))(m, g); g.SF = m.exports;
  new Function('module', 'globalThis', 'SF', sc.find(t => t.includes('SF.PROC = PROC')))({}, g, g.SF);
  new Function('module', 'globalThis', 'SF', sc.find(t => t.includes('SF.SK = SK')))({}, g, g.SF);
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.MAGERY = MG')))({}, g);
  new Function('module', 'globalThis', sc.find(t => t.includes('SF.EQ = EQ')))({}, g);
  return g.SF;
};
