/* Launch PL-04 / gate G6: joins the segments of a 24 h soak on staging (.github/workflows/soak-staging.yml) into one verdict.
     node tests/server/load/soak-join.js <dir with load-staging-<run>-s1 … -s5/load-staging-soak.json>
   The realm keeps running between segments, so its memory and tick are judged over the whole day from the servers' own samples
   (series rssMB / heapMB / tickAvg, stamped from each report's startedAt). Prints Markdown, aggregates only; exits 1 on FAIL.
   Limits (env): JOIN_MAX_HEAP_MB_H (heap slope over the second half, default 8 MB an hour), JOIN_MAX_RSS_GROWTH_MB (last hour
   over first hour, default 150), JOIN_MAX_TICK_DRIFT (last hour's tick avg ÷ first hour's, default 1.5), JOIN_MIN_HOURS (20). */
'use strict';
const fs = require('fs'), path = require('path');
const dir = process.argv[2] || 'reports';
const L = { heap: +(process.env.JOIN_MAX_HEAP_MB_H || 8), rss: +(process.env.JOIN_MAX_RSS_GROWTH_MB || 150), drift: +(process.env.JOIN_MAX_TICK_DRIFT || 1.5), hours: +(process.env.JOIN_MIN_HOURS || 20) };
const files = [];
(function walk(d) { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/load-staging-soak\.json$/.test(e.name)) files.push(p); } })(dir);
const segs = files.map(f => { const r = JSON.parse(fs.readFileSync(f, 'utf8')); const m = /-s(\d+)/.exec(f); return { tag: m ? 's' + m[1] : path.basename(path.dirname(f)), r, t0: Date.parse(r.startedAt) }; })
  .sort((a, b) => a.t0 - b.t0);
const out = [], fails = [];
const f1 = (x, d = 1) => (x == null || Number.isNaN(x) ? '-' : (+x).toFixed(d));
out.push('### Soak staging 24 h: segments', '', '| segment | started (UTC) | hours | bots on at end | tick avg | p99 | >50 ms | rss end | heap drift MB/h | Fly busy | balance end | throttle max | verdict |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const all = [];
for (const s of segs) {
  const w = (s.r.windows || [])[0] || {};
  out.push(`| ${s.tag} | ${new Date(s.t0).toISOString().slice(0, 16).replace('T', ' ')} | ${f1(s.r.seconds / 3600, 2)} | ${w.connectedAtEnd ?? '-'}/${w.bots ?? '-'} | ${f1(w.tick?.avgMs)} | ${f1(w.tick?.p99Ms)} | ${f1((w.tick?.overrunShare ?? NaN) * 100, 2)} % | ${f1(w.memory?.rssMB, 0)} MB | ${f1(w.drift?.heapMBPerHour)} | ${f1(w.fly?.busyAvg, 3)} | ${f1(w.fly?.balanceEnd, 0)} | ${f1(w.fly?.throttleMax, 3)} | ${s.r.ok ? 'pass' : 'FAIL'} |`);
  for (const f of s.r.fails || []) fails.push(`${s.tag}: ${f}`);
  for (const p of s.r.series || []) if (p.connected > 0) all.push({ h: (s.t0 + p.t * 1000 - segs[0].t0) / 3.6e6, rss: p.rssMB, heap: p.heapMB, tick: p.tickAvg, busy: p.flyBusy, avail: p.flyMemAvailMB });
}
const span = all.length ? all[all.length - 1].h - all[0].h : 0;
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const firstH = all.filter(p => p.h - all[0].h <= 1), lastH = all.filter(p => all[all.length - 1].h - p.h <= 1);
const half = all.filter(p => p.h >= all[0].h + span / 2 && typeof p.heap === 'number');
let slope = NaN;
if (half.length >= 4) { const mx = mean(half.map(p => p.h)), my = mean(half.map(p => p.heap));
  slope = half.reduce((a, p) => a + (p.h - mx) * (p.heap - my), 0) / Math.max(1e-9, half.reduce((a, p) => a + (p.h - mx) ** 2, 0)); }
const rssGrowth = mean(lastH.map(p => p.rss)) - mean(firstH.map(p => p.rss));
const drift = mean(lastH.map(p => p.tick)) / Math.max(0.001, mean(firstH.map(p => p.tick)));
const availMin = Math.min(...all.map(p => p.avail).filter(x => typeof x === 'number'));
if (segs.length < 5) fails.push(`only ${segs.length} of 5 segments reported`);
if (!(span >= L.hours)) fails.push(`bots played ${f1(span, 1)} h in all (< ${L.hours} h)`);
if (slope > L.heap) fails.push(`heap grows ${f1(slope)} MB an hour over the second half of the day (> ${L.heap})`);
if (rssGrowth > L.rss) fails.push(`rss ${f1(rssGrowth, 0)} MB higher in the last hour than in the first (> ${L.rss})`);
if (drift > L.drift) fails.push(`ticks ${f1(drift, 2)}× slower in the last hour than in the first (> ${L.drift})`);
out.push('', '### Whole day', '', `- bots played ${f1(span, 1)} h over ${segs.length} segments, ${all.length} samples; machine ${segs[0]?.r.server?.machine || '?'}`,
  `- tick avg first hour ${f1(mean(firstH.map(p => p.tick)))} ms, last hour ${f1(mean(lastH.map(p => p.tick)))} ms (×${f1(drift, 2)}, limit ${L.drift})`,
  `- rss first hour ${f1(mean(firstH.map(p => p.rss)), 0)} MB, last hour ${f1(mean(lastH.map(p => p.rss)), 0)} MB (+${f1(rssGrowth, 0)}, limit ${L.rss}); heap slope second half ${f1(slope)} MB/h (limit ${L.heap})`,
  `- Fly: CPU busy avg ${f1(mean(all.map(p => p.busy).filter(x => typeof x === 'number')), 3)}, memory available min ${Number.isFinite(availMin) ? f1(availMin, 0) + ' MB' : '-'}`,
  '', fails.length ? '**FAIL**' : '**PASS**', ...fails.map(f => '- ' + f));
console.log(out.join('\n'));
process.exit(fails.length ? 1 : 0);
