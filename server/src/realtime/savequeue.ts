/* PL-04-08: the gateway's save queue, ordered per key instead of one global line.

   Before this, every character, trade, ground and world save ran one at a time. At 100 players on a database one network hop
   away that is a few saves a second, and the line grew without end (docs/server/LOAD_POPULATION.md). Now each job names the
   keys it writes:
     · a character id: that character's items, progress and position rows;
     · 'realm:<id>': the realm's own rows (ground, guilds, banner, vendors, contracts, herald, house rows and house debts);
       any write that carries one of them, or moves something between two characters, takes it.
   A job starts once the jobs queued before it on each of its keys have ended (committed or failed), so two writes of one
   character, or two writes of one realm's ground, still land in the order they were queued, while writes of unrelated
   characters run side by side, up to `lanes` at once (the database pool keeps a few connections for reads and logins).

   A barrier (the living world's realm saves) waits for every job queued before it, and every job queued after it waits for
   it: the old one-line order, for the writes that need it.

   What a write carries is decided when its turn comes (MP-02-03), so a job can find at its turn that it needs a key it did
   not ask for (a trade completed, or something went to the ground, after it was queued). It then throws Requeue with the
   keys it needs: it ends on the keys it held (nothing was snapshotted or written) and is queued again, behind everything on
   the wider set of keys. Its caller's promise settles only when the requeued job ends. */

export class Requeue extends Error {
  constructor(readonly keys: string[]) { super('the write needs more keys at its turn: queued again'); }
}

type Wrap = <T>(job: () => Promise<T>) => () => Promise<T>;

export class SaveQueue {
  private tails = new Map<string, Promise<void>>();   // per key: when the last job queued on it ends
  private attempts = new Set<Promise<void>>();         // every queued or running attempt (a barrier waits for them)
  private outer = new Set<Promise<unknown>>();         // every job a caller is waiting on, requeues included (idle waits for them)
  private gate: Promise<void> = Promise.resolve();     // the latest barrier: every later job waits for it
  private running = 0; private lanesFree: (() => void)[] = [];
  requeued = 0; peakRunning = 0;
  constructor(readonly lanes: number, private wrap: Wrap = j => j) { if (!(lanes >= 1)) throw new Error('a save queue needs at least one lane'); }

  get busy() { return this.running; }
  get size() { return this.outer.size; }

  /* queue a job on these keys; job(held) gets the keys it holds and may throw Requeue to come back with more. after (if given)
     runs once the job has ended, BEFORE its keys are let go: what it records about the write (settled transit, a committed
     ground, a cleared retry) is in place before the next job on those keys takes its snapshot */
  run<T>(keys: string[], job: (held: ReadonlySet<string>) => Promise<T>, after?: (ok: boolean, v: T | Error) => void): Promise<T> {
    const p = this.attempt(new Set(keys), job, after);
    this.outer.add(p); const drop = () => { this.outer.delete(p); }; p.then(drop, drop);
    return p;
  }
  /* a job that waits for everything queued before it, and that everything queued after it waits for */
  barrier<T>(job: () => Promise<T>): Promise<T> {
    const before = Promise.all([this.gate, ...this.attempts]).then(() => undefined);
    let end!: () => void; const ended = new Promise<void>(r => { end = r; });
    this.gate = ended; this.attempts.add(ended); ended.then(() => { this.attempts.delete(ended); });
    const run = this.wrap(() => this.inLane(job));
    const p = before.then(run).finally(end);
    this.outer.add(p); const drop = () => { this.outer.delete(p); }; p.then(drop, drop);
    return p;
  }
  /* settles once every job queued before the call (and anything they requeued) has ended; never rejects */
  idle(): Promise<void> { return Promise.all([...this.outer].map(p => p.then(() => undefined, () => undefined))).then(() => undefined); }
  /* settles once nothing is queued at all (shutdown) */
  async drain() { while (this.outer.size) await this.idle(); }

  private attempt<T>(held: Set<string>, job: (held: ReadonlySet<string>) => Promise<T>, after?: (ok: boolean, v: T | Error) => void): Promise<T> {
    const deps: Promise<void>[] = [this.gate];
    let end!: () => void; const ended = new Promise<void>(r => { end = r; });
    for (const k of held) { const t = this.tails.get(k); if (t) deps.push(t); this.tails.set(k, ended); }
    this.attempts.add(ended);
    ended.then(() => { this.attempts.delete(ended); for (const k of held) if (this.tails.get(k) === ended) this.tails.delete(k); });
    type R = { v: T } | { more: string[] };
    const run = this.wrap<R>(() => this.inLane(async () => {
      try { return { v: await job(held) }; }
      catch (e) { if (e instanceof Requeue) return { more: e.keys }; throw e; }
    }));
    const settle = (ok: boolean, v: T | Error) => { if (after) try { after(ok, v); } catch { /* a listener never holds the queue */ } };
    return Promise.all(deps).then(run).then(r => { if ('v' in r) settle(true, r.v); return r; }, e => { settle(false, e as Error); throw e; }).finally(end).then(r => {
      if ('v' in r) return r.v;
      this.requeued++;
      return this.attempt(new Set([...held, ...r.more]), job, after);
    });
  }
  private async inLane<T>(job: () => Promise<T>): Promise<T> {
    if (this.running >= this.lanes) await new Promise<void>(r => this.lanesFree.push(r));
    else this.running++;
    if (this.running > this.peakRunning) this.peakRunning = this.running;
    try { return await job(); }
    finally { const next = this.lanesFree.shift(); if (next) next(); else this.running--; }
  }
}
