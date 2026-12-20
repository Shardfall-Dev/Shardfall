# Wilderness loot that supports crafting

Asmax asked for more rewarding trips, with nice finds that are less scarce, and clarified that crafting remains the most important system. The first pilot should make an evening outside town feel worthwhile while sending business to player makers. The existing [crafting master plan](CRAFTING_MASTERPLAN_V2.md), [rare drops plan](RARE_DROPS_PLAN.md) and [standing decisions](../STANDING_DECISIONS.md) govern the pilot. Review the current collections and acquisition proposals in [#797](https://github.com/Shardfall-Dev/Shardfall/pull/797) and [#798](https://github.com/Shardfall-Dev/Shardfall/pull/798).

## What a trip can yield

| Find | How often it should feel attainable | Why it matters |
| --- | --- | --- |
| **Useful finds** | A reasonable chance on a purposeful outing. Use several distinct, eligible opportunities along a route. | A small material parcel, genuine salvage, or a lead toward useful supplies. A player can sell inputs, place an order, or craft something at home. |
| **Uncommon keepsakes** | An occasional surprise across ordinary outings. Start from the existing draft's ordinary rare cadence of roughly 2–5 hours while measuring exploration rather than only combat. | An attractive decoration or cosmetic garment with normal slot stats. Tradeable, collectible and visible on display. |
| **Very rare and ultra rare pieces** | Preserve existing rates and source budgets. | Pieces such as the Sootstrap Sandals keep a distinct identity and story. They remain optional for a satisfying collection or build. |

The pilot adds no new rarity category to the UI. Useful finds use existing ordinary item types and uncommon keepsakes can use the existing Rare tier. A trip can still end empty, and a short local loop should never pay better than going out into the world simply because it can be repeated quickly. Spread opportunity across good reasons to stop. Use disturbed scenery, ordinary gathering, witnesses, and existing corpse and container rules. Keep the starter grounds safe and avoid map pins, daily checklists and forced visits to every region.

## Start with the cart road

Design first for a purposeful 45–60 minute circuit from Mynoc toward Vespar. That is a playtest window, not a cooldown or a fixed itinerary. Begin with two routes a party could actually take, and check how long each takes on the current terrain before placing anything. Test one narrow source at a time using existing materials and scenery.

| Stop | Example find | Work it creates |
| --- | --- | --- |
| Mynoc approaches | A modest quantity of the same low-grade material already present in the local economy, recovered from an eligible delivery or lost-work site. | Ore still needs processing and the finished tool or weapon comes from a player. Measure effects on ordinary mining. |
| Wooded stretches near the cart road | Signs of a displaced shipment. A few recoverable packing boards or cloth offcuts appear only if the underlying incident really held that stock. | Use existing timber or cloth where supported. Carpenters and tailors decide whether the lot is worth buying. |
| Vespar outskirts | A traveller can come across a decorative cask cup or rotated orchard hamper. Reuse an existing prop or item where it fits. | Homeowners can trade for the keepsake, and still need player-made shelves, tables and other furnishings to display it. |
| Ashfen follow-up | One camp clue or abandoned store after durable outcomes and custody exist. An ordinary material parcel is plausible, with a much sparser keepsake. | Another reason to explore without making a camp a source of newly minted exceptional gear. |

Use the Vespar cloth seal later for a committed cargo incident. Verify the seal originated in its source inventory. An encountered cache containing a player's sword must contain the same sword at the same condition and provenance. The first pilot can use deposits and authored pickups while that custody dependency remains open.

## Protect the craftsman's place in the economy

- **Finished gear stays with makers.** Keep current authored loot and magic tables intact. New exploration supply should consist chiefly of inputs, genuine salvage and cosmetics. It cannot issue exceptional finished gear, rare combat modifiers or an item claiming an invented maker. Existing salvage, processing, repair and durability rules apply.
- **Respect gathering income.** Start with modest quantities of local, ordinary materials and compare market supply with regional gathering output. Leave advanced materials, direct gold, merchant purse sizes and finished-item prices out of the first batch. Use separate owner review if an ingredient starts replacing the income of its gatherers.
- **Give both sides a reason to trade.** The adventurer can bring home useful stock and buy a well-made tool or piece of equipment. A crafter can gather or buy stock and sell a finished product. Compare acquisition time, materials and profitability for both paths. Keep each viable.
- **Keep magic separate.** A lamp can flicker or a keepsake can glow for presentation. New practical magic and any changes to current charged gear require their own balance review.

## Calibrate from trips and realm supply

Measure eligible events, minutes travelled, regions actually visited, finds recovered or missed, units entering the economy, and how much material players earn per hour. Compare an exploration route with a gatherer and a fixed farming route. Record whether each run had a fresh or occupied site.

For a **paper example only**, eight independent eligible opportunities at a 15% useful-find chance yield 1.2 expected finds. The probability of at least one is about 73%. At the same cadence, a 4% keepsake chance yields about a 28% chance of seeing at least one. Real opportunities depend on other players, route choice and site state. Use measured volumes and the shared realm issuance budget before setting actual odds. These examples apply to a trip-sized set of opportunities. They do not apply per kill, per gather action, per visit or per player opening a cache.

Keep the per-trip experience separate from realm-wide supply. Eight eligible offers in a busy hour are eight offers no matter how many players view them. Count one resolved outcome per offer and test reconnect, restart, and competing pickup on disposable infrastructure. Track how much a single route contributes to all issued items. A popular circuit should not flood the market. If it does, reduce source throughput or reconsider its reward mix before changing scarcity across the game.

## First implementation handoff

1. Confirm current file ownership, then pick an existing item and surveyed anchors with compatible art for the first rotating pickup. Record the allowed source and what the map test checked. Avoid changes in the active rare-drop, furniture, world and crafting PRs.
2. Run repeated local routes across the same test seeds, with players of different skills and a quiet region. Record useful finds, ordinary rares, misses, time spent and which opportunities remain after restart.
3. Review material output against actual gathering yield and trade demand. Verify no new finished gear, gold creation, extra copies, or change to higher rarity rates. Stage encounter-held goods behind durable custody.
4. Send Asmax the measured route and proposed supply before setting live numbers. This note provides a pilot design. Runtime activation, exact odds, quantity and economy changes remain owner decisions.
