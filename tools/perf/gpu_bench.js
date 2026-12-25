// node tools/perf/gpu_bench.js <browser.exe> <game.html> [WxH@scale] : how long the game's drawing takes on this computer's graphics chip, step by step.
// Opens the browser invisibly (headless) with a throw-away profile, never touches the user's own browser. Needs Node 22+, nothing else.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
const [exe, html, vp = '2560x1600@1.5'] = process.argv.slice(2), [W, H, S] = vp.split(/[x@]/).map(Number), sleep = ms => new Promise(r => setTimeout(r, ms));
// the game keeps its insides private: a copy of the page gets one hook, so a step can be switched
const copy = path.join(os.tmpdir(), 'sfbench-page.html'), hook = 'window.__DETL = {'; { const s = fs.readFileSync(html, 'utf8'); if (s.split(hook).length !== 2) throw new Error('no hook point in ' + html); fs.writeFileSync(copy, s.replace(hook, 'window.__EV = s => eval(s); ' + hook)); }
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sfbench-')), extra = (process.env.BENCH_ARGS || '').split(' ').filter(Boolean);
const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--allow-file-access-from-files', '--enable-precise-memory-info', ...extra, 'about:blank'];
// each step adds to the one before it
const STEPS = [['as v0.332 draws it', ''], ['calmer water', 'WTR.on = !!WTR.g; VFX.dens = .5'], ['water off', 'WTR.on = false'], ['no mist', 'DAYL.G.off = 1'], ['no long shadows, no tint', 'DAYL.G.off = 2'], ['simple light', "SETTINGS.light = 'simple'"], ['snow off', 'SETTINGS.snow = false'],
  ['picture a third closer', '{ const o = SIM.backBuffer; SIM.backBuffer = (...a) => o(...a) * 1.34; resize(); }']];
(async () => {
  const p = spawn(exe, args, { stdio: 'ignore' }); let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(200); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { } }
  try {
    const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const wait = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
    const cdp = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (s, raw) => { if (!raw) s = `__EV(${JSON.stringify(s)})`; const r = await cdp('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) console.log('  !', (r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text); return r.result.result && r.result.result.value; };
    await cdp('Emulation.setDeviceMetricsOverride', { width: Math.round(W / S), height: Math.round(H / S), deviceScaleFactor: S, mobile: false });
    console.log('graphics:', await ev(`(() => { const o = []; for (const p of ['default', 'high-performance']) { const g = document.createElement('canvas').getContext('webgl', { powerPreference: p }); const x = g && g.getExtension('WEBGL_debug_renderer_info'); o.push(p + ': ' + (g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'none')); } return o.join(' | '); })()`, true));
    await cdp('Page.navigate', { url: pathToFileURL(copy).href + '?weather=clear' }); await sleep(3000);
    for (let i = 0; i < 60 && !(await ev("!!(window.__CC && document.querySelector('[data-c=new]'))", true)); i++) await sleep(500);
    await ev("__CC.quick({ name: 'Bench', template: 'warrior' })"); await sleep(20000);
    const places = [['Abeerdoom', null], ['Mynoc shore', [1388, 392]]];
    for (const [name, at] of places) {
      if (at) { await ev(`P.x = ${at[0]}; P.y = ${at[1]}`); await sleep(12000); }
      console.log(`${name}, ${vp}, screen canvas ${await ev("cv.width + 'x' + cv.height")}, back buffer ${await ev("LB.width + 'x' + LB.height")}`);
      for (const [n, code] of STEPS) {
        if (code) await ev(code); await sleep(700);
        const r = await ev(`(async () => { const t = [], js = []; const a = performance.now(); let l = a; while (performance.now() - a < 4000) { await new Promise(requestAnimationFrame); const q = performance.now(); t.push(q - l); l = q; } t.sort((x, y) => x - y); const at = p => +t[Math.floor((t.length - 1) * p)].toFixed(1); return [(t.length / 4).toFixed(0), at(.5), at(.9), at(.99)]; })()`);
        if (r) console.log(`  ${n.padEnd(26)} ${r[0].padStart(4)} frames a second | frame ms: median ${r[1]}, one in ten over ${r[2]}, one in a hundred over ${r[3]}`);
      }
      await ev("VFX.dens = 1; WTR.on = !!WTR.g; DAYL.G.off = 0; SETTINGS.light = 'full'; SETTINGS.snow = true"); await ev("{ const o = SIM.backBuffer; SIM.backBuffer = (...a) => o(...a) / 1.34; resize(); }");
    }
    ws.close();
  } catch (e) { console.log('failed:', e); }
  p.kill(); await sleep(1500); try { fs.rmSync(prof, { recursive: true, force: true }); fs.rmSync(copy); } catch { }
  process.exit(0);
})();
