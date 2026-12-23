# Crafted equipment in adventurer custody

On main at `c79d94e`, Mott can take a marked exceptional dagger out of a player corpse, but the original item cannot complete a round trip through his inventory. Run `node --import tsx tests/server/unit/adventurer-outlaws.test.ts` and read the custody diagnostics from the marked dagger test.

The fixture uses the server crafting command with real inputs and a fixed roll. It moves the crafted item from the character into a corpse fixture near Ashfen camp. The existing outlaw AI finds and loots the corpse. The test checks that the original ID is absent from the source corpse and appears in the scavenge journal line. It serializes the adventurer snapshot to JSON and restores it into a fresh in-memory world. A separate path applies a lethal hit to the original NPC before reload so its death behavior can also be observed. Mott’s own equipped dagger is removed from that test path to distinguish the carried item on his corpse.

| Checkpoint | Observed result |
| --- | --- |
| Mott takes the dagger | The scavenge line names the original ID. The pack keeps the maker, quality, material and durability but lacks the item ID. |
| Adventurer snapshot reloads | The dagger is absent. Crafting added a nested `salvage` field, and the current pack reader rejects object-valued fields. |
| Mott dies before reload | The corpse has a replacement dagger. Its ID, maker, quality, material and durability differ from the original. |

`Adventurers.stow` strips the ID. `Adventurers.packItem` rejects object-valued fields. `Adventurers.carried` projects cargo to type, quantity and wear, and `World.folkDied` creates fresh gear from that projection. The new test reports these losses rather than requiring them. It uses in-memory world saves, so it cannot establish database atomicity or crash recovery.

An implementation must restore and validate the supported crafted properties with the original ID, move the item atomically out of the source holder, and put that same item on the NPC’s corpse. Preserve the existing corpse rights and validate equipment metadata without accepting arbitrary object fields. Add a committed PostgreSQL restart test that follows one original UUID through the character corpse, NPC, NPC corpse and player recovery. Cover the NPC selling carried goods as a separate path before enabling expanded scavenging.
