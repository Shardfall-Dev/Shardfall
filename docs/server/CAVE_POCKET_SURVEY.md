# Stage 5 temporary cave pocket survey

Run `node --import tsx tools/qa/cave_pocket_survey.ts` from the repository root. The survey reads the same versioned terrain and resource exports the server uses. It checks each documented 90-by-90 candidate with four tiles of water around it. The report lists non-water tiles, standable tile centers, authored pocket intersections, stair sources or landings, and overlap with the upstairs-building reserve. It makes no map changes.

## Exported world results

On build 0.328 with world hash `e856847b`, the export contains 20 authored dungeon pockets. All five candidates passed the individual checks.

| Candidate interior origin | Nearby authored region | Result |
| --- | --- | --- |
| (610, 1420) | South-west pocket row beyond Liar's Keep | Clear |
| (2520, 1125) | East of Wyrmhold | Clear individually. Its padded area overlaps two sites in the northern row. |
| (2330, 1030) | Northern row near Wyrmhold | Clear individually |
| (2425, 1030) | Northern row near Wyrmhold | Clear individually. Its padded area overlaps both neighbors and the site to the south-east. |
| (2520, 1030) | Northern row near Wyrmhold | Clear individually. Its padded area overlaps the site to the west and the site to the south. |

The northern row has a five-tile gap between interiors. Two four-tile margins use part of the same water. The report's `sharedMargins` lists zero-based pairs of candidate indices. Treat these coordinates as a survey of this export, not reservations. A later authored dungeon can use the same space. For the first empty pilot, claim one pocket only and recheck all reservations and connectors before opening its entrance. Sea traffic and reachability still need validation on the live map.

## Pilot entry, recovery and release

- Persist the pocket slot, generation, layout version, entrance and return point before exposing the entrance. Bind transfers to the generation so an old entry target cannot open into a reused slot. Reuse shared terrain collision and stair movement for the first empty layout.
- Validate a route from every allowed spawn or landing tile to a surface exit and back through the permitted connectors. Check closed doors and disconnected components. Keep the same layout through a save and reload.
- Close entry before draining. Retain the exit while players, ghosts, pets and disconnected characters are inside or have saved positions there. Resolve each through a safe, committed exit. Validate the surface fallback if the normal return point becomes blocked.
- Count ground items, corpses and storage as separately tracked holders. Resolve each to an allowed recovery holder without changing existing loot rights or item identities. Keep the pocket assigned if a move fails. Never free a slot while it still owns an unresolved save or item.
- Before enabling loot, run a disposable PostgreSQL test with two clients. Interrupt each closure checkpoint, restart, and check that every character and item is recoverable exactly once. Include a disconnected guest returning after slot reuse, a ghost with a corpse, a pet and a blocked surface return. No live closure, evacuation or occupancy behavior is covered by this survey.
