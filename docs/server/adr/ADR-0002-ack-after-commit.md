# ADR-0002: Acknowledge value-changing commands only after they commit

**Status:** proposed (Stage 00, 2026-12-04) · **Task:** MP-02-03 · **Risks:** R-03, R-04, R-14, R-17 · **Owner decision:** D-04

## Context
Item and counter commands change memory, reply at once (`inv`, `counter`), and queue the save. A crash or a failed save
after the reply rewinds the character silently; a failed save plus a crash can duplicate a split stack (R-04). The world
tick must never wait on the database (master plan §3).

## Decision
1. Two classes of state:
   - **Value** (items, gold, bank, skills bought with gold, anything another owner can hold): a command applies in memory
     under a per-character "in flight" mark, the transaction is queued (ordered, fenced per ADR-0001), and the client gets
     the result only after the commit. The character's next value command waits (or is refused with `busy`) until then.
     If the commit fails, the in-memory change is rolled back from the copy taken before the command and the client is
     told it failed.
   - **Progress** (position, stamina, hp, wear, combat skill gains): saved periodically. The loss window (today 30 s) is
     an owner decision (D-04) and is documented as the only accepted loss.
2. While the database is unreachable the server refuses value commands ("the server is saving, try again") and reports
   degraded readiness; walking and PvE continue.
3. Two-owner operations (a drop someone picks up, later trade and looting) commit both owners in one transaction
   (built on MP-02-02's shared transaction), never as two queued jobs.

## Consequences
- Adds round-trip latency (one commit, typically a few ms locally; to be measured as p95 ack under load).
- The client needs a pending state for bank/shop/backpack buttons (the existing panels; no new UI style).
- Removes the split-stack duplication path and silent rewinds of acknowledged purchases.
