# Wild places

Asmax, 2026-12-24: "Anything we can go game wise hunting for bugs or expand world loot etc". This is the "expand the world and its loot" half. **It lists every location: a spoiler for players.**

Code: `shared/wildplaces.js` (all the data and every choice, one copy for the game and the server), `src/wildplaces.js` (offline game, pictures, words), `server/src/world/wildplaces.ts` (online caches). Pictures: [the places](wild-places/places.jpg), [the map](wild-places/map.jpg).

## 1. What was empty

Every named place, camp, altar, cemetery, dungeon mouth, chest and fort was measured against open wild land more than 330 m from Abeerdoom's gates (creatures alone do not count as something to find).

| | before | after |
|---|---|---|
| wild land more than 100 m from anything | 45 % | 11.7 % |
| more than 150 m | 23.8 % | 0.8 % |
| more than 200 m | 10.1 % | under 0.8 % |

The emptiest areas were the west coast of the northern land; the country between the Mynoc road and the Vespar river; the land east of that river; the northern ridge away from Mynoc; the south shore above the Causeway; the middle, east and south coast of the southern land and the ridge there; and the east side of Moonglen's island.

## 2. What a player finds

- **32 small places**: sixteen held by a named enemy, sixteen quiet. You notice one within 13 m (its name in the log) and read it by stepping up to it. They are not marked on any map.
- **A cache in each**: a little coin and two or three lots of what the region is known for, with a 3 % chance of a find from the existing rare tables. Taken, it fills again after 2 to 5 hours, never while anybody is within 45 m, so camping one gains nothing. After a restart it fills within 5 minutes to 2 hours.
- **16 named enemies**: an existing creature, a little larger, tougher and painted, back 36 to 84 minutes after it falls. One person who can beat its kind can beat it; none is a boss.
- **Trophies**: each named enemy has one house decoration nobody else drops, about 1 kill in 25. Prestige only: no strength, and no keeper buys it.
- **Regional goods**: ore and iron round Mynoc, cloth, silk and dyes round Vespar, wood and hides round Brackenwold, scrolls and reagents round Moonglen, arrows, bandages and leather in the southern reach. Caches hold them, named enemies carry them, and 3.5 % of the stronger creatures (difficulty 30 and up) of that region have one lot on them.

## 3. Rules it keeps

- **No house plot is lost.** Every tile within 12 m of a place could already not hold a house, and the housing map after is compared with the one before: 0 tiles changed between buildable and not. No terrain, collision or older spawner moved, so no wipe is needed.
- Nothing within 400 m of Abeerdoom's gates.
- Props block nobody.
- Random camps keep 30 m away from a place (`CFG.place` in `wildcamps.ts`).
- Offline adventurers do not hunt named enemies.
- Existing art only, 0 Ludo. The trophy icons are recoloured and composed from kit paintings.

## 4. Online

Named enemies are ordinary creatures on ordinary spawners. Caches are ground piles of kind `cache`, created by the server on its own random stream; taking from one goes through the same steps and ledger as any pile (`place.cache`). `WILD_PLACES=off` stops the caches; the enemies stay.

Speed, 200 bots for 30 s in one container: 8.46 ms a step on average, p99 22.05, against 9.26 and 24.4 on `main` the same hour, so no measurable cost. The places' own step is about 0.4 ms every 10 s.

## 5. Economy

`node tools/economy/wild_places.js` must exit 0. With every cache taken and every named enemy killed the moment it is back, it all comes to 2.7 % of the coin ordinary kills pay (limit 5 %). The best round one person could ever make is 2,940 gold an hour (limit 3,000, `TOWN_TRADE.md`). `rares_supply.js` counts named enemies by how often they return, and caches as a source of rares.

## 6. Changing it

Timers in `CFG`, cache size in `CACHE`, regional goods in `GOODS` and `SPOILS`, enemies in `FOES`, places in `SITES`; trophy odds in `NAMED_CH` (`src/furniture.js`). A new place must pass `tests/server/unit/wildplaces.test.ts`, which checks its ground against the housing map. After a change to enemies or items: `tools/export-world.py`, then `node tools/release-manifest.js`. Never rename or remove a place id or enemy id (saves use them). The number of an entry on the map is its row below.

## 7. The places

| | place | x, y | held by |
|---|---|---|---|
| 1 | a toll nobody voted for | 1371, 719 | Brask Sixfinger |
| 2 | a very large larder | 1571, 1374 | Old Gullet |
| 3 | a post that was never relieved | 1357, 966 | Sergeant Halvard |
| 4 | the high nests | 2160, 1300 | Ysk of the High Nests |
| 5 | the tallow yard | 1655, 1209 | Vargha Tallowhand |
| 6 | a trapper’s last line | 1102, 1189 | Greymuzzle |
| 7 | a harbour with no water | 1540, 755 | Marra Quickwater |
| 8 | the flattened reeds | 1051, 1408 | the Reed Coil |
| 9 | a camp divided | 992, 401 | the Quarrelling Brothers |
| 10 | the lantern in the webs | 1749, 452 | Old Threnody |
| 11 | the gnawed boundary | 1138, 189 | Snagtooth |
| 12 | a monument to nobody | 1828, 1196 | the Slate Warden |
| 13 | the shaft with no way out | 1831, 184 | the Ninth Shift |
| 14 | a broken bee yard | 997, 612 | Thornhide |
| 15 | an inn without walls | 2023, 1332 | the Last Lodger |
| 16 | the overdue reading room | 2512, 681 | Scholar Quillon |
| 17 | a ring of waystones | 1263, 679 | - |
| 18 | a charcoal burner’s clearing | 1059, 926 | - |
| 19 | a cold camp | 1332, 1316 | - |
| 20 | a wayside shrine | 1458, 901 | - |
| 21 | a surveyor’s table | 1472, 625 | - |
| 22 | a bell under a tree | 1495, 1050 | - |
| 23 | a prospector’s folly | 1603, 154 | - |
| 24 | a drovers’ halt | 1752, 1471 | - |
| 25 | a duelling ground | 1277, 1459 | - |
| 26 | a dyer’s washing place | 1627, 906 | - |
| 27 | a ferry on dry land | 1852, 528 | - |
| 28 | a hermit’s ledge | 2153, 1207 | - |
| 29 | where the carts end up | 1698, 1303 | - |
| 30 | a climbers’ cairn | 1010, 228 | - |
| 31 | a stage in the grass | 1633, 731 | - |
| 32 | a stargazer’s garden | 2488, 846 | - |

Tests: `tests/server/unit/wildplaces.test.ts`, `tests/world-smoke/wildplaces.py`.
