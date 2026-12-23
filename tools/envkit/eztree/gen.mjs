/* Tree meshes for the trees-v1 kit, from ez-tree 1.1.0 (MIT, LICENSE-ez-tree.txt): one JSON per species of species.mjs.
     cp tools/envkit/eztree/package.json work/eztree/ && npm install --prefix work/eztree --ignore-scripts
     node tools/envkit/eztree/gen.mjs work/eztree work/envkit/trees-v1/mesh
   The tool's bark and leaf images are left out of the bundle: the kit has its own (tools/envkit/trees_blender.py). */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
import { SPECIES } from './species.mjs';
const [dir, out] = process.argv.slice(2).map(p => path.resolve(p)); const only = new Set(process.argv.slice(4));
if (!out) { console.error('usage: node gen.mjs <install folder> <out folder> [species id …]'); process.exit(2); }
const lib = path.join(dir, 'node_modules/@dgreenheck/ez-tree/src/lib'), esbuild = createRequire(path.join(dir, 'x.js'))('esbuild'), bundle = path.join(dir, 'tree.bundle.mjs');
await esbuild.build({ entryPoints: [path.join(lib, 'tree.js')], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'error',
  plugins: [{ name: 'no-textures', setup(b) { b.onResolve({ filter: /\/textures$/ }, () => ({ path: 'none', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const getBarkTexture = () => null, getLeafTexture = () => null;' })); } }] });
const { Tree } = await import(pathToFileURL(bundle));
const merge = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; return a; };
fs.mkdirSync(out, { recursive: true });
for (const [id, s] of Object.entries(SPECIES)) {
  if (only.size && !only.has(id)) continue;
  const o = merge(JSON.parse(fs.readFileSync(path.join(lib, 'presets', s.preset + '.json'))), s.set || {}); o.seed = s.seed; o.bark.textured = false;
  const t = new Tree(); t.loadFromJson(o); const b = t.branches, l = t.leaves, r = v => +v.toFixed(3);
  fs.writeFileSync(path.join(out, id + '.json'), JSON.stringify({ bv: b.verts.map(r), bi: b.indices, lv: s.bare ? [] : l.verts.map(r), li: s.bare ? [] : l.indices, lu: s.bare ? [] : l.uvs }));
  console.log(id, b.verts.length / 3, s.bare ? 0 : l.verts.length / 12);
}
