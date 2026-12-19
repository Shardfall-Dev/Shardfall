# Stage 4 transport manifest pilot

Use Tobin and Hale's existing Mynoc–Vespar route for the first transport pilot. The server already exports both roads, runs them without observers and stores the merchant's route position, cargo, abandoned pile reference and health. Brigand's Rest already supplies an ambush. Keep those actors and the authored route for the comparison.

## Baseline

The regression in `tests/server/unit/merchant.test.ts` loads Tobin's cart with cloth, bandages and arrows, applies a raider hit and lets a player take two cloth from the abandoned pile. Tobin recovers the remaining cargo. A serialized mid-leg restore completes the arrival without players present. Vespar shelves gain four cloth and eight bandages. Its regular counters do not accept arrows. The merchant reports fifteen units offered and twelve delivered. The current arrival pays its configured cut on the offered cargo value before clearing the cart. Restoring the post-arrival merchant and market snapshots adds no second delivery or payment.

This is an in-memory replay from consistent snapshots. It does not show that merchant, ground and market saves commit together or that a stale pre-arrival save cannot be replayed after its delivery. Current cargo consists of item definitions and quantities. It has no persistent line identities. Cargo converted to ground items receives IDs at that point. The current return path converts it back to counts.

## Pilot transaction

- Assign one journey ID for one departure, with origin, destination, authored route key, progress, merchant and escort references. Persist the assigned load once. Keep stock supply and pricing at the current settings during the comparison.
- Give each manifest line a stable identity, definition, quantity and origin. Track splits against that source line. Units can be on the cart, abandoned, recovered, carried by a raider or player, accepted by a destination, or explicitly retired. A lost line cannot become different goods. Use the same transfer boundary as Stage 1 when a line contains tracked equipment.
- Use one receipt per outcome, with the input revision and quantities accepted or refused. Compare the sum of all destination quantities to departure quantities. Partial recovery must deliver only the recovered amounts. A stopped journey leaves its goods with the last committed holder.
- Distinguish offered from accepted cargo. Before switching real deliveries, settle the rules for refused freight and payout with Asmax. Record the current behavior in the comparison. The first pilot adds no new goods, route, offer or payout to production.
- Verify every handoff on disposable PostgreSQL with an observer present and absent. Restart immediately before and after the cart drop, partial retrieval and arrival. Race a player take against NPC retrieval. Compare exact quantities, payouts and receipts, and check that restarting a completed journey cannot load, restock or pay it again. Hold new departures if the manifest fails reconciliation and let valid assigned journeys finish.
