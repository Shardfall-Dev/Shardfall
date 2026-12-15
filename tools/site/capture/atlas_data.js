#!/usr/bin/env node
/* node tools/site/capture/atlas_data.js OUTDIR : dumps what tools/site/atlas.py needs from the real built game: the game's own map image
   (its minimap palette, the whole world, miniImg) and the names and places (towns, labels, dungeon mouths, camps, strongholds). */
const fs = require('fs'), path = require('path'), { Cap } = require('../../trailer/lib/capture');
(async () => {
  const out = process.argv[2] || '/tmp/atlas'; fs.mkdirSync(out, { recursive: true });
  const c = await Cap.open({ preset: 'hd' }); await c.newHero({ town: 'abeerdoom' });
  const d = await c.eval(() => { const S = __SF, g = k => { try { return S[k]; } catch (e) { return null; } };
    const img = S.miniImg; const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; cv.getContext('2d').drawImage(img, 0, 0);
    return { png: cv.toDataURL('image/png'), w: img.width, h: img.height, bounds: S.ANN_BOUNDS,
      towns: S.ANN.towns.map(t => ({ id: t.id, n: t.n || t.name, x: t.x, y: t.y })), labels: S.ANN.labels.map(l => ({ n: l.n, x: l.x, y: l.y, minor: l.minor })),
      sites: S.FRONT.sites.map(s => ({ id: s.id, k: s.k, n: s.n, x: s.x, y: s.y, open: s.open, theme: undefined })), shrines: S.SHRINES.map(s => ({ id: s.id, n: s.n, x: s.x, y: s.y })),
      stairs: S.STAIRS.filter(s => s.dg && s.y < 1400 && s.x > 100).map(s => ({ dg: s.dg, x: s.x, y: s.y })), mapRot: !!S.MAPROT, roads: S.FRONT.roads }; });
  fs.writeFileSync(path.join(out, 'world_map.png'), Buffer.from(d.png.split(',')[1], 'base64')); delete d.png; fs.writeFileSync(path.join(out, 'atlas_data.json'), JSON.stringify(d));
  console.log(d.w, d.h, 'towns', d.towns.length, 'labels', d.labels.length, 'sites', d.sites.length, JSON.stringify(d.bounds)); await c.close();
})();
