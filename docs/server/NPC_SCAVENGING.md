# Stage 2 NPC scavenging pilot

The first pilot uses Mott at Ashfen. It follows one non-stackable equipment item from a veteran's corpse into his pack, onto his corpse and back into a player's inventory. The pilot depends on a committed, fenced transfer between those holders. It deliberately starts with the existing outlaw behavior and map. Lawful scavengers, equipment choices, sales and camp containers get separate tests before they handle player property.

## Corpse eligibility

| Situation | Pilot decision |
| --- | --- |
| Veteran's fresh innocent corpse | Keep the existing outlaw crime and owner notice when the take commits. A lawful scavenger waits for the rights window to expire. Re-evaluate the window when the take resolves. |
| Veteran's grey or red corpse, or expired innocent corpse | Use the current law classification. Honor other access rules and guard avoidance. |
| Greenhand's death or protected kill | Preserve Greenhand recovery and exclusive loot rules. Reuse the current server protection data at the transfer boundary. Missing rights data must not grant access. |
| Creature corpse | Keep existing adventurer behavior during the pilot. Exercise this source separately before migrating it. |
| NPC's own corpse | Keep reclaim separate from scavenging. It uses the same item identity and moves through the same authoritative transfer path when migrated. |
| Uncommitted item, another realm, inaccessible corpse, expired or empty source | Refuse or abandon the attempt. No item move and no theft notice. |

Discovery makes a candidate available to the AI. It does not reserve the item. On approach, route to a standable tile and recheck reach. Wait through the existing rummage interval. Combat, flight or loss of the source interrupts the attempt. Apply the same rules without observers. Today the no-observer branch in `Adventurers.lootStep` can skip the walk and wait. Keep it outside the tracked equipment pilot until that branch has an equivalent travel and arrival rule.

## Inventory and commit

- Identify item and both holders with stable server IDs. Reuse the current carrying limit and actual item weight. Recheck destination capacity, source custody, item version, realm epoch and corpse eligibility in the authoritative transaction. A competing claim can win while Mott approaches.
- Keep the original UUID, definition and validated properties together. Include maker, quality, material, modifiers, durability and crafting salvage metadata where supported. Legacy pack records without identity may stay in legacy lanes. Matching item type or maker cannot reconstruct origin.
- Persist the receipt, source removal, destination addition and journal entry together. Treat a tracked transfer as a move between holders. The current scavenge sink and NPC death loot source describe the legacy accounting and cannot stand in for custody.
- Save and restore the holder while its item remains unique. Equipment, death and player recovery should all read the same inventory. Keep sale and storage outside the pilot until those destinations can receive the original UUID. Keep the existing equipment repair and durability rules.
- If an item or holder fails integrity validation, preserve the affected record for investigation and disable movement from it. Avoid discarding the only saved copy or creating a replacement.

## Verification

The unit test in `tests/server/unit/adventurer-life.test.ts` calls the existing in-memory corpse withdrawal boundary. It checks pending-save refusal, exact carrying capacity, an empty source after a take and one journal line across repeat attempts. It exercises neither AI movement nor a database commit.

For activation use two real clients and a seeded NPC. Craft one marked exceptional weapon, kill its veteran holder, then let the NPC and a player contend for it. Check the winner, exact properties, committed receipt and saved location. Repeat with the NPC winning, a restart between each committed step, NPC death and final recovery. Exercise a failed transaction, reconnect, request retry, interrupted approach, Greenhand rules, lawful scavenger refusal, and arrival with nobody nearby. Assert one saved location, no notices from rolled-back takes and no mint or sink entry for moving tracked equipment. Record separate results for equipment use, durability and recovery from camp storage when those paths are ready.
