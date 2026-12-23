# Cart road pickup trial

This online QA fixture uses the western and eastern candidate sites from the Mynoc–Vespar survey in #801. It starts a disposable realm on PostgreSQL, stages one existing Fruit Basket at one site and keeps the other empty. Then it repeats the trial with the sites reversed. No live rare source or loot table is changed.

## What passed

- Both local WebSocket clients received the expected one-item ground payload at the active site.
- For each site, two clients sent take requests for the same pile. One was refused, and one received confirmation after save.
- Each original basket UUID had one saved character holder, one committed take in the economy journal and no remaining ground copy.
- A fenced restart loaded the same two originals under their winning holders. No basket was reissued.

The fixture places players at the candidate sites and checks protocol delivery. It does not measure if a player can see the basket from the cart road, follow a clue, or decide the trip was worthwhile. The restart tests recovered committed state on the same local database. The test does not introduce or validate a scheduler or run against a hosted realm.

For a player discovery test, stage the same existing item at one site out of view of participants, with the other site empty. Confirm placement does not conflict with current occupancy. Give a broad hint and have players approach from the road. Record onset of evidence, time to reach it, and search success. Swap the sites and keep the first trial free of extra materials or gear. A later materials test can compare net contribution to crafting with normal gatherer income.

Run `node --import tsx --test tests/server/detour-pickup.test.ts` with the local disposable test database setup.
