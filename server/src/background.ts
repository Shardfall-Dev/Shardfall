/* 2026-12-23 (tick cost, 200 players): on a machine with one processor, node's own background threads (V8's concurrent garbage
   marking and compiling) share it with the game, and at the same priority they kept it for 15 to 20 ms at a time: the slowest
   ticks. They get the lowest priority instead, so they run while the game waits for its next tick; work the game itself has to
   wait for still gets done, because a waiting thread leaves the processor free. Linux only (a thread's priority is its own there),
   and not the main thread. With more than one processor there is nothing to win. Never fatal: the server runs as before without it.
   NODE_BACKGROUND_NICE sets the priority by hand (1 to 19; 0 leaves the threads alone). */
import fs = require('node:fs');
import os = require('node:os');

export const BACKGROUND_NICE = 19;
/* returns how many threads were moved. libuv's pool (files, password hashes) keeps its priority where node names its threads */
export function lowerBackgroundThreads(cpus = os.availableParallelism()): number {
  const set = process.env.NODE_BACKGROUND_NICE, nice = set && /^\d+$/.test(set) ? Math.min(BACKGROUND_NICE, +set) : BACKGROUND_NICE;
  if (process.platform !== 'linux' || cpus !== 1 || !nice) return 0;
  let n = 0;
  try {
    for (const t of fs.readdirSync('/proc/self/task')) {
      const tid = +t; if (tid === process.pid) continue;
      try { if (fs.readFileSync(`/proc/self/task/${t}/comm`, 'utf8').startsWith('libuv')) continue; os.setPriority(tid, nice); n++; } catch { /* the thread has ended */ }
    }
  } catch { /* no /proc */ }
  return n;
}
