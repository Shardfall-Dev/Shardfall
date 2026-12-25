// how a computer's frames are judged, and which graphics chips count as built in (src/detail.js). node tests/perf/pc-pace.test.js
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../../src/detail.js'), 'utf8');
const cut = n => { const i = src.indexOf('function ' + n + '('), l = src.indexOf('\n}', i), one = src.indexOf('\n', i); return src.slice(i, src.slice(i, one).trimEnd().endsWith('}') ? one : l + 2); };
const { judge, kind } = new Function(cut('detlJudge') + '\n' + cut('gpuKind') + '\nreturn { judge: detlJudge, kind: gpuKind };')();
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const fill = (n, f) => Array.from({ length: n }, (_, i) => f(i)), same = (r, n, late) => r.n === n && !!r.late === late;
ok(same(judge(fill(120, () => 16.7), fill(120, () => 16.7), 1), 1, false), '60 Hz, every frame in time: nothing changes');
ok(same(judge(fill(280, () => 6.9), fill(280, () => 6.9), 1), 1, false), '144 Hz, every frame in time: all of them are drawn');
{ const g = fill(200, i => i % 3 ? 6.9 : 13.9); ok(same(judge(g, g, 1), 2, false), '144 Hz, uneven: every second refresh (72 a second), and nothing is taken away'); }
{ const g = fill(120, i => i % 5 ? 13.9 : 20.8); ok(judge(fill(240, () => 6.9), g, 2).n === 2, '144 Hz never goes under 60 a second by leaving refreshes out'); }
{ let n = 1; for (let k = 0; k < 9; k++) n = judge(fill(400, () => 4.17), fill(100, i => i % 3 ? n * 4.17 : n * 8.4), n).n; ok(n === 4, '240 Hz, uneven whatever is done: stops at 60 a second'); }
ok(same(judge(fill(120, () => 16.7), fill(30, () => 66.8), 4), 1, true), 'the window moved from a 240 Hz to a 60 Hz screen: every refresh is drawn again');
{ const g = fill(100, i => i % 4 ? 16.7 : 33.4), r = judge(g, g, 1); ok(same(r, 1, true) && !r.slow, '60 Hz, one frame in four late: lighter effects, not yet a closer picture'); }
{ const g = fill(60, () => 33.4), r = judge(g, g, 1); ok(same(r, 1, true) && r.slow, 'steadily 30 a second counts as slow'); }
{ const g = fill(118, i => i === 40 ? 180 : 16.7); ok(same(judge(g, g, 1), 1, false), 'one long hiccup is not a slow computer'); }
const A = (v, d) => `ANGLE (${v}, ${d} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
for (const [s, k] of [[A('Intel', 'Intel(R) UHD Graphics (0x0000A788)'), 'builtin'], [A('Intel', 'Intel(R) Iris(R) Xe Graphics (0x00009A49)'), 'builtin'], [A('Intel', 'Intel(R) Arc(TM) Graphics (0x00007D55)'), 'builtin'], [A('Intel', 'Intel(R) Arc(TM) A770 Graphics (0x000056A0)'), ''],
  [A('AMD', 'AMD Radeon(TM) Graphics (0x00001638)'), 'builtin'], [A('AMD', 'AMD Radeon 780M Graphics (0x000015BF)'), 'builtin'], [A('AMD', 'AMD Radeon RX 7800 XT (0x0000747E)'), ''], [A('NVIDIA', 'NVIDIA GeForce RTX 4090 Laptop GPU (0x00002757)'), ''],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'none'], [A('Microsoft', 'Microsoft Basic Render Driver (0x0000008C)'), 'none'], ['Apple GPU', ''], ['', '']]) ok(kind(s) === k, `${s || '(nothing said)'} → ${k || 'not built in'}`);
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
