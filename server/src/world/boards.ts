/* UOR-9b — the notice boards online (docs/design/BOARDS_AND_ESCORTS.md, docs/server/BOARDS.md). The rules are src/boards.js
   (SF.BOARD, evaluated by the server through the rules adapter). Each realm keeps one board state, a living system saved with
   the world (game.world_state, key 'boards'), swept of lapsed notices when it is restored and once a minute. An account's
   authorship (`who`) is kept in the row so an author can take a notice down after a restart; it is never sent to a page.
   Pure of I/O: World owns the commands and the keeper's reach. */
import type { WorldSystem } from './living';

export const BOARDS = { sweepEvery: 60 };   // seconds of simulation between sweeps (a pulse is PULSE_TICKS long, so this is a floor)

/* now: the world's wall clock (World.wall, which notices are posted by), so a restore and the minute sweep judge expiry on the same
   clock as the post; it was Date.now() here, so a test world with its own clock lost its notices once real time passed their week */
export function boardsSystem(SF: () => any, state: () => any | null, note: (what: string, extra: Record<string, unknown>) => void = () => {}, now: () => number = () => Date.now()): WorldSystem {
  let since = 0;
  return { key: 'boards', version: 1,
    restore(saved) {
      const st = state(); if (!st) return; const B = SF().BOARD;
      if (!saved) return;
      if (saved.version !== 1) throw new Error('boards row: unknown version ' + saved.version);
      const s = B.load(saved.data); st.seq = s.seq; st.posts = s.posts; const swept = B.sweep(st, now());
      note('boards restored', { posts: st.posts.length, swept });
    },
    pulse(dt) { since += dt; if (since < BOARDS.sweepEvery) return; since = 0; const st = state(); if (st) SF().BOARD.sweep(st, now()); },
    snapshot: () => { const st = state(); return st ? SF().BOARD.pack(st) : { seq: 0, posts: [] }; } };
}
