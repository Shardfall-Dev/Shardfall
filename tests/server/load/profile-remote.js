/* 2026-12-23: a processor profile of a RUNNING server, taken on its own machine: where the time goes there, which another machine cannot
   show (staging reads memory about five times slower than the development box). Plain node, nothing installed or written; it is sent
   through `flyctl ssh console` by load-staging.yml (input `profile_after`), or run beside a local server:
       node tests/server/load/profile-remote.js <seconds>
   It finds the server's process, opens node's inspector in it with SIGUSR1 (127.0.0.1 only), samples, closes the inspector again and
   prints function names and shares, nothing of the game's data. */
'use strict';
const fs = require('fs');
const secs = Number(process.env.PROFILE_SECONDS || process.argv[2] || 60), PORT = 9229;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function serverPid() {
  for (const p of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(p) || +p === process.pid) continue;
    let a; try { a = fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').split('\0'); } catch { continue; }
    if (/(^|\/)node$/.test(a[0]) && a.some(x => /server\/src\/index\.ts$/.test(x))) return +p;
  }
  return Number(process.env.SERVER_PID) || 0;
}
(async () => {
  const pid = serverPid(); if (!pid) throw new Error('no server process here');
  process.kill(pid, 'SIGUSR1');
  let url = null;
  for (let i = 0; i < 40 && !url; i++) { await sleep(250); try { url = (await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json())[0].webSocketDebuggerUrl; } catch { /* not open yet */ } }
  if (!url) throw new Error('the inspector did not open');
  const ws = new WebSocket(url), wait = new Map(); let id = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('inspector socket')); });
  ws.onmessage = m => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const call = (method, params) => new Promise((ok, no) => { const n = ++id; wait.set(n, d => d.error ? no(new Error(method + ': ' + d.error.message)) : ok(d.result)); ws.send(JSON.stringify({ id: n, method, params })); });
  let profile;
  try {
    await call('Profiler.enable'); await call('Profiler.setSamplingInterval', { interval: 1000 }); await call('Profiler.start');
    await sleep(secs * 1000);
    profile = (await call('Profiler.stop')).profile;
  } finally {
    // closes the inspector a second after this script has let go of it: closing waits for whoever is connected, and the game must not wait.
    // `require` exists only while the line itself runs, so it is taken here, and nothing in the timer may throw: it runs inside the server
    await call('Runtime.evaluate', { expression: "(() => { const i = require('node:inspector'); setTimeout(() => { try { i.close(); } catch {} }, 1000).unref(); })()", includeCommandLineAPI: true }).catch(() => {});
    try { ws.close(); } catch { /* closed */ }
  }
  const nodes = new Map(profile.nodes.map(n => [n.id, n])), self = new Map(); let all = 0;
  profile.samples.forEach((s, i) => { const d = Math.max(0, profile.timeDeltas[i]); self.set(s, (self.get(s) || 0) + d); all += d; });
  const key = n => { const c = n.callFrame; return (c.functionName || '(anonymous)') + ' ' + c.url.replace(/\?.*$/, '').split('/').slice(-2).join('/') + ':' + (c.lineNumber + 1) + ':' + (c.columnNumber + 1); };
  const own = new Map(), incl = new Map();
  const walk = (n, above) => { const k = key(n), first = !above.has(k); if (first) above.add(k); let t = self.get(n.id) || 0; own.set(k, (own.get(k) || 0) + t); for (const c of n.children || []) t += walk(nodes.get(c), above); if (first) { above.delete(k); incl.set(k, (incl.get(k) || 0) + t); } return t; };
  walk(profile.nodes[0], new Set());
  const print = (name, m, n) => { console.log('PROFILE ' + name); for (const [k, t] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log((100 * t / all).toFixed(2) + '\t' + k); };
  console.log('PROFILE of ' + (all / 1e6).toFixed(1) + ' s, ' + profile.samples.length + ' samples');
  print('own share %', own, 90); print('with everything called %', incl, 90); console.log('PROFILE end');
})().then(() => process.exit(0), e => { console.log('PROFILE failed: ' + e.message); process.exit(1); });
