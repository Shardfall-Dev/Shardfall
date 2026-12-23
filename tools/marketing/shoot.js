#!/usr/bin/env node
/* Marketing video factory, step 1: film every shot of one episode from the real built game (dev tool, never shipped).
   node tools/marketing/shoot.js marketing/videos/<series>/<episode>.json [--work DIR] [--aspects land,vert] [--only shotId,shotId]
   Each shot is filmed twice on the virtual clock (tools/trailer/lib/capture.js): 'land' 1920x1080 and 'vert' 1080x1920, so the 9:16 cut is a
   real vertical view of the world, not a crop and never an upscale. Same seed and script, so both takes show the same action.
   Shot fields (a superset of tools/site/capture/shots.json recipes; "from": "<shots.json id>" copies one as the base):
     loadout (tools/site/capture/loadouts or tools/trailer/loadouts), hero {name,template,look}, at [x,y], hour, zoom (land) / vzoom (vert),
     pre [js], spawn [{type,dx,dy,scale,hostile,name}], war, arm (index into spawn: the hero attacks it, as a player double-click does),
     post [js] (window.__sp[i] = spawned ids), after (virtual frames after post), post2 [js], settle (virtual frames before filming), seconds, route [[x,y]..] + run, dolly [[x,y]..],
     beats [{at: seconds, js, hover: 'css@nth' | [x,y], press: 'Key'}] (staging and real mouse/keys during the take), hud (true: page with interface), staged ("how it was staged" or false), note.
   Output: WORK/<aspect>/<shot id>/frame_#####.jpg, WORK/<aspect>/<shot id>.audio.json, WORK/shots.json (what was filmed, with build + commit). */
const fs = require('fs'), path = require('path');
const { Cap, PRESETS, ROOT } = require('../trailer/lib/capture');
PRESETS.land = { w: 800, h: 450, dsf: 2.4, out: '1920x1080' };
// a tall take is filmed natively in portrait at the shape of the platform safe rectangle (compose.py SAFE, 810x1250 of the 1080x1920 frame): the phone layout, every HUD panel inside the window
PRESETS.vert = { w: 450, h: 694, dsf: 1.8, out: '810x1250' };
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const epFile = a.find(x => x.endsWith('.json')); if (!epFile) { console.error('usage: shoot.js episode.json [--work DIR]'); process.exit(2); }
const ep = JSON.parse(fs.readFileSync(epFile, 'utf8'));
if (ep.landView) PRESETS.land = Object.assign({ out: '1920x1080' }, ep.landView);   // e.g. {w:1280,h:720,dsf:1.5}: a computer window, not the 800x450 phone-sized one
if (ep.vertView) PRESETS.vert = Object.assign({ out: '1080x1920' }, ep.vertView);   // e.g. {w:720,h:1280,dsf:1.5}: a tall window wide enough for the computer interface (the default 450x800 is the phone layout)
const work = arg('work', path.join(ROOT, 'work', 'marketing', ep.slug)), aspects = String(arg('aspects', 'land,vert')).split(','), only = arg('only', '') ? String(arg('only')).split(',') : null;
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/site/capture/shots.json'), 'utf8'));
function loadout(name) {
  for (const d of ['tools/site/capture/loadouts', 'tools/trailer/loadouts']) { const f = path.join(ROOT, d, name + '.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); }
  throw new Error('no loadout ' + name);
}
function recipe(s) { const base = s.from ? SITE.find(x => x.id === s.from) : null; if (s.from && !base) throw new Error('no shots.json recipe ' + s.from); return Object.assign({}, base || {}, s); }

// real input during a take (Quick Bind and other hover-and-press features): hover "css selector@nth" or [x,y], press "Key", click "css@nth"
async function realInput(c, b) {
  const pg = c.page;
  if (b.hover) {
    let x, y; if (Array.isArray(b.hover)) [x, y] = b.hover; else { const [sel, n] = String(b.hover).split('@'); const bb = await pg.locator(sel).nth(+n || 0).boundingBox(); if (!bb) throw new Error('hover target not found: ' + b.hover); x = bb.x + bb.width / 2; y = bb.y + bb.height / 2; }
    await pg.mouse.move(x - 1, y - 1); await pg.mouse.move(x, y);
  }
  if (b.press) await pg.keyboard.press(b.press);
  if (b.click) { const [sel, n] = String(b.click).split('@'); const bb = await pg.locator(sel).nth(+n || 0).boundingBox(); if (!bb) throw new Error('click target not found: ' + b.click); await pg.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); }   // real mouse, no actionability wait (the page's rAF is virtual)
}
async function take(s, aspect) {
  const c = await Cap.open({ preset: aspect, fps: ep.fps || 30 });
  try {
    const lo = s.loadout ? loadout(s.loadout) : null;
    await c.newHero(Object.assign({ name: 'Aldric', template: 'swordsman', town: 'abeerdoom' }, lo ? { name: lo.name, template: lo.template, look: lo.look } : {}, s.hero || {}));
    await c.seed(s.seed || ep.seed || 7);
    // a tall take is a phone in portrait: keep the game's "Turn your phone sideways" gate out of the footage (a player can wave it away too)
    await c.eval(() => { const st = document.createElement('style'); st.textContent = '#rot{display:none !important}'; document.head.appendChild(st); });
    if (lo) { const r = await c.dress(lo); const bad = r.filter(x => x.error || x.worn === false); if (bad.length) console.warn(s.id, 'loadout problems', JSON.stringify(bad)); }
    for (const e of s.pre || []) await c.eval(e);
    if (s.at) await c.tp(s.at[0], s.at[1]);
    if (s.hour !== undefined) await c.hour(s.hour);
    const z = aspect === 'vert' ? (s.vzoom || s.zoom) : s.zoom; if (z) await c.zoom(z);
    await c.settle(s.settle === undefined ? 40 : s.settle, 50);
    await c.eval('window.__sp = []');
    for (const m of s.spawn || []) { const r = await c.spawn(m.type, m.dx, m.dy, m); await c.eval(id => window.__sp.push(id), r && r.id); }
    if (s.war) await c.war(true);
    if (s.arm !== undefined) await c.eval(i => { const S = __SF, m = S.ents.find(e => e.id === window.__sp[i]); return m ? S.armOn(m) : false; }, s.arm);
    if (s.pieces) await c.eval(v => { window.__HOUSE_PIECES = v; }, s.pieces);   // furniture list for the house stage file: [id, dx, dy, turns]
    if (s.postFile) { const r = await c.eval(fs.readFileSync(path.join(ROOT, 'tools/site/capture/stage', s.postFile), 'utf8')); if (!r || r.error) throw new Error(s.id + ' staging: ' + JSON.stringify(r)); }   // e.g. "house.js": raise a furnished player house through the game's own housing code
    for (const e of s.post || []) await c.eval(e);
    if (s.after) await c.settle(s.after, 20);   // virtual frames after post (as in shots.json), then post2
    for (const e of s.post2 || []) await c.eval(e);
    if (s.hud) await c.eval(() => { const st = document.createElement('style'); st.textContent = '#log{display:none !important} #gph{display:none !important}'; document.head.appendChild(st); });
    await c.hud(!!s.hud);
    if (s.hud && aspect === 'vert' && !a.includes('--no-edgecheck') && !s.allowCut) {   // safe-zone check: a HUD panel cut by the window edge would be cut in the video too
      const cut = await c.eval(() => { const vw = innerWidth, vh = innerHeight, out = [];
        for (const e of document.querySelectorAll('body *')) {
          if (e.tagName === 'CANVAS' || e.tagName === 'STYLE' || e.tagName === 'SCRIPT') continue;
          const cs = getComputedStyle(e); if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
          if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
          const r = e.getBoundingClientRect(); if (r.width < 24 || r.height < 24) continue;
          if (r.width >= vw - 2 && r.height >= vh - 2) continue;                       // full-window layers
          if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;  // wholly off screen: not in the video
          if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
        } return out; });
      if (cut && cut.length) { console.error(s.id + ': HUD panels cut by the portrait window edge (' + c.pr.w + 'x' + c.pr.h + '): ' + cut.slice(0, 8).join('; ') + '  (set "allowCut": true on the shot only if that is meant, or --no-edgecheck)'); process.exitCode = 3; throw new Error('safe-zone check failed'); }
    }
    await c.eval('__TR.audio.length = 0; __TR.t0 = __TR.vt');
    const dir = path.join(work, aspect, s.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const beats = (s.beats || []).slice().sort((x, y) => x.at - y.at), fps = c.fps, n = Math.round((s.seconds || 5) * fps);
    const beat = async (cc, i) => { while (beats.length && beats[0].at * fps <= i) { const b = beats.shift(); if (b.js) await cc.eval(b.js); await realInput(cc, b); } };
    let frames;
    if (s.route) {   // the hero walks the waypoints like a player on the stick (real walk animation, the camera follows; the stick sits off screen); filming stops at `seconds`
      let wp = 0; frames = 0;
      for (let i = 0; i < n; i++) {
        wp = await c.eval(([pts, wp, run]) => { const S = __SF, P = S.P; while (wp < pts.length && Math.hypot(pts[wp][0] - P.x, pts[wp][1] - P.y) < .7) wp++;
          if (wp >= pts.length) { S.JOY.on = false; P.sprintOn = false; return wp; }
          const a = S.screenOf(P), b = S.screenOf({ x: pts[wp][0], y: pts[wp][1] }), dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1;
          S.JOY.on = true; S.JOY.x0 = -9999; S.JOY.y0 = -9999; S.JOY.x = -9999 + dx / m * 60; S.JOY.y = -9999 + dy / m * 60; P.sprintOn = !!run; return wp; }, [s.route, wp, !!s.run]);
        await beat(c, i); await c.step(); await c.grab(path.join(dir, `frame_${String(i + 1).padStart(5, '0')}.jpg`)); frames++;
      }
      await c.eval(() => { __SF.JOY.on = false; __SF.P.sprintOn = false; });
    } else if (s.dolly) frames = await c.dolly(dir, s.dolly, s.seconds || 5, beat);
    else frames = await c.film(dir, s.seconds || 5, beat);
    fs.writeFileSync(path.join(work, aspect, s.id + '.audio.json'), JSON.stringify({ t0: await c.eval('__TR.t0'), fps, events: await c.audioLog() }));
    return { frames, build: c.build, commit: c.sha.slice(0, 10), errors: c.errors.slice(0, 3) };
  } finally { await c.close(); }
}
(async () => {
  fs.mkdirSync(work, { recursive: true });
  const recFile = path.join(work, 'shots.json'), rec = fs.existsSync(recFile) ? JSON.parse(fs.readFileSync(recFile, 'utf8')) : {};
  for (const raw of ep.shots) {
    if (only && !only.includes(raw.id)) continue;
    const s = recipe(raw);
    for (const asp of aspects) {
      const t = Date.now(), r = await take(s, asp);
      rec[s.id + '/' + asp] = { shot: s.id, aspect: asp, frames: r.frames, build: r.build, commit: r.commit, staged: s.staged || false, hud: !!s.hud, captured_utc: new Date().toISOString().slice(0, 19) + 'Z', errors: r.errors };
      console.log(`${s.id} ${asp}: ${r.frames} frames, ${((Date.now() - t) / 1000).toFixed(1)} s${r.errors.length ? '  PAGE ERRORS: ' + r.errors.join(' | ') : ''}`);
      fs.writeFileSync(recFile, JSON.stringify(rec, null, 1));
    }
  }
})().catch(e => { console.error(e); process.exit(1); });
