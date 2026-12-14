/* Trailer capture harness (dev tool, never shipped). Drives the real built game in headless Chromium on a virtual clock, so a shot is
   a script: place the hero, set the hour, dress them from a loadout, spawn creatures, walk a route, and every video frame is one exact
   1/fps step. Genuine engine footage only: the page is the real game; staging goes through the same __SF hooks the browser suites use.
   Usage: const { Cap } = require('./lib/capture'); const c = await Cap.open({ preset: 'hd', fps: 30 }); await c.newHero({...}); ...
   Needs: node + playwright (NODE_PATH=$(npm root -g) if it is installed globally), a built Shardfall_vX.Y.html in the repo root. */
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../../..');
const PRESETS = {   // CSS viewport x device scale = output pixels (the game caps its pixel ratio at 3)
  hd:  { w: 800,  h: 450, dsf: 2.4, out: '1920x1080' },   // composition reference: shoot at this one, the others show a little more or less world
  qhd: { w: 854,  h: 480, dsf: 3,   out: '2562x1440' },   // crop to 2560x1440 in the encode
  uhd: { w: 1280, h: 720, dsf: 3,   out: '3840x2160' },
  phone: { w: 844, h: 390, dsf: 2.4, out: '2026x936', mobile: true },
};
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css' };
function newestBuild() { const f = fs.readdirSync(ROOT).filter(n => /^Shardfall_v\d+\.\d+\.html$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); return f[f.length - 1]; }
function sha() { try { return cp.execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch (e) { return 'unknown'; } }
function serve() {   // static server for the repo root (the web build loads its sounds from assets/audio/web, which file:// cannot do)
  return new Promise(res => { const s = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
    s.listen(0, '127.0.0.1', () => res({ server: s, url: 'http://127.0.0.1:' + s.address().port })); });
}
const HIDE_CSS = 'body > *:not(#c):not(script):not(style){visibility:hidden !important} #c{visibility:visible !important}';

class Cap {
  static async open(o = {}) {
    const { chromium } = require('playwright'), pr = PRESETS[o.preset || 'hd'];
    const { server, url } = await serve(), build = o.build || newestBuild();
    const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'] });
    const ctx = await browser.newContext({ viewport: { width: pr.w, height: pr.h }, deviceScaleFactor: pr.dsf, isMobile: !!pr.mobile, hasTouch: !!pr.mobile });
    await ctx.addInitScript({ path: path.join(__dirname, 'clock-init.js') });
    const page = await ctx.newPage(), c = new Cap(); Object.assign(c, { browser, ctx, page, server, url, build, preset: o.preset || 'hd', pr, fps: o.fps || 30, sha: sha(), errors: [], n: 0 });
    page.on('pageerror', e => c.errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) c.errors.push(m.text()); });
    await page.goto(`${url}/${build}`); await c.settle(8);
    return c;
  }
  /* run n virtual frames with short real pauses so images and audio can decode between them */
  async settle(n = 4, real = 60) { for (let i = 0; i < n; i++) { await this.page.evaluate('__TR.tick(1000/30)'); await this.page.waitForTimeout(real); } }
  async newHero(o = {}) {   // a fresh veteran character through the real creator path (never a Greenhand, so no green name)
    const p = this.page; await p.evaluate('localStorage.clear()'); await p.reload(); await this.settle(6);
    await p.evaluate(o => __CC.quick(o), Object.assign({ name: 'Aldric', template: 'swordsman', town: 'quay' }, o)); await this.settle(10);
    await p.keyboard.press('Shift'); await this.settle(4);   // a key press is the gesture that lets the page's audio run (the engine's own unlock)
    await this.hud(false); await p.evaluate(s => { const st = document.createElement('style'); st.id = 'trhide'; st.textContent = s; st.disabled = true; document.head.appendChild(st); }, HIDE_CSS);
    await this.hud(false);
  }
  /* seed the game's random stream (combat rolls, spawns, ambience) so the same script gives the same frames */
  async seed(n = 1) { await this.page.evaluate(n => { let a = n >>> 0; __SF.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }); }, n); }
  async hud(show) { await this.page.evaluate(s => { const st = document.getElementById('trhide'); if (st) st.disabled = !!s; }, show); this.hudOn = !!show; }
  async eval(fn, arg) { return this.page.evaluate(fn, arg); }
  /* ---- staging (all through __SF) ---- */
  async tp(x, y) { await this.page.evaluate(([x, y]) => { const S = __SF; S.P.x = x; S.P.y = y; S.JOY.on = false; S.update(.01); }, [x, y]); }
  async hour(h) { await this.page.evaluate(h => { const S = __SF; S.WS.clock.setHour(S.GT, h); }, h); }
  async spawn(type, dx = 3, dy = 0, o = {}) { return this.page.evaluate(([t, dx, dy, o]) => { const m = __SF.spawnMon(t, dx, dy); if (!m) return null; if (o.scale) m.scale = o.scale; if (o.hostile !== false) { m.target = __SF.P; m.state = 'chase'; } if (o.name) m.name = o.name; return { x: m.x, y: m.y, id: m.id }; }, [type, dx, dy, o]); }
  async war(on = true) { await this.page.evaluate(on => __SF.setWar ? __SF.setWar(on) : null, on); }
  async heroPos() { return this.page.evaluate(() => ({ x: __SF.P.x, y: __SF.P.y, hp: __SF.P.hp })); }
  /* loadout: { name, items: [{ id, material, quality, dye }], keep: false } → makes the pieces and wears them (wearing needs the real item ids) */
  async dress(lo) { return this.page.evaluate(lo => { const S = __SF, SF = S.SF, P = S.P, out = []; if (lo.stats && SF.STATS) Object.assign(SF.STATS.natural(P), lo.stats), Object.assign(P, lo.stats);   // staged strength (a veteran's), so heavy showcase armour can be worn
      for (const it of lo.items || []) { const o = Object.assign({ origin: 'npc' }, it.material ? { material: it.material } : {}, it.quality ? { quality: it.quality } : {});
        let m; try { m = SF.EQ.make(it.id, o); } catch (e) { out.push({ id: it.id, error: String(e.message) }); continue; }
        if (it.dye) m.dye = it.dye; SF.addItem(P.pack, m); S.equipUid(m.uid); out.push({ id: it.id, worn: !!Object.values(P.equip).find(v => v && v.uid === m.uid) }); }
      return out; }, lo); }
  /* walk the hero along a route like a player on the stick: [[x,y],...] world points, run: true to sprint; frames are taken by cb each tick */
  async walkRoute(route, { run = false, maxSec = 40, cb } = {}) {
    for (const [x, y] of route) { for (let i = 0; i < this.fps * maxSec; i++) {
        const d = await this.page.evaluate(([x, y, run]) => { const S = __SF, P = S.P, a = S.screenOf(P), b = S.screenOf({ x, y }), dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(x - P.x, y - P.y);
          if (dist < .7) { S.JOY.on = false; return dist; } const m = Math.hypot(dx, dy) || 1; S.JOY.on = true; S.JOY.x0 = 0; S.JOY.y0 = 0; S.JOY.x = dx / m * 60; S.JOY.y = dy / m * 60; P.sprintOn = !!run; return dist; }, [x, y, run]);
        if (d < .7) break; await this.step(); if (cb) await cb(this); } }
    await this.page.evaluate(() => { __SF.JOY.on = false; __SF.P.sprintOn = false; });
  }
  /* ---- frames ---- */
  async step() { await this.page.evaluate(`__TR.tick(${1000 / this.fps})`); }
  async grab(file) {   // JPEG of the canvas (HUD hidden) or of the whole page (HUD shown)
    let buf; if (this.hudOn) buf = await this.page.screenshot({ type: 'jpeg', quality: 93 });
    else buf = Buffer.from((await this.page.evaluate(() => document.getElementById('c').toDataURL('image/jpeg', .93))).split(',')[1], 'base64');
    fs.writeFileSync(file, buf); return buf.length;
  }
  /* film `sec` seconds into dir (frame_00001.jpg ...), calling cb(c, i) before each frame; returns the frame count */
  async film(dir, sec, cb) { fs.mkdirSync(dir, { recursive: true }); const n = Math.round(sec * this.fps); for (let i = 0; i < n; i++) { if (cb) await cb(this, i, n); await this.step(); await this.grab(path.join(dir, `frame_${String(i + 1).padStart(5, '0')}.jpg`)); } return n; }
  async audioLog() { return this.page.evaluate(() => __TR.audio); }
  async close() { await this.browser.close(); this.server.close(); }
}
module.exports = { Cap, PRESETS, ROOT, newestBuild, sha };
/* dolly: the camera always centres on the hero, so a camera move is the hero's position slid along a polyline (world points) over `sec` seconds,
   eased in and out. The hero stays in frame while sliding; for a shot of scenery without the hero, put them far from the lens' subject. */
Cap.prototype.dolly = async function (dir, pts, sec, cb) { fs.mkdirSync(dir, { recursive: true }); const n = Math.round(sec * this.fps), seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), tot = seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, e = u * u * (3 - 2 * u); let d = e * tot, k = 0; while (k < seg.length - 1 && d > seg[k]) { d -= seg[k]; k++; } const f = seg[k] ? d / seg[k] : 0, a = pts[k], b = pts[k + 1];
    await this.page.evaluate(([x, y]) => { const S = __SF; S.P.x = x; S.P.y = y; }, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); if (cb) await cb(this, i, n);
    await this.step(); await this.grab(path.join(dir, `frame_${String(i + 1).padStart(5, '0')}.jpg`)); } return n; };
/* zoom: the game's own Zoom button cycles .5 → .7 → 1 → 1.3 (ACT.zoom); this steps it to the wanted level */
Cap.prototype.zoom = async function (z) { for (let i = 0; i < 4; i++) { const cur = await this.page.evaluate(() => __SF.ZOOM); if (Math.abs(cur - z) < .01) return cur; await this.page.evaluate(() => __SF.ACT.zoom()); } return this.page.evaluate(() => __SF.ZOOM); };
