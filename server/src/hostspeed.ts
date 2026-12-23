/* 2026-12-23: how fast the machine is right now. A hosted processor is shared: the same build took 40 % longer in every system from one
   staging run to the next, and nothing in the metrics said whether the build or the machine had changed. Two fixed pieces of work, timed
   whenever the metrics are read (about 2 ms in all): `computeMs` stays in the processor, `memoryMs` walks 4 MB, so it also shows a
   processor cache that others are using. The best of three, so that an interruption does not count. Compare them between two runs. */
import fs = require('node:fs');
import os = require('node:os');

const WORDS = 1 << 20, STEP = 16;   // 4 MB, one read in every 64-byte line
let walk: Int32Array | null = null, sink = 0;
function compute() { let x = 1; for (let i = 0; i < 200000; i++) x = (Math.imul(x, 1103515245) + 12345) | 0; return x; }
function memory(a: Int32Array) { let n = 0; for (let i = 0, at = 0; i < WORDS / STEP; i++) { n += a[at]; at = (at + 40503 * STEP) & (WORDS - 1); } return n; }
function best(fn: () => number) { let b = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); sink ^= fn(); b = Math.min(b, performance.now() - t); } return Math.round(b * 1000) / 1000; }

const read = (f: string) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return null; } };
let fixed: { cpu: string | null; cacheL2: string | null; cacheL3: string | null; nodeArgs: string } | null = null;

export function hostSpeed() {
  if (!walk) { walk = new Int32Array(WORDS).fill(1); for (let i = 0; i < 10; i++) { sink ^= compute(); sink ^= memory(walk); } }   // compiled before it is timed
  const cache = (i: number) => read(`/sys/devices/system/cpu/cpu0/cache/index${i}/size`);
  if (!fixed) fixed = { cpu: os.cpus()[0]?.model ?? null, cacheL2: cache(2), cacheL3: cache(3), nodeArgs: process.execArgv.filter(a => a.includes('semi-space')).join(' ') };
  return { ...fixed, computeMs: best(compute), memoryMs: best(() => memory(walk!)) };
}
