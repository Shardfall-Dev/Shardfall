# Action bars 2 to 4, Space and double-click

Owner decisions: docs/STANDING_DECISIONS.md, "Action bars, Space and double-click (owner, 2026-12-19)". Code: `src/actionbar.js` (bars), `src/keys.js` (`inputSpace`), `src/dblclick.js` (world double-click), `src/equipment-ui.js` (backpack double-click). Tests: `tests/keys-smoke/bars.py`, `tests/keys-smoke/dblclick.py`.

## Bars

| | Main bar (Bar 1) | Bars 2, 3, 4 |
|---|---|---|
| Slots | `P.hotbar[0..11]` | `P.hotbar[12..23]`, `[24..35]`, `[36..47]` |
| Keys | `slot:1` … `slot:12`, default 1 … = | `slot:13` … `slot:48`, unbound; Quick Bind or Options > Controls |
| Settings | size, spacing, lock, hide empty, compact, reset | shown, horizontal / vertical, size, spacing, reset position |
| Place | bottom centre, or wherever it was moved | first: bar 2 above the main bar, vertical bars on the right below the minimap (left of the Attack buttons where a column does not fit); then wherever it was moved |

- Settings: the gear at the bar's right end (**Action bars**), or Options > Interface > Action bars. The bar being set up is outlined.
- **Move bars**: a dashed handle covers every shown bar; drag it; Done, or Esc. A click never runs a slot while moving.
- Storage: layout `shardfall.abars.v1.<character>` (bars 2-4) and `shardfall.abar.v1.<character>` (main), this device only; slots in the save offline and on the server online (`hotbar { slots }`, at most 48, sent only up to the last slot used).
- A phone held sideways (`abPhone`) shows only the main bar; the settings say so.
- Controller: Options > Controls > Controller can link a pad position to any of the 48 slots. Control profiles carry the extra slots up to the last one used.

## Space

`act:arm` (fixed key Space): when a bar action waits for its target (`tgtPending`: a held spell, or a skill cursor such as Animal Taming) and something is selected, Space runs Target current on it; otherwise Attack, unchanged.

## Double-click

| On | Peace | War |
|---|---|---|
| Hostile creature | Attack (takes war mode) | Attack |
| Person beside you (≤ 2.5) | Talk (online: counter, townsfolk or guard talk) | Attack (an innocent asks first) |
| Person further away | Paper doll | Attack |
| Another player (online) | Paper doll | Attack (the PvP law asks first) |
| Remains | Open (loot) | Open |
| Your own horse | Mount (pets change, `rideDbl`) | Mount |
| Food, potion, bandage in the backpack | Use | Use |
| Gear in the backpack or worn | Wear / take off (as before) | as before |

Two clicks on the same thing within 0.5 s and 30 px. Nothing is decided here: each case calls the same function a key or button calls (`tgtAttack`, `talk` / `owOpenCounter`, `openPaperdoll`, `openCorpse` / `owOpenRemains`, `ACT.useitem` / `owUse`).
