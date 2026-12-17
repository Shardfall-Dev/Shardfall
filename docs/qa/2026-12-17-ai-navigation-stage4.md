# AI navigation audit — stage 4: the other navigators (2026-12-17)

Follow-up to the AI navigation audit (PR #646, `docs/qa/2026-12-17-ai-navigation-audit.md`). Stages 1 to 3 fix its four findings:
creatures walking home (#649), town guards (#650) and townsfolk path scheduling (#651). This stage checks the other server
navigators the owner listed. Method: reading each one's walk in `server/src/world/` on main v0.317, plus one probe on the real map
where a defect was likely. Probe results are measured; the rest is code reading, marked as such. No production code changes here.

| Navigator | How it walks today (main) | Route round obstacles? | Stuck rule | Jumps | Verdict |
|---|---|---|---|---|---|
| Dungeon creatures and bosses | `creatures.ts` chase (`chaseTo`: straight, tile path after 0.5 s without progress) and return home | chase: yes; return: **yes with #649** | chase 4 s give-up; return: progress window (#649) | only unseen, 8 windows (#649) | Covered by stage 1. Bosses use the same code (boss flag changes damage and bolts, not walking). |
| Pets and summons | `petAct` / summons: `stepTo` straight at the owner's spot, sidestep only | **no** | none | to the owner when more than 24 m away (`PET.follow.catchUp`), also in sight | **Defect (probe).** A hound pet inside the Mynoc cemetery fence, owner 6 m away outside it: after 30 s it was still 3.95 m away, pressed against the fence, `act` "following". It only rejoins once the owner walks over 24 m off, by a jump. |
| Fleeing wildlife | `creatures.ts` 'flee': straight away from the threat, "cornered: break for home" | no | none | no | Known: the river fix (`SF_MOVEMENT.fleeWay`, PR #606) is **not on main yet**. |
| Guards and faction troops | `watch.ts` (town watch, Abeerdoom shifts, banner-war hired guards share it) | **yes with #650** | progress window (#650); shifts: skip a point after 6 stuck checks | only unseen (both ends) | Covered by stage 2, including the banner war's hired guards (same `Watch`). |
| Merchants (Tobin) and his guard Hale | `merchant.ts`: Tobin along the exported road; Hale a step behind him | Hale: no | Hale wedged and over 2.5 m behind: `moveTo` his road spot | **Hale: in sight** | **Defect (code).** Hale is put on the road when wedged, while players may watch: a visible jump. His fight walk (`fight`) is straight with no sidestep or route. |
| Escorted travellers (notice boards) | `escort.ts`: follows the character's trail | trail only | 40 ticks (2 s) wedged | **onto the trail ahead, in sight** | **Defect (code).** After 2 s wedged the traveller snaps to a trail point (`ESC.snap`): a visible jump of up to a few metres, every time a corner catches it. |
| Adventurers (wandering, outlaws) | `adventurers.ts`: straight with a sidestep after `ADVENT.stuckS` | no | gives a target up after 2 × 3 s without ground | only unseen | **Risk (code).** No routing: at a fence an adventurer slides and gives its target up; the expeditions (`expeditions.ts`) do search, but per hop. |
| Patrols and camp trips | `creatures.ts` `tripStep`: `stepTo` straight from waypoint to waypoint; out of sight the trip hops | no | the leg's time limit (`legTime × 2`) ends the trip | only unseen | **Risk (code).** A seen trip that meets an obstacle slides along it until the leg's time runs out, then goes home. |
| Road passers-by | `roadlife.ts` RoadNav (townsfolk ground, sliced search; #647 adds a time cap) | yes | sidestep, replan, give up | only unseen | Fine; #647 owns its budget. |

## Recommended follow-ups (one PR each, the same rules as stages 1 to 3: no budget raise, no visible jumps)
1. **Pets and summons** (highest player impact, defect measured): give `petAct` the stage 1 return walk (progress window, sliced tile route to the follow spot, held is not stuck). Keep the 24 m catch-up only where nobody but the owner can see it, or keep it as the offline game does and say so (owner's call: offline parity vs no jump). Opus medium.
2. **Escorts and Hale**: replace the visible snaps with the stage 2 guard walk (`navTo` pattern) along the trail or road; jump only unseen. Opus medium.
3. **Adventurers and camp trips**: when a straight leg stops gaining ground in sight, route with the sliced search instead of giving up. Opus medium.
4. Land #606 (fleeing at rivers).
5. Tests: extend `tests/server/unit/ai-nav-*.test.ts` with a pet at the cemetery fence, an escort round a market stall and a trip leg across a fence.

## Probe used
The pet probe: owner at (1292.5, 331.5) outside the Mynoc cemetery fence, a hound adopted at (1292.5, 325.5) inside it (the AI-01
spot), 600 ticks (30 s) on order 'follow'. Result with main's creature code (stage 1 does not change how pets walk): nearest 3.95 m, ended at (1290.2, 327.7),
pressed on the fence. The probe was a throwaway; the recommended test (5) would keep it.

## Local real-time 200-bot run (stages 1 to 3 together vs main)
In-process server, fresh database each, `npm run -s test:soak -- --mode soak --bots 200 --hours 0.17 --mix gameplay`, same seed, same cloud box (4 cores, noisy; run one after the other, not side by side). Not the staging run: that waits on a slot from the launch lead.

| | main (no fixes) | stages 1+2+3 |
|---|---|---|
| tick avg / p99 / max, whole run | 13.5 / 24.0 / 73.2 ms | 14.3 / 22.9 / 69.1 ms |
| worst 60 s window | avg 17.0, p99 70.2 ms | p99 42.4 ms (ramp-up), later windows 18 to 23 |
| overruns (> 50 ms) | 48 / 11,932 | 12 / 12,023 |
| world clock | 19.50 ticks/s (fail) | ≥ 19.5 |
| errors, audit, reload | 0, ok, 200/200 | 0, ok, 200/200 |
| verdict of the judge | FAIL (avg, p99, clock) | FAIL (one ramp-up p99 window) |

Both fail the judge's 40 ms window at ramp-up; the fixes do not make the tick worse on this box. The real certification stays the staging run.
