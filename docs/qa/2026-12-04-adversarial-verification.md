# Independent adversarial verification — v0.144
Audited main release 0a039ebb and subsequent docs commit dcbdd108. Source modules were fetched and executed in a JavaScript isolate. No browser or full-world run: sandbox DNS prevented cloning. Open PR search returned only the merge queue plan; search may not be exhaustive.

| Candidate | Verdict | Evidence |
|---|---|---|
| Sale capacity | Reject normal gameplay defect | capFor slots Infinity; gold .001 kg; normal catalog payouts lighter than sold goods. |
| NPC external market | Design review | 30 single dagger sales with empty purse paid 450 gold externally; 3 daggers with 15 purse paid 27, purse fell to 3, external 15. Documented open-market fallback. Not a 30-day simulation. |
| Version mismatch | Confirmed | client 0.144, world/population/economy metadata 0.145; hashes agree. Likely merge renumbering after export. Compatibility impact not demonstrated. |
| Multi-unit weapon purchase | Command-level confirmed | actual ACT.buy and market: 500 -> 432 gold, stock 2 -> 0, player received 1 dagger. Normal UI only offers quantity 1 for gear; no ordinary UI reproduction. |
| Non-stackable quantity invariant | Confirmed malformed-state defect | dagger qty 3 accepted by shape, audit, normalize, whole transfer and equip. Equipped qty 3. No normal-play origin established. |

Regression tests in tests/qa/adversarial-v0144.test.cjs (node --test). These are intentionally red on the current release; not wired into CI. The exact test file has not been executed in Node here; equivalent source-level probes were executed in an isolate. Fix command guard, shared item shape/audit/equip/normalize logic (preserve valid legacy units), and merge/export version consistency. Do not change market design without owner decision. No gameplay production code changed. Full browser verification and 30-day world soak remain outstanding. For soak, log external payouts separately from merchant debits, compare aggregate gold per day, use fixed seeds and compare with baseline.