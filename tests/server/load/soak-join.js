/* Launch PL-04 / gate G6: joins the segments of a 24 h soak on staging (.github/workflows/soak-staging.yml) into one verdict.
     node tests/server/load/soak-join.js <dir with load-staging-<run>-s1 … -s5/load-staging-soak.json>
   The realm keeps running between segments, so its memory and tick are judged over the whole day from the servers' own samples
   (series rssMB / heapMB / tickAvg, stamped from each report's startedAt). Prints Markdown, aggregates only; exits 1 on FAIL.
   It fails closed (QA audit 2026-12-17, LV09): the day is judged from each segment's raw samples, never from its ok flag alone.
     - segments: exactly s1 … sN (JOIN_SEGMENTS, 5), each once, each a soak report that passed, from the same target, build, rules,
       commit, machine, seed, mix and bot count (JOIN_BOTS, when given, must match what each segment asked for);
     - coverage: the hours in which the whole population was on and the realm healthy, counted only between samples no further
       apart than JOIN_MAX_SAMPLE_GAP_S (300), must reach JOIN_MIN_HOURS (20); a gap between segments over JOIN_MAX_SEGMENT_GAP_MIN
       (30) or segments that overlap fail;
     - every sample: health ok, tick p99 / command p99 / save depth / oldest save under the segment's own limits, every bot that is
       not a churner on (or all bots, for an older report), and the server's counters never going back (a restart);
     - memory and tick drift over the day as before.
   Limits (env): JOIN_MAX_HEAP_MB_H (heap slope over the second half, default 8 MB an hour), JOIN_MAX_RSS_GROWTH_MB (last hour
   over first hour, default 150), JOIN_MAX_TICK_DRIFT (last hour's tick avg ÷ first hour's, default 1.5), JOIN_MIN_HOURS (20),
   JOIN_SEGMENTS (5), JOIN_BOTS, JOIN_MAX_SAMPLE_GAP_S (300), JOIN_MAX_SEGMENT_GAP_MIN (30), JOIN_UPTIME_SLACK_S (120: the server's uptime must keep pace with the clock
   across every sample, so a restart between samples is seen), JOIN_MAX_SHORT_SHARE (0.01: samples
   with bots missing, beyond which the day fails even if the hours are there). The negative controls are in
   tests/server/unit/load-verdict.test.ts. */
'use strict';
const fs = require('fs'), path = require('path');

const fin = x => typeof x === 'number' && Number.isFinite(x);
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const f1 = (x, d = 1) => (x == null || Number.isNaN(x) ? '-' : (+x).toFixed(d));

function limitsFrom(env) {
  return { heap: +(env.JOIN_MAX_HEAP_MB_H || 8), rss: +(env.JOIN_MAX_RSS_GROWTH_MB || 150), drift: +(env.JOIN_MAX_TICK_DRIFT || 1.5), hours: +(env.JOIN_MIN_HOURS || 20),
    segments: +(env.JOIN_SEGMENTS || 5), bots: env.JOIN_BOTS ? +env.JOIN_BOTS : null, sampleGapS: +(env.JOIN_MAX_SAMPLE_GAP_S || 300),
    segmentGapMin: +(env.JOIN_MAX_SEGMENT_GAP_MIN || 30), shortShare: +(env.JOIN_MAX_SHORT_SHARE || 0.01), uptimeSlackS: +(env.JOIN_UPTIME_SLACK_S || 120) };
}

function readDir(dir) {
  const files = [];
  (function walk(d) { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/load-staging-soak\.json$/.test(e.name)) files.push(p); } })(dir);
  return files.map(f => { let r = null, err = null; try { r = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err = String(e && e.message || e); }
    const m = /-s(\d+)(?:[\\/]|$)/.exec(path.dirname(f) + path.sep) || /-s(\d+)/.exec(f); return { file: f, tag: m ? 's' + m[1] : null, r, err }; });
}

/* segs: [{ tag: 's1', r: report }]; returns { ok, fails, lines, stats } */
function join(segsIn, L) {
  const fails = [], out = [];
  const segs = segsIn.map(s => ({ ...s, t0: s.r ? Date.parse(s.r.startedAt) : NaN }));
  for (const s of segs) {
    if (!s.r) { fails.push(`${s.tag || s.file}: report unreadable (${s.err || 'empty'})`); continue; }
    if (!s.tag) fails.push(`${s.file || '?'}: no segment tag (-sN) in its path`);
    if (!fin(s.t0)) fails.push(`${s.tag}: startedAt missing or not a date (${JSON.stringify(s.r.startedAt)})`);
  }
  const good = segs.filter(s => s.r && fin(s.t0)).sort((a, b) => a.t0 - b.t0);
  /* segments: s1 … sN, each once */
  const tags = segs.map(s => s.tag).filter(Boolean), dup = tags.filter((t, i) => tags.indexOf(t) !== i);
  if (dup.length) fails.push(`segments reported twice: ${[...new Set(dup)].join(', ')}`);
  const want = Array.from({ length: L.segments }, (_, i) => 's' + (i + 1)), lost = want.filter(t => !tags.includes(t)), extra = tags.filter(t => !want.includes(t));
  if (lost.length) fails.push(`segments missing: ${lost.join(', ')} (${new Set(tags).size} of ${L.segments} reported)`);
  if (extra.length) fails.push(`unexpected segments: ${[...new Set(extra)].join(', ')}`);
  const inOrder = good.map(s => s.tag).join(',') === want.filter(t => good.some(s => s.tag === t)).join(',');
  if (!inOrder) fails.push(`segments did not run in order (${good.map(s => s.tag).join(', ')})`);
  /* one realm, one release, one population */
  const ident = s => ({ mode: s.r.mode, target: s.r.target, host: s.r.targetInfo && s.r.targetInfo.host || null, build: s.r.targetInfo && s.r.targetInfo.release && s.r.targetInfo.release.build || null,
    rules: s.r.targetInfo && s.r.targetInfo.release && s.r.targetInfo.release.rules || null, commit: s.r.commit || null, machine: s.r.server && s.r.server.machine || null,
    seed: s.r.seed, mix: s.r.mixName || null, bots: s.r.asked && fin(s.r.asked.bots) ? s.r.asked.bots : null });
  for (const s of good) {
    const id = ident(s);
    if (id.mode !== 'soak') fails.push(`${s.tag}: not a soak report (mode ${JSON.stringify(id.mode)})`);
    if (id.target === 'hosted' && !(id.build && id.rules)) fails.push(`${s.tag}: the realm's release (build and rules) is unknown`);
    if (id.bots == null) fails.push(`${s.tag}: the report does not say how many bots it asked for`);
    else if (L.bots != null && id.bots !== L.bots) fails.push(`${s.tag}: asked for ${id.bots} bots, the soak for ${L.bots}`);
  }
  if (good.length) { const id0 = ident(good[0]);
    for (const s of good.slice(1)) { const id = ident(s); for (const k of Object.keys(id0)) if (JSON.stringify(id[k]) !== JSON.stringify(id0[k])) fails.push(`${s.tag}: ${k} ${JSON.stringify(id[k])} differs from ${good[0].tag}'s ${JSON.stringify(id0[k])}`); } }

  out.push('### Soak staging 24 h: segments', '', '| segment | started (UTC) | hours | full hours | bots on at end | tick avg | p99 | >50 ms | rss end | heap drift MB/h | Fly busy | balance end | throttle max | verdict |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const all = []; let covered = 0, botHours = 0, samples = 0, short = 0, prevEnd = null, prevTag = null, prevCounters = null;
  for (const s of good) {
    const r = s.r, w = (r.windows || [])[0] || null, lim = r.limits || {}, asked = r.asked && fin(r.asked.bots) ? r.asked.bots : null;
    if (!r.ok) { fails.push(`${s.tag}: the segment failed`); }
    for (const f of r.fails || []) fails.push(`${s.tag}: ${f}`);
    if (!w || w.invalid || !w.tick || !fin(w.tick.avgMs) || !fin(w.tick.p99Ms)) fails.push(`${s.tag}: no judged window (telemetry missing)`);
    else if (asked != null && w.bots !== asked) fails.push(`${s.tag}: ${w.bots} bots played of ${asked} asked for`);
    const series = (r.series || []).slice();
    if (series.length < 2) fails.push(`${s.tag}: ${series.length} samples (a segment needs at least 2)`);
    let segCovered = 0, prevAt = null, prevOk = false;
    for (let i = 0; i < series.length; i++) {
      const p = series[i]; samples++;
      const bad = ['t', 'connected', 'tickAvg', 'tickP99', 'rssMB', 'heapMB', 'saveDepth', 'cmdP99', 'errors'].filter(k => !fin(p[k]));
      if (bad.length) { fails.push(`${s.tag} sample ${i}: ${bad.join(', ')} missing or not a number`); prevOk = false; prevAt = null; continue; }
      const at = s.t0 + p.t * 1000;
      if (prevAt != null && at <= prevAt) fails.push(`${s.tag} sample ${i}: time goes back or stands still`);
      if (prevAt != null && (at - prevAt) / 1000 > L.sampleGapS) fails.push(`${s.tag}: ${f1((at - prevAt) / 60000, 1)} min without a sample before sample ${i} (> ${L.sampleGapS / 60} min)`);
      /* the realm's counters only grow while it runs: across samples and across segments */
      const c = { ticks: p.ticks, overruns: p.overruns, errors: p.errors, uptimeS: p.uptimeS };
      if (prevCounters) { const back = Object.keys(c).filter(k => fin(c[k]) && fin(prevCounters.c[k]) && c[k] < prevCounters.c[k]);
        if (back.length) fails.push(`${s.tag} sample ${i}: the server restarted (${back.map(k => `${k} ${prevCounters.c[k]} → ${c[k]}`).join(', ')}; previous sample in ${prevCounters.tag})`);
        /* the realm's uptime keeps pace with the clock: one that advanced less than the wall time (beyond the slack) started again in between */
        else if (fin(c.uptimeS) && fin(prevCounters.c.uptimeS) && (at - prevCounters.at) / 1000 - (c.uptimeS - prevCounters.c.uptimeS) > L.uptimeSlackS)
          fails.push(`${s.tag} sample ${i}: the server restarted (uptime advanced ${Math.round(c.uptimeS - prevCounters.c.uptimeS)} s in ${Math.round((at - prevCounters.at) / 1000)} s; previous sample in ${prevCounters.tag})`); }
      prevCounters = { c, tag: s.tag, at };
      const full = fin(p.steadyOf) && fin(p.steadyOn) ? p.steadyOn >= p.steadyOf : (asked != null ? p.connected >= asked : fin(p.bots) && p.connected >= p.bots);
      const healthy = p.healthOk !== false;
      if (!healthy) fails.push(`${s.tag} sample ${i}: /api/health not ok`);
      if (fin(lim.p99Ms) && p.tickP99 > lim.p99Ms) fails.push(`${s.tag} sample ${i}: tick p99 ${p.tickP99} ms > ${lim.p99Ms} ms`);
      if (fin(lim.avgMs) && p.tickAvg > lim.avgMs) fails.push(`${s.tag} sample ${i}: tick avg ${p.tickAvg} ms > ${lim.avgMs} ms`);
      if (fin(lim.cmdP99Ms) && p.cmdP99 > lim.cmdP99Ms) fails.push(`${s.tag} sample ${i}: command p99 ${p.cmdP99} ms > ${lim.cmdP99Ms} ms`);
      if (fin(lim.saveDepth) && p.saveDepth > lim.saveDepth) fails.push(`${s.tag} sample ${i}: save queue ${p.saveDepth} deep`);
      if (fin(lim.saveAgeMs) && fin(p.saveAgeMs) && p.saveAgeMs > lim.saveAgeMs) fails.push(`${s.tag} sample ${i}: a save waited ${p.saveAgeMs} ms`);
      if (!full) short++;
      const ok = full && healthy;
      if (prevAt != null && prevOk && ok && (at - prevAt) / 1000 <= L.sampleGapS) { segCovered += (at - prevAt) / 3.6e6; botHours += (at - prevAt) / 3.6e6 * p.connected; }
      prevAt = at; prevOk = ok;
      if (p.connected > 0) all.push({ h: (at - good[0].t0) / 3.6e6, rss: p.rssMB, heap: p.heapMB, tick: p.tickAvg, busy: p.flyBusy, avail: p.flyMemAvailMB });
    }
    covered += segCovered;
    /* between segments: no overlap, no long hole */
    const first = series.find(p => fin(p.t)), last = series.slice().reverse().find(p => fin(p.t));
    if (first && last) { const a = s.t0 + first.t * 1000, b = s.t0 + last.t * 1000;
      if (prevEnd != null) { if (a < prevEnd) fails.push(`${s.tag} overlaps ${prevTag} (starts ${f1((prevEnd - a) / 60000)} min before it ended)`);
        else if ((a - prevEnd) / 60000 > L.segmentGapMin) fails.push(`${f1((a - prevEnd) / 60000, 0)} min without bots between ${prevTag} and ${s.tag} (> ${L.segmentGapMin} min)`); }
      prevEnd = b; prevTag = s.tag; }
    out.push(`| ${s.tag} | ${new Date(s.t0).toISOString().slice(0, 16).replace('T', ' ')} | ${f1(r.seconds / 3600, 2)} | ${f1(segCovered, 2)} | ${w ? `${w.connectedAtEnd ?? '-'}/${w.bots ?? '-'}` : '-'} | ${f1(w && w.tick && w.tick.avgMs)} | ${f1(w && w.tick && w.tick.p99Ms)} | ${f1(((w && w.tick && w.tick.overrunShare) ?? NaN) * 100, 2)} % | ${f1(w && w.memory && w.memory.rssMB, 0)} MB | ${f1(w && w.drift && w.drift.heapMBPerHour)} | ${f1(w && w.fly && w.fly.busyAvg, 3)} | ${f1(w && w.fly && w.fly.balanceEnd, 0)} | ${f1(w && w.fly && w.fly.throttleMax, 3)} | ${r.ok ? 'pass' : 'FAIL'} |`);
  }
  const span = all.length ? all[all.length - 1].h - all[0].h : 0;
  const firstH = all.filter(p => p.h - all[0].h <= 1), lastH = all.filter(p => all[all.length - 1].h - p.h <= 1);
  const half = all.filter(p => p.h >= all[0].h + span / 2 && fin(p.heap));
  let slope = NaN;
  if (half.length >= 4) { const mx = mean(half.map(p => p.h)), my = mean(half.map(p => p.heap));
    slope = half.reduce((a, p) => a + (p.h - mx) * (p.heap - my), 0) / Math.max(1e-9, half.reduce((a, p) => a + (p.h - mx) ** 2, 0)); }
  const rssGrowth = mean(lastH.map(p => p.rss)) - mean(firstH.map(p => p.rss));
  const drift = mean(lastH.map(p => p.tick)) / Math.max(0.001, mean(firstH.map(p => p.tick)));
  const availMin = Math.min(...all.map(p => p.avail).filter(fin));
  if (!segs.length) fails.push('no segment reports found');
  if (!(covered >= L.hours)) fails.push(`the whole population played ${f1(covered, 2)} h in all, counting only time between close samples with every bot on and the realm healthy (< ${L.hours} h; first to last sample ${f1(span, 1)} h)`);
  if (samples && short / samples > L.shortShare) fails.push(`${short} of ${samples} samples had bots missing (> ${(L.shortShare * 100).toFixed(1)} %)`);
  if (slope > L.heap) fails.push(`heap grows ${f1(slope)} MB an hour over the second half of the day (> ${L.heap})`);
  if (rssGrowth > L.rss) fails.push(`rss ${f1(rssGrowth, 0)} MB higher in the last hour than in the first (> ${L.rss})`);
  if (drift > L.drift) fails.push(`ticks ${f1(drift, 2)}× slower in the last hour than in the first (> ${L.drift})`);
  out.push('', '### Whole day', '', `- the whole population played ${f1(covered, 2)} h (${f1(botHours, 0)} bot-hours) over ${good.length} segments, ${samples} samples (${short} with bots missing); first to last sample ${f1(span, 1)} h; machine ${good[0] && good[0].r.server && good[0].r.server.machine || '?'}`,
    `- tick avg first hour ${f1(mean(firstH.map(p => p.tick)))} ms, last hour ${f1(mean(lastH.map(p => p.tick)))} ms (×${f1(drift, 2)}, limit ${L.drift})`,
    `- rss first hour ${f1(mean(firstH.map(p => p.rss)), 0)} MB, last hour ${f1(mean(lastH.map(p => p.rss)), 0)} MB (+${f1(rssGrowth, 0)}, limit ${L.rss}); heap slope second half ${f1(slope)} MB/h (limit ${L.heap})`,
    `- Fly: CPU busy avg ${f1(mean(all.map(p => p.busy).filter(fin)), 3)}, memory available min ${Number.isFinite(availMin) ? f1(availMin, 0) + ' MB' : '-'}`,
    '', fails.length ? '**FAIL**' : '**PASS**', ...fails.slice(0, 60).map(f => '- ' + f), ...(fails.length > 60 ? [`- … and ${fails.length - 60} more`] : []));
  return { ok: !fails.length, fails, lines: out, stats: { covered, botHours, span, samples, short, segments: good.length } };
}

module.exports = { join, readDir, limitsFrom };

if (require.main === module) {
  const res = join(readDir(process.argv[2] || 'reports'), limitsFrom(process.env));
  console.log(res.lines.join('\n'));
  process.exit(res.ok ? 0 : 1);
}
