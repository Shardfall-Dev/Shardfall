/* Timing budgets that hold on a slow or busy CI runner without hiding a real regression.
   `node --test` runs the unit files in parallel (one process per file, as many as the runner has cores), so wall-clock time
   inside one file also counts the time it waited while the other files had the CPU: on a 4-core runner a 5 ms tick read 10 ms.
   CPU time of this process (process.cpuUsage) counts only work this process did, so a budget measured in it stays a budget for
   the code under test. The median of several batches drops the odd batch that a garbage collection or a noisy neighbour hit. */
export const cpuMs = (): number => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

/* CPU ms per call of `fn`: `warm` calls first (JIT warm-up), then the median over `batches` batches of `per` calls */
export function cpuPerCall(fn: () => void, { warm = 10, batches = 10, per = 20 } = {}): number {
  for (let i = 0; i < warm; i++) fn();
  const b: number[] = [];
  for (let k = 0; k < batches; k++) { const t0 = cpuMs(); for (let i = 0; i < per; i++) fn(); b.push((cpuMs() - t0) / per); }
  b.sort((x, y) => x - y); return b[b.length >> 1];
}
