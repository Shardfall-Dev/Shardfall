/* One answer at one moment (2026-12-24): what the sign-in service does for an address (sends an e-mail, compares a password, nothing)
   takes a different time each time, so the page is answered at a fixed moment instead. Work that takes longer goes on by itself. */
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, Math.max(0, ms)));

/* the work's own answer if it is there after ms, else null; never earlier than ms. ms 0 (tests): simply waits for the work.
   The work must catch its own errors: nobody may be listening any more */
export async function evenly<T>(ms: number, work: () => Promise<T>): Promise<T | null> {
  const w = work(); if (!ms) return w;
  let done: T | null = null; void w.then(v => { done = v; });
  await wait(ms); return done;
}
/* waits until ms after t0 (nothing when that has passed) */
export const until = (t0: number, ms: number) => wait(t0 + ms - Date.now());
