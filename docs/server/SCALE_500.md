# One realm for 200 players with room to spare, then 500

Status: **design plus one prototype, nothing switched on.** Written 2026-12-23 from commit `0573ec40`. Nothing in this
document certifies capacity: every number below was measured on a development box, in one process, and the standing rule is
that an in-process run never certifies hosted capacity (`docs/launch/`). The hosted proof for each step is listed with it.

## 1. Where the realm stands

The realm is one process with one thread. In every 50 ms tick that thread moves the players, runs creatures and townsfolk,
works out what each player can see (interest), writes each player's state as text and writes it to each player's socket.
The gates are 15 ms average and 40 ms p99 per tick.

- Hosted (Fly performance-1x, Frankfurt, 200 bots, four runs of the same build on 2026-12-23): 13.6 to 18.9 ms average,
  depending on how busy the shared host was. 200 players is at the gate, with no room.
- The hosted machine does everything about twice as slowly as the development box, and reading from sockets about five
  times as slowly. Its cost of sending follows the bytes, not the number of writes (send pacing, `SEND_PACE`).
- The small speed-ups are done (branch `claude/project-thread-1lo876` and the passes before it): cell snapshots, idle
  creatures at half rate, spread once-a-second jobs, send pacing, plain-text frames. What is left is a flat profile: no
  single function to fix.

Local bench at `0573ec40` (every player walking; 45 % of them in the capital, 20 % in other towns, 35 % at wild spawners;
the world's thread alone on one core). Milliseconds per tick:

| players | whole tick | creatures | interest | send | townsfolk | move | sent per tick |
|---|---|---|---|---|---|---|---|
| 200 | 6.9 to 7.5 | 2.2 to 2.5 | 1.3 to 1.6 | 1.7 | 1.1 | 0.4 | 144 KB |
| 500 | 24.2 | 6.3 | 6.8 | 7.7 | 1.9 | 1.1 | 775 KB |

Two and a half times the players cost three and a half times the tick. Creatures and townsfolk grow with the number of
players. Interest and send grow faster, because in a crowd every player sees every other: 225 players in one town is
5.4 times the bytes of 90. Doubled for the hosted machine, 500 players would take about 48 ms of a 50 ms tick. **One thread
cannot hold 500**, however it is tuned.

## 2. The bigger moves

Costs are per month for the realm's machine only, before VAT. Fly prices here are from memory of the public price list
scaled to Frankfurt the way `docs/server/LAUNCH.md` prices the 1 GB machine: **check the price list before buying.**
Database, backups, domain and e-mail do not change with any of these.

| | Move | Gain | Danger to saves | Danger to fairness | Machine, per month | Work |
|---|---|---|---|---|---|---|
| A | **Connection edge**: helper processes hold the sockets (prototype in this PR) | all socket reading and writing leaves the world's thread. Measured locally: the tick falls from 6.8 to 5.4 ms at 200, 13.8 to 9.6 at 350 and 23.2 to 15.2 at 500 (section 4). Expected to be more on the hosted machine, where sockets cost most | none: the edge has no game state | an edge that dies disconnects its players at once (they linger 5 minutes, attackable, D-05) | performance-2x, about $70 (today's performance-1x: about $36) | 1 to 2 weeks to make it production-ready |
| B | **A machine with its own processor cache** (larger Fly size, or a dedicated host) | the hosted machine is memory-bound; a quiet host is the 13.6 ms run instead of the 18.9 ms one | none | none | performance-4x about $145; a dedicated server elsewhere is an owner decision (hosting is decided: Fly) | none; a 1 hour test run |
| C | **Fewer bytes**: binary state, movement as small steps from the last one sent, far bodies told less often | bytes are the send cost on the host; a third to a half fewer bytes, and less interest work for far cells | none | far movement gets coarser (it is already 10 a second when busy, owner 2026-12-19): needs the owner's word. A protocol change: old pages must be refused cleanly (`release.ts` does this) | none | 2 to 3 weeks, client and server |
| D | **Interest on worker threads**: after the tick the world publishes where every body is into shared memory; workers work out each player's picture, write it as text and give it to the edge | interest and state text leave the world's thread: about 30 % of the tick at 200 and 35 % at 500; grows with the number of cores | none: workers only read | hidden bodies, stealth and realms must be told from the same published picture or a worker could show what the world has just hidden; pictures arrive up to one tick (50 ms) later, the same for everyone | performance-4x about $145 | 4 to 6 weeks; the interest code is tied to the world's objects today |
| E | **Creatures on worker threads** | up to 25 to 30 % of the tick | high: creatures deal damage, drop loot and die; two threads touching one fight is how items double | high: who strikes first would depend on thread timing | performance-4x | not recommended |
| F | **Split the world into areas** (a process per region) | each area has its own thread, so spread-out players scale with areas; **nothing** for one crowd in the capital, which is the worst case above | highest: every border crossing hands a character and its items from one writer to another; that is the classic place for duplicated or lost items | fights, spells and line of sight across a border; a border is a place to escape to | one machine per area, about $36 to $70 each | 2 to 3 months, and it breaks the rule "one server process per realm" (`docs/server/LIVING_WORLD.md`), which needs the owner |
| G | **A second realm** | doubles capacity with no engineering risk | none (realms already have their own rows and ownership fencing) | none | a second machine, about $36 to $70 | days; it splits the community, so it is a launch decision, not a technical one |

What does **not** help: a bigger machine alone (more cores are idle while one thread works), and more tuning of the same
loop (seven passes have taken it from 22 ms to 7 ms locally; the profile is flat).

## 3. Recommended order

1. **Launch as planned**: the admission cap stays at the certified number (`WS_MAX_CONNECTIONS`, the waiting line takes the
   rest). Nothing in this document is needed for tonight's beta.
2. **A, the connection edge, with performance-2x.** It is the only move with no danger to saves and no rule change, it is
   the larger part of what the hosted machine is slow at, and it is the base the later steps send through. Hosted proof: one
   200-bot hour on a performance-2x staging machine with `WS_EDGE_PROCS=1` against the same hour with it off (a few cents).
   Expected hosted result, an estimate until that run: 200 players at 11 to 13 ms instead of 14 to 19.
3. **C, fewer bytes.** Independent of A and helps every player on a bad line too. Needs the owner's word on far bodies.
4. **D, interest on workers, with performance-4x.** With A and D the world's thread only simulates: about 9 to 10 ms at 500
   locally (15.2 with A, less interest and the state text), so about 20 ms hosted: 500 needs B or C as well, or a
   cheaper creature step. This is the step that decides 500, and it needs a design
   review of its own (architect, then security review of hidden and stealth: it is a critical system by `CLAUDE.md`).
5. **G before F.** If one realm is full and the line is long before D is built, a second realm is safer than areas. Areas
   only if a single realm must pass roughly 800, and then starting with dungeon levels, which are already sealed pockets
   reached by stairs.

## 4. The prototype: the connection edge

Switch: `WS_EDGE_PROCS` (0 or unset = off, the default: no code path changes; 1 to 8 = that many edge processes).
Code: `server/src/realtime/edge.ts`, `edge-child.ts`; three lines in `gateway.ts`; `tests/server/unit/edge.test.ts`.

How it works. A connection is opened exactly as today: origin, session, admission limits and the waiting line all run in
the world's process, unchanged. Only then is the socket handed to an edge process, and the gateway keeps an `EdgeSocket`
in its place, which answers the same few calls (send, close, terminate, ping; the message, close and pong events). What
the world sends to all of an edge's players in a tick leaves in one write to that edge; what they send arrives in one read.
The edge frames, relays and reports how far behind each socket is. It holds no game state and takes no decision: rate
limits, slow consumers, sessions and every rule stay in the world's process. If an edge dies its players are closed
(they reconnect), a new one starts after a second, and meanwhile new connections stay on the world's thread as today.

Measured on the development box (the bench of section 1; the world's thread, the bots and each edge on a core of
their own; "all" is every bit of processor time the world's process used per tick, the writes that finish after the tick
included). Milliseconds per tick, switch off and on, runs back to back:

| players | tick, off | tick, 1 edge | all, off | all, 1 edge | send, off | send, 1 edge |
|---|---|---|---|---|---|---|
| 200 | 6.75 | 5.42 | 7.44 | 6.14 | 1.68 | 0.51 |
| 350 | 13.77 | 9.64 | 15.15 | 10.82 | 4.03 | 1.32 |
| 500 | 23.19 | 15.16 | 24.29 | 17.59 | 7.34 | 1.82 |

With two edges at 500 the tick was 15.66 ms (all 18.06): the same within the box's noise, so one edge is enough for the
world's thread; the second is for the edge's own load and so that one lost edge is half the realm. At 500 the other systems
got faster too (interest 6.3 to 4.9 ms, creatures 6.1 to 5.5): the socket writes were pushing the world's data out of the
processor's cache. An earlier pair at 200 on a busier box was 6.87 against 6.15, and one pair was lost to noise (7.53
against 7.92): at 200 the gain is about the size of this box's run-to-run swing; at 350 and 500 it is far outside it.
Every player received the same number of bytes in both modes (144, 395 and 775 KB a tick).

What the bench does not show: its bots only listen, so the reading side (five times as costly on the hosted machine) is not
in these numbers, and loopback sockets are cheaper than a real network card, which is where the hosted machine pays most.
Both point the same way, towards a larger hosted gain, but that is an expectation until the hosted run.

Known gaps before it may be switched on anywhere:

- No hosted run. The edge needs a second core, so it cannot be judged on performance-1x.
- The socket test suites (`tests/server/*.test.ts`) have not been run with `WS_EDGE_PROCS=1`; they need the full local
  stack, which this session did not start. The unit test covers the hand-over, order, closes with their codes, a lost
  edge and stopping.
- A message waiting for the hand-over when the server stops is dropped (a window of milliseconds per connection).
- The pipe to an edge takes about 200 KB at once; a 500-player tick is 775 KB, so it leaves in several writes as the edge
  reads. Use two edges from about 300 players.
- The edge's own numbers (players, bytes, writes) are in the gateway's stats; they are not yet in the tick verdict.
- It leans on the `ws` library's inner fields to hand a socket over (the gateway already does for plain-text frames);
  `ws` is pinned to an exact version and the unit test fails if a new version changes them.
- Deploy files are untouched: `fly.*.toml` still say one shared core. Nothing was deployed.

What an attacker could try against the edge is not written here (the repository is public); it is in the project's private
launch folder and must be read before the switch is used.
