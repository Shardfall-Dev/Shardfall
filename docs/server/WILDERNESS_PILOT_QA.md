# Living Wilderness pilot acceptance

Review the first content batch against the checks below before enabling it in an online realm. The baseline is main at `c79d94e` and build 0.328. The locations and cast come from Anniabreen's existing world. The batch is a proposed sequence for an eventual release candidate.

## First content batch

| Scene | Region and cast | Evidence to review | Outcome to verify |
| --- | --- | --- | --- |
| Cloth cart departure (W35) | Vespar to Mynoc, Tobin and Hale | An existing cart and cloth bales. Tobin can say “We’re taking cloth to Mynoc. Hale knows the crossings.” | Compare the load at dispatch to the accepted load at arrival. Recovery and detour preserve the remaining load. |
| Scout and ambush (W13) | Brigand's Rest, on the authored cart road | A lookout withdrawing toward cover. Reuse an existing depicted NPC. | Early warning can preserve the shipment. A missed cart causes withdrawal and no robbery. |
| Carried plunder (W25) | The brigands' return leg to Brigand's Rest | Tracks and a sheltered cache. Review sightlines from the road and walking access. | Partial recovery and missed recovery leave different quantities with named holders. One load cannot be recovered at both the road and camp. |
| Broken wagon (W53) | An aftermath site on the same road | Broken axle, disturbed packing and two directions of travel. Use an existing wagon if the damaged state reads clearly. | Travellers without skills can investigate. Tracking narrows the lead. The trail fades when the evidence expires. |
| Abandoned camp (W62) | The camp aftermath branch off the same road | Cold ash, loose tent pegs and one damaged crate. | Survivors and stores remain consistent. A new group cannot take over a claim with unresolved items. |

Use the same departure for the early warning, late arrival and nobody-nearby cases. Compare source records before following each branch. The current merchant regression covers the opposite direction, Mynoc to Vespar. Record actual scenery coverage and asset IDs during implementation. Art sign-off is pending, including visibility at night, reduced gore, phone and controller usability. Any new rendered character art remains with Asmax.

The town kit manifest already contains `td_handcart`, `td_hay_wagon`, `td_cart_wheel`, `td_crates` and `td_sacks`. These can be reviewed as reusable scenery. A loose wheel beside the cart is a candidate alternative to new damage art. Check readability beside terrain and keep existing authored props in place.

## Release-candidate evidence

| Check | Evidence required | Current status |
| --- | --- | --- |
| Item identity | Craft a marked exceptional weapon, trade it, leave it on a player corpse, move it to NPC and camp custody, and recover the same UUID and properties. | Current player-only checks exist. NPC and camp custody require the transactional work. |
| Arrival and aftermath | Walk both roads. Exercise a clean arrival, a partial robbery, recovery and an abandoned load. Check the actual manifest, shelf quantities and payment after each restart. | Current cargo is a quantity-based baseline. Durable manifest and incident receipts remain pending. |
| Quiet and intervention | Compare the same seeded encounter with observers, intervention and an empty region. Validate the candidate placements, population and route budgets. | Existing smoke covers parts of the old roadside system. New content remains pending. |
| Cave recovery | Close entry, retain an exit, recover owned property, then reuse the slot after any saved player position is resolved. Include a player waiting at the entrance, a ghost, a pet and a disconnected guest. | Static pocket survey only. |
| Accessibility and art | Pair an ordinary traveller with a skilled tracker. Check that useful evidence can be seen with advanced clues disabled. Verify client visibility, art quality and inputs on supported devices. | Existing Tracking regressions only. |
| Performance and economy | Run the same 200-client crowd and the three accelerated horizons on the candidate. Verify no item loss, duplication or unaccounted supply change. Run real paired gameplay for wilderness versus dungeon rewards. | Baseline only. The strict 40 ms p99 gate missed at 49.896 ms with setup included. |
| Stop admissions | Disable new adventures while players already inside can leave and recover items. Restore from a crash during draining. | Candidate disable and recovery drill pending. |

For a candidate run, record commit, build, seed, scenario, region, participating clients, actions, observed result and an evidence link. Run it from a disposable realm. Keep failures visible and repeat each repaired scenario using the same seed. Asmax decides when content is ready for release.

## Online baseline exercised

The current server passed all 11 checks in `tests/server/{craft-crash,trade,kill-loot,ground}.test.ts` on disposable PostgreSQL. These exercised a marked exceptional craft across restart, paired trade with rollback, full-loot death and recovery, failed looting rollback, and pile persistence. They establish the player and ground boundaries on main. The release-candidate sequence in the matrix still needs an end-to-end run.

## Completed accelerated baseline

Each row is a separate sandbox economy run with seed 492, 30 characters and a target of 10 online. The in-game clock has 24 hours per game day. One game day is two simulated server hours. These are accelerated baseline runs with the simulator's documented shortcuts.

| Game days | Simulated server hours | Gold sources | Gold sinks | Closing gold | Audits | Merchant arrivals / units delivered | Digest |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 2 | 400,194 | 29,520 | 370,674 | 5 | 7 / 96 | `e28eb9a4a0a4f35b` |
| 7 | 14 | 881,531 | 404,736 | 476,795 | 17 | 38 / 547 | `0baa5bb5657cd994` |
| 30 | 60 | 2,176,492 | 1,006,718 | 1,169,774 | 63 | 156 / 2,155 | `0c84c64ecbf42cd3` |

All three reported zero audit violations and zero world errors. The sandbox counted 89, 104 and 224 crafted units respectively. Those figures are measured by the existing simulator. They do not measure conservation for the proposed NPC and camp holders or compare actual dungeon and wilderness rewards.
