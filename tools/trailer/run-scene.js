#!/usr/bin/env node
/* node tools/trailer/run-scene.js <scene.json> [--preset hd|qhd|uhd|phone] [--fps 30] [--out DIR] [--ui] [--audio]
   Films one scripted shot into DIR/<scene id>/frame_#####.jpg, writes <id>.audio.json (the engine's own sounds with times) and appends a row to
   DIR/manifest.csv: shot, build SHA, build file, class (B = offline single-player engine, S = real online clients), frames, preset, notes.
   Scene fields: loadout (loadouts/<name>.json), hero {name,template,look}, at [x,y], hour, zoom, war, spawn [{type,dx,dy,scale}], route [[x,y]...], dolly [[x,y]...] (camera slide),
   run, seconds, ui (keep the HUD), class, note. Pass NODE_PATH=$(npm root -g) if playwright is installed globally. */
const fs = require('fs'), path = require('path'), { Cap } = require('./lib/capture');
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
(async () => {
  const sf = a.find(x => x.endsWith('.json')); if (!sf) { console.error('usage: run-scene.js scene.json [--preset hd] [--out DIR]'); process.exit(2); }
  const sc = JSON.parse(fs.readFileSync(sf, 'utf8')), out = arg('out', '/tmp/trailer-out'), lo = sc.loadout ? JSON.parse(fs.readFileSync(path.join(__dirname, 'loadouts', sc.loadout + '.json'), 'utf8')) : null;
  const c = await Cap.open({ preset: arg('preset', sc.preset || 'hd'), fps: +arg('fps', sc.fps || 30) });
  const hero = Object.assign({}, lo && { name: lo.name, template: lo.template, look: lo.look }, sc.hero || {});
  await c.newHero(hero); await c.seed(sc.seed || 1); if (lo) { const r = await c.dress(lo); const bad = r.filter(x => x.error || x.worn === false); if (bad.length) console.warn('loadout problems:', JSON.stringify(bad)); }
  if (sc.at) await c.tp(sc.at[0], sc.at[1]); if (sc.hour !== undefined) await c.hour(sc.hour); if (sc.zoom) await c.zoom(sc.zoom);
  await c.settle(30, 100);
  for (const s of sc.spawn || []) await c.spawn(s.type, s.dx, s.dy, s);
  if (sc.war) await c.war(true);
  await c.hud(!!(sc.ui || arg('ui', false)));
  await c.eval('__TR.audio.length = 0; __TR.t0 = __TR.vt');   // the audio log starts with the first filmed frame
  const dir = path.join(out, sc.id); fs.rmSync(dir, { recursive: true, force: true });
  let frames; const t0 = Date.now();
  if (sc.route) { fs.mkdirSync(dir, { recursive: true }); let n = 0; await c.walkRoute(sc.route, { run: sc.run, maxSec: sc.seconds || 40, cb: async () => { n++; await c.grab(path.join(dir, `frame_${String(n).padStart(5, '0')}.jpg`)); } }); frames = n; }
  else if (sc.dolly) frames = await c.dolly(dir, sc.dolly, sc.seconds || 5);
  else frames = await c.film(dir, sc.seconds || 5);
  fs.writeFileSync(path.join(out, sc.id + '.audio.json'), JSON.stringify({ t0: await c.eval('__TR.t0'), fps: c.fps, events: await c.audioLog() }));
  const m = path.join(out, 'manifest.csv'); if (!fs.existsSync(m)) fs.writeFileSync(m, 'shot,sha,build,class,frames,fps,preset,errors,note\n');
  fs.appendFileSync(m, [sc.id, c.sha.slice(0, 10), c.build, sc.class || 'B', frames, c.fps, c.preset, c.errors.length, JSON.stringify(sc.note || '')].join(',') + '\n');
  console.log(`${sc.id}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s → ${dir}${c.errors.length ? '  PAGE ERRORS: ' + c.errors.slice(0, 3).join(' | ') : ''}`);
  await c.close();
})().catch(e => { console.error(e); process.exit(1); });
