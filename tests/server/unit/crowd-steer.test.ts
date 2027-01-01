/* Two files of walkers meeting head on step round each other (shared/movement.js crowdSteer), whatever the phase of their clocks.
   Found 2027-01-01: 1 meeting in 60 went through someone (tests/world-smoke/crowdwalk.py failed now and then), half of them when the
   files were exactly in line: a companion just inside the edge of the way pushed as hard as one dead ahead, and the side a walker
   took was sometimes settled by that companion, so the two in each other's way both stepped the same way. */
import test from 'node:test';
import assert from 'node:assert/strict';
import M = require('../../../shared/movement');

function rng(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* k walkers abreast each way, `gap` apart, the other file `off` aside; the closest two of different files came, and did all get home */
function meet(rnd: () => number, k: number, gap: number, off: number, spd: number) {
  const W: any[] = []; for (let i = 0; i < k; i++) for (const [x, o] of [[-7, 0], [7, off]]) { const y = (i - (k - 1) / 2) * gap + o; W.push({ x: x + (rnd() - .5) * .1, y, gx: -x, gy: y, s: x, st: { quiet: rnd() * .2 } }); }
  let best = 99;
  for (let t = 0; t < 14; t += .05) {
    for (const e of W) {
      const dx = e.gx - e.x, dy = e.gy - e.y, l = Math.hypot(dx, dy); if (l < 1.5) continue;
      let ux = dx / l, uy = dy / l;
      if (!(t < e.st.quiet && !e.st.off)) {
        const buf: number[] = []; for (const o of W) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < M.crowdSeek(spd) && Math.hypot(o.x - e.gx, o.y - e.gy) >= M.CROWD.atGoal) buf.push(o.x, o.y);
        if (!buf.length && !e.st.off) e.st.quiet = t + M.CROWD.quiet; else [ux, uy] = M.crowdSteer(e.st, e.x, e.y, ux, uy, buf as any, buf.length / 2, t, .05, l - .6, spd);
      }
      const s = Math.min(l, spd * .05); e.x += ux * s; e.y += uy * s;
    }
    for (const a of W) for (const b of W) if (a.s < 0 && b.s > 0) best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return { best, home: W.every(e => Math.hypot(e.gx - e.x, e.gy - e.y) < 1.6) };
}
test('files of walkers never go through each other, in line or a little aside, at any pace', () => {
  const rnd = rng(7); let runs = 0;
  for (const k of [1, 2, 3]) for (const gap of [.9, 1.1, 1.3]) for (const off of [0, .05, .1, .2, .3, .45, .6]) for (const spd of [1.4, 2, 2.8, 4]) for (let i = 0; i < 12; i++) {
    const r = meet(rnd, k, gap, off, spd); runs++;
    assert.ok(r.best > .42, `${k} abreast ${gap} m apart, ${off} m aside, ${spd} m/s: ${r.best.toFixed(2)} m at closest`); assert.ok(r.home, 'all got where they were going');
  }
  assert.ok(runs > 2000);
});
