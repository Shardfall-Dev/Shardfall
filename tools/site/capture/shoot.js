#!/usr/bin/env node
/* Website screenshot harness (task S4-2). Dev tool: nothing here ships to players.
   node tools/site/capture/shoot.js [--only id,id] [--out DIR] [--preset qhd] [--list]
   Reads shots.json (one named recipe per shot), drives the real built game through tools/trailer/lib/capture.js (virtual clock,
   same __SF staging hooks the browser suites use), and writes per shot: DIR/shots/<id>.png (original, never deployed),
   DIR/web/<id>-{1600,800,400}.webp and DIR/records.json (the record format of site/content/screenshots.json: build, commit, UTC time,
   method, staged flag and staging note). Genuine engine frames only; no brand text is drawn by the canvas and the browser bar is never filmed.
   Needs node + playwright (NODE_PATH=$(npm root -g)), Chromium (CHROME), Pillow for the web sizes (tools/site/capture/webp.py). */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { Cap, PRESETS, ROOT } = require('../../trailer/lib/capture');
PRESETS.deck = { w: 1280, h: 800, dsf: 1, out: '1280x800' };            // Steam Deck screen
PRESETS.phone3 = { w: 844, h: 390, dsf: 3, out: '2532x1170', mobile: true };  // phone landscape at device scale 3
const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : true); };
const SHOTS = JSON.parse(fs.readFileSync(arg('shots', path.join(__dirname, 'shots.json')), 'utf8'));
const only = arg('only', '') ? String(arg('only')).split(',') : null, out = arg('out', '/tmp/site-shots');
if (arg('list', false)) { for (const s of SHOTS) console.log(s.id.padEnd(34), s.chapter.padEnd(12), s.status || 'capture', s.title); process.exit(0); }

async function one(s, cfg) {
  const c = await Cap.open({ preset: s.preset || cfg.preset });
  try {
    const lo = s.loadout ? JSON.parse(fs.readFileSync(path.join(__dirname, 'loadouts', s.loadout + '.json'), 'utf8')) : null;   // gear sets live in tools/site/capture/loadouts (trailer loadout format)
    await c.newHero(Object.assign({ name: 'Aldric', template: 'swordsman', town: 'abeerdoom' }, lo ? { name: lo.name, template: lo.template, look: lo.look } : {}, s.hero || {}));
    await c.seed(s.seed || 7);
    if (lo) { const r = await c.dress(lo); const bad = r.filter(x => x.error || x.worn === false); if (bad.length) console.warn(s.id, 'loadout problems', JSON.stringify(bad)); }
    for (const e of s.pre || []) await c.eval(e);                       // staging expressions, run before moving (page context, __SF available)
    if (s.at) await c.tp(s.at[0], s.at[1]);
    if (s.hour !== undefined) await c.hour(s.hour);
    if (s.zoom) await c.zoom(s.zoom);
    await c.settle(s.settle || 40, 50);                                  // lets crowds, lights and sprites reach a natural state
    for (const m of s.spawn || []) { const r = await c.spawn(m.type, m.dx, m.dy, m); await c.eval(id => { (window.__sp = window.__sp || []).push(id); }, r && r.id); }   // window.__sp[i]: ids of the creatures placed, for staging expressions
    if (s.war) await c.war(true);
    if (s.pieces) await c.eval(v => { window.__HOUSE_PIECES = v; }, s.pieces);   // furniture list for stage/house.js: [id, dx, dy, turns]
    if (s.postFile) { const r = await c.eval(fs.readFileSync(path.join(__dirname, 'stage', s.postFile), 'utf8')); if (!r || r.error) throw new Error(s.id + ' staging: ' + JSON.stringify(r)); }
    for (const e of s.post || []) await c.eval(e);                       // after spawns (open a window, set a pose)
    if (s.waitFor) for (let i = 0; i < 300 && !(await c.eval(s.waitFor)); i++) await c.step();   // e.g. a spell is held and ready
    await c.settle(s.after === undefined ? 30 : s.after, 50);
    for (const e of s.post2 || []) await c.eval(e);                      // second beat (release a held spell, loose an arrow)
    for (let i = 0; i < (s.frames || 0); i++) await c.step();
    if (s.hud) await c.eval(([log, hint]) => { const st = document.createElement('style'); st.textContent = (log ? '#log{display:none !important}' : '') + (hint ? '' : '#gph{display:none !important}'); document.head.appendChild(st); }, [!s.keeplog, !!s.keephint]);   // the welcome text and the keyboard hint are not part of a shot (the gamepad shot keeps its hint)   // the new-character welcome text is not a shot
    if (s.css) await c.eval(css => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }, s.css);
    await c.hud(!!s.hud);
    await c.step(); await c.page.waitForTimeout(150);
    const file = path.join(out, 'shots', s.id + '.png'); fs.mkdirSync(path.dirname(file), { recursive: true });
    if (s.hud) fs.writeFileSync(file, await c.page.screenshot({ type: 'png' }));
    else fs.writeFileSync(file, Buffer.from((await c.eval(() => document.getElementById('c').toDataURL('image/png'))).split(',')[1], 'base64'));
    return { build: c.build, commit: c.sha, errors: c.errors.slice(0, 3) };
  } finally { await c.close(); }
}
(async () => {
  const cfg = { preset: arg('preset', 'qhd') }, recs = [], recFile = path.join(out, 'records.json');
  fs.mkdirSync(out, { recursive: true });
  const old = fs.existsSync(recFile) ? JSON.parse(fs.readFileSync(recFile, 'utf8')) : [];
  const keep = Object.fromEntries(old.map(r => [r.id, r]));
  for (const s of SHOTS) {
    if (only && !only.includes(s.id)) continue;
    if (s.alias) { keep[s.id] = { id: s.id, alias: s.alias, title: s.title, chapter: s.chapter, caption: s.caption }; continue; }
    if (s.status && s.status !== 'capture') { keep[s.id] = { id: s.id, title: s.title, chapter: s.chapter, status: s.status, note: s.note || '' }; continue; }
    const t = Date.now(); let r;
    try { r = await one(s, cfg); } catch (e) { console.error(s.id, 'FAILED', e.message); continue; }
    keep[s.id] = { id: s.id, file: `shots/${s.id}`, title: s.title, place: s.place, caption: s.caption, chapter: s.chapter, build: r.build, commit: r.commit.slice(0, 10),
      captured_utc: new Date().toISOString().slice(0, 19) + 'Z', method: s.method || 'playwright-offline', staged: !!s.staged, staging_note: s.staging || '', hud: !!s.hud, label: s.label || '', crop: s.crop || null, figure: !!s.figure, errors: r.errors.length };
    console.log(s.id, ((Date.now() - t) / 1000).toFixed(1) + 's', r.errors.length ? 'PAGE ERRORS ' + r.errors.join(' | ') : '');
    fs.writeFileSync(recFile, JSON.stringify(Object.values(keep), null, 1));
  }
  fs.writeFileSync(recFile, JSON.stringify(Object.values(keep), null, 1));
})().catch(e => { console.error(e); process.exit(1); });
