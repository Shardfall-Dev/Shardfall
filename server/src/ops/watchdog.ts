/* Launch PL-03-02: the stalled-tick watchdog. Fly's health check only takes a machine out of routing while /api/health is
   503; it never restarts it, so a frozen world would stay frozen until someone noticed. Two guards, both off when
   TICK_STALL_EXIT_SECONDS is 0:
   - in the main thread, every few seconds: the world tick has not advanced for `stallMs` while the event loop still runs (a
     system keeps throwing, a stuck await): ask for the normal shutdown (saves everyone, exit 1), so Fly's restart policy
     starts a clean process;
   - in a worker thread: the main thread's heartbeat has not moved for `stallMs` (the event loop itself is blocked, so no
     timer in the main thread can fire): kill the process. Changes since the last save are lost, but a blocked loop could
     not have saved them either.
   Nothing fires before the first tick (boot restores the world and catches up), nor while the server is shutting down. */
import { Worker } from 'node:worker_threads';

export interface WatchdogOpts {
  stallMs: number;                         // 0: off
  lastTickAt: () => number;                // the world's stats.lastTickAt (0 before the first tick)
  onStall: (sinceTickMs: number) => void;  // main-thread stall: log and start the normal shutdown
  checkMs?: number;
  log?: (msg: string, extra: Record<string, unknown>) => void;
}

export interface Watchdog { stop(): void; heartbeat: Int32Array | null }

const WORKER_SRC = `
const { workerData } = require('node:worker_threads');
const beat = new Int32Array(workerData.buf);
const stallS = Math.ceil(workerData.stallMs / 1000);
setInterval(() => {
  const last = Atomics.load(beat, 0); if (!last) return;   // the main thread has not started beating
  const nowS = Math.floor(Date.now() / 1000);
  if (nowS - last > stallS) {
    require('node:fs').writeSync(2, JSON.stringify({ level: 60, msg: 'watchdog: event loop blocked, killing the process', blockedS: nowS - last }) + '\\n');   // synchronous: the kill comes next
    process.kill(process.pid, 'SIGKILL');
  }
}, workerData.checkMs);   // not unref'd: it is what keeps this worker alive (the main thread unrefs the worker)
`;

export function startWatchdog(o: WatchdogOpts): Watchdog {
  if (!o.stallMs) return { stop() {}, heartbeat: null };
  const checkMs = o.checkMs ?? Math.min(5000, Math.max(250, Math.floor(o.stallMs / 6)));
  let fired = false;
  const buf = new SharedArrayBuffer(4), beat = new Int32Array(buf);
  const timer = setInterval(() => {
    Atomics.store(beat, 0, Math.floor(Date.now() / 1000));
    const last = o.lastTickAt(); if (!last || fired) return;
    const since = Date.now() - last;
    if (since > o.stallMs) { fired = true; o.log?.('watchdog: world tick stalled, restarting', { sinceTickMs: since }); o.onStall(since); }
  }, checkMs);
  timer.unref();
  let worker: Worker | null = null;
  try {
    worker = new Worker(WORKER_SRC, { eval: true, workerData: { buf, stallMs: o.stallMs, checkMs } });
    worker.unref();
    worker.on('error', e => o.log?.('watchdog worker failed', { err: e.message }));
  } catch (e) { o.log?.('watchdog worker could not start', { err: (e as Error).message }); }
  return { heartbeat: beat, stop() { clearInterval(timer); fired = true; if (worker) void worker.terminate(); } };
}
