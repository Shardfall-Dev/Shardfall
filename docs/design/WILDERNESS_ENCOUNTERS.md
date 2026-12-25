# Wilderness regions and encounter catalogue

[Master specification](LIVING_WILDERNESS.md) · [Roadmap](WILDERNESS_ROADMAP.md)

These are proposed variations. Each describes a cause, a sign the player can notice, a choice and the result if the world continues without help. They share actors and goods. A wagon, robbery and refugee report can be three views of one event. None grants an extra reward roll.

## Map contract

Anchors below come from `server/data/{world,population,townsfolk,resources}.json` on 0.328. Market and camp coordinates orient designers. They are **not** placement permissions. Sample wilderness outside guards, settlements, occupied interiors, house rights, reserved approaches and protected content. Use the existing wild biome (forest, plains, swamp, mountain), terrain, adjacency to navigable coast, verified field or pasture tags, and distance to settlement. Remote is a danger overlay. Where exported data cannot distinguish a field from plains, require an authored mask before enabling a field-only template.

| Area and audited anchor | Regional intent and exclusions |
| --- | --- |
| Abeerdoom market (414.5, 1051.5), Orchard Lane and Sunken Bell approaches | Start with non-hostile journeys and readable traces. Use WILDS_STARTER gate geometry, not a circle around the market. Inside 230 m keep starter-fair populations (the few single footpads of `WILDS_FIRST` count as such). Between 230 and 285 m only bridge threats and footpads. Hostiles remain singles through 350 m. No hostile camp, pursuit bypass, cave shortcut or convoy ambush in the protected belt. Preserve the existing Bell entrance. |
| Brackenwold market (829.5, 872), its fields and ferry (873.5, 864.5) | Wood, hides, food and livestock. Check the actual mainland landing at (884.5, 864.5). No foot path across water. Cutpurse Hollow (1070, 799) supplies bandits only on a verified mainland route. |
| Mynoc market (1390.5, 395) and hill country | Metal supply, miners, watch and short expeditions. Greywolf Den (1194, 365), Trollgate (1080, 293) and Hollowdeep (1699, 260) constrain candidate sites. Never overlap den, lair, dungeon gate or miner path. |
| Mynoc–Vespar cart road | First logistics pilot. Tobin and Hale have an exported route. Brigand's Rest (1662, 575) has a path toward (1634.5, 601.5). Reuse it for an interception, without fixing every future encounter there. |
| Vespar market (1875.5, 810), harbour and coast | Fish and cloth out, metal in. Shoreline salvage requires a real loss. Respect moorings, gangplanks, the Vespar–Moonglen boat and existing voyage checks. |
| Moonglen market (2342.5, 861), college and shore | Reagents, manuscripts and field studies. Keep the landing at (2346.5, 990.5) open. Harpy Roost (2487, 743) affects exposure on reachable ground. |
| Southwatch (1296.5, 1191) and the southern frontier | Scalemire (905, 1318) informs swamp patrols, Ashen Barrows (1350, 1415) night hauntings and Kragmaw Camp (1820, 1362) orc patrols. Do not infer direct road links or give Southwatch a new trade factor. |
| Remote terrain | Silkwood (1873, 380) gives woodland pressure. Wyrmhold (1985, 1206) is a fixed guard anchor. Respect the current dungeon gates, authored forces and active altar rules. No alternate entry into sealed content. |
| Saltmarsh Quay, Brine Roads and Ashfen | Reserved under [standing decisions](../STANDING_DECISIONS.md). Exclude them from the new director even though the Quay is in the town data. |

Use [town profiles](TOWN_TRADE.md) for motives. Except for current exported legs, the origin and destination pairs below require a route survey and existing permission to cross water. Reject an absent connection. No new ferry, market or faction is implied.

## Catalogue

The identifiers are design references only. Every camp reserves its own footprint and source roster. Every recovery follows the same access and custody rules. Losses, threats and witnesses in the last column become inputs to later opportunities. A scene can end with nothing to take.

### People on the move

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W01 | Tobin loses an escort on the cart road. One wheel track runs off the verge. | Walk beside him or follow the guard. If unassisted he waits for safety, then returns with unsold stock. |
| W02 | A travelling smith hears of damaged picks outside Mynoc. Hammer blows carry from a lay-by. | Supply real bars for a repair. Otherwise the smith spends existing stock on miners and leaves when it runs out. |
| W03 | A Brackenwold bowyer follows woodcutters. Cut staves dry beside a fire. | Trade wood or track the cutters. Bad timber sends the bowyer home with unfinished work. |
| W04 | A hunter follows a wounded hart at Silkwood's edge. Broken branches point away from the herd. | Drive off a predator or watch it take the kill. The hunter abandons a dangerous trail. |
| W05 | Vespar anglers leave an exhausted fishing bank. Empty creels move up the coast. | Follow to a fresh bank or buy their last catch. They compete for the same remaining fish. |
| W06 | A returning expedition lacks bandages. A slow member falls behind at a fork. | Heal or escort the straggler. The party retreats with fewer hands if separated. |
| W07 | Pilgrims approach Abeerdoom as a road becomes unsafe. A hymn stops at the bend. | Lead them along an open approach. Otherwise they shelter and carry a delayed warning. |
| W08 | A family moves from the fields with livestock after a raid. A loose sheep trails the cart. | Reunite the group or follow the tracks. Missing stock reduces the destination herd. |
| W09 | A traveller loses the path at Scalemire. Repeated footprints circle dry ground. | Show a safe crossing. Left alone the traveller seeks high ground and may be found later by a patrol. |
| W10 | A college explorer compares a damaged map with masonry near the coast. | Share a route or search separately. A failed survey leaves notes describing only the area actually explored. |
| W11 | Gatherers move after a timber bank runs dry. Two tool trails diverge. | Share the next stand or trade supplies. Each tool wears and the next site's stock falls. |
| W12 | A surviving courier limps toward Southwatch with a torn satchel. | Aid the courier or follow the trail back. Only a survivor reaching town can identify the attack to the watch. |

### Pursuit, hostility and rival groups

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W13 | Brigand's Rest sends scouts after a loaded cart. A lookout retreats from the ridge. | Warn Hale or intercept the scouts. The raid fails if it misses the moving cart. |
| W14 | Highway robbers from Cutpurse Hollow choose a lightly guarded traveller. A false plea comes from the verge. | Approach, bypass or warn the victim. The robbers pursue only within their return range. |
| W15 | Kragmaw scouts discover a hunter fire. Two sets of prints split to either flank. | Douse the fire with the group or defend it. A returning scout may guide a later patrol. |
| W16 | Ashen Barrows sends undead along an existing night route. A watch lantern turns back. | Divert or confront the patrol. Its survivors return before daylight under existing night rules. |
| W17 | Orc hunters follow boar toward an occupied clearing. A startled herd crosses the road. | Hunt the boar first or trail the hunters. A failed hunt leaves their camp short of food. |
| W18 | Smugglers approach a deserted Vespar landing with a stolen crate. A shaded lamp flashes. | Follow the carrier inland or alert witnesses. Interception leaves the accomplice waiting with no goods. |
| W19 | Deserters flee a defeated mercenary party. Discarded shields mark a divided trail. | Negotiate passage or recover abandoned equipment. They regroup only if a survivor reaches shelter. |
| W20 | Hostile mercenaries pursue an unpaid contractor. A torn writ lies on the road. | Protect the target or leave. Pursuit ends at a legal boundary, with the dispute still unresolved. |
| W21 | Wolves from Greywolf Den isolate a deer. A line of hoofprints turns sharply. | Frighten the wolves or skin what lawfully remains. Wolves feed and ignore equipment. |
| W22 | A Scalemire patrol encounters an orc foraging party at a bank. Fighting scatters their porters. | Rescue a porter or wait. Each side loses only real supplies, changing the next patrol. |
| W23 | An outlaw notices a recent death. A crouched figure approaches after the fight. | Recover the gear first, witness the crime or pursue the thief. Eligible goods travel with the outlaw. |
| W24 | A robbery report reaches the watch. A search party follows the last witness account. | Offer evidence or shadow the search. An old report may lead to an empty camp, never an omniscient arrest. |

### Camps with different needs

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W25 | Bandits return with bulky plunder. A concealed lean-to faces away from the road. | Find the cache before a porter moves it. Loss of the leader scatters the group and strands heavy goods. |
| W26 | An orc patrol secures a remote ridge. A watchfire overlooks a second cookfire. | Cut the supply route or challenge the guard. Only arriving reinforcements can expand the camp. |
| W27 | Hunters stop near a migration route. Hides hang beside bedrolls. | Trade, warn of predators or follow a hunt. The hunters move with the herd after curing their actual catch. |
| W28 | A delayed merchant rests with a pack animal and tether posts. | Help restore a safe route. The cart leaves once passable, carrying its original unsold load. |
| W29 | Smugglers miss a rendezvous. Wrapped bundles sit above a shore path. | Find the lookout or wait for the receiver. A second missed contact sends the goods back inland. |
| W30 | Hired guards regroup around an injured captain. A sentry leaves an empty post. | Aid the captain or exploit the gap. A replacement leader orders withdrawal if supplies run out. |
| W31 | A remote cult party collects offerings outside an approved area. A screened fire glows behind rocks. | Observe or intervene. The party moves its real offerings without opening a dungeon or starting an altar rite. |
| W32 | Displaced villagers pitch uneven shelters outside a protected boundary. Cooking smoke thins. | Supply food or escort them to safety. Without aid they divide provisions and depart in smaller groups. |
| W33 | A mining expedition establishes a tool bench near a lawful seam. A broken pick lies beside sorted ore. | Repair tools or haul loads. Depletion forces the group to pack up even if the player stays. |
| W34 | Adventurers stage near Hollowdeep. Spare bedrolls mark absent scouts. | Bring news or follow them. Returned survivors remove their own supplies, leaving only abandoned possessions. |

### Physical shipments

Every load below has a dispatch record, escort assignment, hazard assessment and receipt. The escort can refuse a perilous diversion. A split load retains its original shipment ID and individual line history.

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W35 | Merchant caravan, Vespar to Mynoc. Cloth orders fill a covered cart under Hale's protection. | Protect a detour or recover the dropped bolt. Only delivered cloth enters receiving stock. |
| W36 | Mine to Mynoc foundry. A miner and guard shift a heavy ore load in stages. | Guard a separated pack animal. If lost, the foundry receives only surviving ore. |
| W37 | Brackenwold lumber for a mainland buyer. A handler and hired bow escort wait at the ferry. | Secure the landing or follow thieves. A missed crossing leaves the logs on their original side. |
| W38 | Abeerdoom food order for a verified inland route. A drover and guard shelter damaged sacks. | Recover provisions or accompany a return. Food consumed on the journey is debited from delivery. |
| W39 | Mynoc smith sends tools to a Vespar buyer. A journeyman checks the seals while a guard watches. | Find a missing hammer or leave. Replacement demand reflects the actual shortfall. |
| W40 | Field livestock bound for a pen. A herder and hound struggle with a predator scare. | Turn strays back. Only arriving animal IDs count, and escapees remain loose. |
| W41 | A watch post requests supplies. An escorted train divides at a threatened junction. | Warn the rear guard. Loss of provisions reduces patrol endurance without changing player faction rules. |
| W42 | A wealthy traveller moves personal goods from Vespar toward the Moonglen boat. A guard checks the boarding list. | Cover boarding or follow the porter. A missed sailing leaves the baggage on shore. |
| W43 | Smugglers shift a stolen crate from the coast to a receiver. A scout doubles back at a patrol. | Trail the scout or recover the crate. A captured load never reaches the receiver's shelf. |
| W44 | Refugees carry bedding from a broken camp toward Southwatch. A volunteer protects the slow cart. | Help a separated family or salvage an abandoned bundle. Survivors shelter with what they retained. |

### Temporary interiors

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W45 | Natural cave in surveyed hill terrain. Cold air moves through a rock cleft. | Explore a split passage for a seam or a dry chamber. An exhausted seam stays exhausted on re-entry. |
| W46 | A retreating bandit enters a hillside hideout. Mud prints end at a screen. | Follow the thief or watch an alternate exit. Only carried loot reaches the back room. |
| W47 | A smuggler opens a short coastal tunnel. Drag marks cross the sand. | Search two connected chambers. A late arrival finds packing scraps after goods have moved on. |
| W48 | A collapsed wall exposes a crypt near a lawful burial site. Worn lettering points down. | Read a record or risk the guarded side chamber. An empty burial niche is a valid result. |
| W49 | Miners flee a failing gallery. Props and abandoned tools mark the entrance. | Use the safe return loop to reach survivors. Collapse closes a branch only when its occupants and property are clear. |
| W50 | Predators occupy an abandoned rock shelter. Bones and fresh tracks overlap. | Approach while the pack hunts or wait for its return. Animals leave equipment where previous victims fell. |
| W51 | Fire exposes a hidden cellar beneath an authored abandoned site. A charred hatch is visible. | Inspect provisions and a ledger. The ledger may point to a delivery that already arrived. |
| W52 | Pilgrims reopen an underground shrine. Spent candles lead to a shallow hall. | Read the inscription or escort a visitor. No automatic binding, teleport, exceptional gear or bonus blessing. |

### Evidence after the event

| ID | Cause and sign | Intervention and independent outcome |
| --- | --- | --- |
| W53 | An abandoned wagon has a broken axle and two outward trails. | Compare wheel and boot tracks. One leads to rescuers, the other to whatever cargo thieves kept. |
| W54 | A recent battlefield has blood or reduced-gore traces and a retreat path. | Help survivors, recover legal loot or follow the victor. Scavengers arrive under the same rules. |
| W55 | A dead adventurer lies beside a used bandage. A companion is returning. | Loot under the applicable law or observe the recovery. The companion can reclaim only what remains. |
| W56 | A hidden grave has fresh earth near a displaced marker. | Examine a memorial or follow a mourner. A grave does not manufacture another corpse inventory. |
| W57 | A tunnel collapses before a mining party returns. Dust and a dropped lamp mark the slope. | Follow a rescue route or warn incoming workers. The next shipment pauses until a safe route exists. |
| W58 | An abandoned settlement shows fresh footprints through old hearths. | Investigate a temporary occupant or a cold room. Departure changes the traces, never the permanent map. |
| W59 | A forgotten roadside shrine has recent offerings. | Follow the returning pilgrims or read a damaged route note. Offerings require a prior deposit. |
| W60 | A fleeing porter buried supplies. Disturbed turf lies beyond a fork. | Search by eye or with Detecting Hidden. The porter may recover the same parcel first. |
| W61 | Mysterious tracks circle a stream and double back. | Tracking can separate outward from return prints. A diverted party leaves a genuine dead end. |
| W62 | A destroyed camp has scattered tent pegs, cold ash and one damaged crate. | Follow the survivors or inspect the crate. Depleted stores and a vacant claim suppress immediate rebuilding. |
| W63 | A damaged coastal shipment leaves wreckage on a reachable shore. | Recover identified flotsam or aid the crew. Reconcile salvage against ship losses before admitting any item. |
| W64 | An overheard conversation contradicts yesterday's crier report. | Compare the witness's route with the last known camp. A relocation leaves the original report honestly out of date. |

## Composition rules

An author supplies a template version, required tags, roster and inventory source, one visible clue, a quiet outcome, interrupted and unattended outcomes, cleanup destination and test seed. Validate every event with and without a nearby player. Pick decor from existing rendered assets. An unimplemented pose, outfit, creature or prop blocks that variant pending Asmax's art decision. Never fill gaps by drawing characters in code.

For a first vertical slice connect W35 → W13 → W25 → W53 or W62. Replay the same dispatch with early warning, late arrival and no witnesses. A timber variant uses W37 with real logs and a verified crossing. Compare manifests after every step. The branches must differ because actions and circumstances differ, while no item can be recovered in two scenes.
