# Mynoc–Vespar loot route trial

Local QA on main `c79d94e`, build 0.328 and terrain hash `e856847b`. This trial follows [the crafting-first loot pacing proposal](../design/WILDERNESS_LOOT_PACING.md) in #799. It uses existing movement, ground item and gathering rules. It stages a parcel in a test world. There is no live spawn, drop chance, rate or quantity change.

## Measured baseline

| Exercise | Result |
| --- | --- |
| Walk the authored Mynoc → Vespar road | 642 m, 156.6 simulated seconds |
| Walk the authored Vespar → Mynoc road | 648 m, 157.9 simulated seconds |
| Same corridor round trip | 1,290 m, 314.5 simulated seconds |
| Pick up the staged parcel at the Vespar arrival point | Three iron ore and one existing Fruit Basket reached the pack using the server take command. The basket kept its ID. The emptied pile disappeared. |
| Mine a fresh grade-one face near Mynoc | With Mining 50 and a pickaxe, the first three iron ore were obtained in 4.15 simulated seconds. The face yielded 24 ore before exhaustion at 21.4 seconds. |

Both road runs used shared movement ticks with the doors shut, starting at an authored waypoint and stopping within one movement step of the endpoint. They exercise two directions on the same road. No fighting, search, conversation, fatigue from combat, or time spent off the route is included. The parcel is visible by construction and the test checks pickup, not spontaneous discovery. The mining measurement begins at the face with a fresh bank. It excludes time spent locating a new face, travelling, selling and waiting for regeneration. It cannot be extrapolated to a gatherer's hourly output.

## What this tells us

The direct route is about five minutes round trip. A 45–60 minute field session needs optional stops and detours with a reason to take them. Making the whole trip revolve around a guaranteed market pickup would reward repeated crossings. The first three-ore parcel is smaller than one fresh face and cannot compete with it on active harvest time. It is a useful incidental find. At realm scale, repeated no-tool pickups could still affect supply. Measure overall issuance and gathering income before setting live quantities.

For the next in-game playtest, survey two distinct off-road search loops around this corridor. Start with one discoverable ground pickup and no persistent encounter stock. Test a new traveller and a gatherer separately. Record discovery and travel time, useful loot, empty stops, recovered items and units sold to players. Match active and total time before comparing yields. Keep the same crafted gear and economy rules. Review race and restart results before adding a rotating issuer, and keep new encounter-held valuables gated on durable custody.

## Reproduce

Run `node --import tsx tests/server/unit/loot-route.test.ts` from the repository root. The fixture prints road times, the face, yield and harvest times. It stages loot only in an in-memory server world. A real two-client online playthrough and off-road candidate placement remain pending.
