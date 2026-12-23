# Stage 6 NPC conflict and aftermath pilot

Start with Brigand's Rest and the Mynoc–Vespar road. The existing raid already uses named NPCs, a real cart, authored approach paths and two combat simulation modes. It provides a baseline for regional consequences. This pilot concerns NPC groups and leaves player membership, notoriety and the Crown's Oath and Scarlet Pact rules to the existing law and faction systems.

## Local reactions

| Committed outcome | Candidate reaction | Evidence and limits |
| --- | --- | --- |
| Scouts miss the cart or withdraw before a strike | Return surviving scouts to their existing camp. | No robbery, loss or compensation when no goods moved. |
| Hale repels an attack | Continue or divert the assigned journey as the route permits. | Use the surviving escort and the cargo still on the cart. |
| Cargo is abandoned or stolen | Generate one report tied to the incident and the remaining load. Allow recovery of the original goods through authorized transfers. | Treat a drop, partial retrieval and robbery as separate outcomes. No duplicate crates or reward gear. |
| A survivor reaches town | A guard can investigate the last witnessed location if regional limits allow. | Require a survivor or witness. Leave normal law unchanged. Deduplicate reports from several witnesses. |
| A camp loses its party or supplies | Suspend a departure or consider flight. | Use existing survivors, site claims and real supplies. A response cannot replenish losses by spawning another force. |
| A rival group attacks an occupied camp | Let survivors hold, flee or abandon the camp. | Enable only after camps and custody can persist the result. Unresolved property stays with its committed holder. |

Persist an incident key and the cause, location, participants, witnesses and outcome revision. A reaction refers back to that cause and uses a unique effect key. Update its receipt together with any item or holder move. Keep regional danger signals bounded by the configured admission limits and let them decay after activity stops. A signal may adjust a route or reserve an existing patrol. It does not create items, extra factions or an unlimited chain of responses. Stop propagation independently of the original incident.

## Restart baseline and tests

The raid regression saves the actual population, merchant and raid rows while brigands are concealed in the wait phase. A fresh in-memory world restores those rows with Tobin near the ambush. The same raider IDs return, reveal themselves and leave the raid. No strike, cargo loss, stolen load or additional brigand results. This records the current decision to call off an unfinished raid at restart. It establishes neither transactional crash recovery nor the new reaction rules.

Before enabling reactions, replay the same incident with and without nearby players. Expect consistent survivor and cargo outcomes under the defined simulation rules. Exercise a missed cart, a witness reaching town, a delayed patrol, a rival attack and withdrawal. Then restart disposable PostgreSQL before and after each consequence and replay its receipt. Check one applied outcome per key, no changes to unauthorized PvP rights, no extra stock or payment, no repeated reinforcement, and decay when the region goes quiet. Persist the provenance of any recovered cargo through the transport and camp transfer paths.
