# Weapon System V1.1 — missing art manifest

No art was generated for this release and no Ludo credits were spent. Every new weapon is playable now with a stand-in, and this list says what real art is still owed. Original art only: nothing copied from Ultima Online or any other game.

## What exists today

| Asset | State | Where |
|---|---|---|
| Backpack / paperdoll icons for the 33 new weapons and the crook | **missing**: each shows the closest existing icon (`SF.WEAPON_ICON_STANDIN`, `src/rules.js`) | listed in `assets/equipment-icons/missing-icons.json` (34 entries added, family `Weapon`) |
| 3D player weapon (v0.85 sheets) | **stand-in since v0.91**: a weapon without its own model draws its `SF.WEAPON_ICON_STANDIN` model (same attack family), else its family's weapon, never a tool (`h3WeaponLook`, `src/game.js`) | own models belong to the weapon art batch |
| In-hand weapon geometry on the world sprite | **placeholder**: each new weapon uses the closest existing rig geometry and attack animation (`GEAR.WEAPON_RIG`, `src/gear.js`) | real per-weapon meshes belong to the weapon art batch (`docs/art/ARMOR_BIBLE.md` pipeline) |
| Proc sounds | **reused**: procs play existing SFX at low volume (`hit.flesh`, `hit.blunt`, `hit.armor`, `parry.steel`, `block.shield`, `magic.root`) | no new audio needed for V1.1; a dedicated subtle "proc" layer is optional later |
| Proc overhead text | done (floating text, journal line) | `procFeedback` in `src/game.js` |
| Status visuals (bleeding, hamstrung, paralyzed, concussed) | text only (status line and journal) | optional small overhead glyphs later |

## Stand-in map (icon / rig geometry → attack animation)

| Weapon id | Name | Hands | Icon stand-in | Rig geometry | Attack animation | Needs |
|---|---|---|---|---|---|---|
| `broadsword` | Broadsword | 1 | sword | broadsword | slash1h | 64×64 icon, in-hand mesh |
| `vikingsword` | Viking Sword | 1 | sword | broadsword | slash1h | 64×64 icon, in-hand mesh |
| `katana` | Katana | 1 | sword | katana | slash1h | 64×64 icon, in-hand mesh |
| `scimitar` | Scimitar | 1 | sword | katana | slash1h | 64×64 icon, in-hand mesh |
| `cutlass` | Cutlass | 1 | sword | sword | slash1h | 64×64 icon, in-hand mesh |
| `boneharvester` | Bone Harvester | 1 | sword | sword | slash1h | 64×64 icon, in-hand mesh |
| `crescentblade` | Crescent Blade | 2 | glaive | greatsword | slash2h | 64×64 icon, in-hand mesh |
| `axe` | Axe | 2 | battleaxe | axe | chop2h | 64×64 icon, in-hand mesh |
| `doubleaxe` | Double Axe | 2 | battleaxe | doubleaxe | chop2h | 64×64 icon, in-hand mesh |
| `executionersaxe` | Executioner's Axe | 2 | battleaxe | battleaxe | chop2h | 64×64 icon, in-hand mesh |
| `largebattleaxe` | Large Battle Axe | 2 | battleaxe | doubleaxe | chop2h | 64×64 icon, in-hand mesh |
| `twohandedaxe` | Two-Handed Axe | 2 | battleaxe | battleaxe | chop2h | 64×64 icon, in-hand mesh |
| `bardiche` | Bardiche | 2 | glaive | bardiche | polearm | 64×64 icon, in-hand mesh |
| `scythe` | Scythe | 2 | glaive | bardiche | polearm | 64×64 icon, in-hand mesh |
| `warfork` | War Fork | 1 | spear | shortspear | thrust1h | 64×64 icon, in-hand mesh |
| `shortspear` | Short Spear | 2 | spear | shortspear | thrust2h | 64×64 icon, in-hand mesh |
| `pike` | Pike | 2 | spear | spear | thrust2h | 64×64 icon, in-hand mesh |
| `lance` | Lance | 1 | spear | spear | thrust1h | 64×64 icon, in-hand mesh |
| `doublestaff` | Double Bladed Staff | 2 | spear | quarterstaff | staff | 64×64 icon, in-hand mesh |
| `sai` | Sai | 1 | dagger | dagger | thrust1h | 64×64 icon, in-hand mesh |
| `club` | Club | 1 | mace | club | blunt1h | 64×64 icon, in-hand mesh |
| `maul` | Maul | 1 | hammer | maul | blunt1h | 64×64 icon, in-hand mesh |
| `warmace` | War Mace | 1 | mace (3D: war_mace model) | warmace | blunt1h | **done in v0.91**: own icon (`assets/backpack-icons/v1.0.2/`), the v0.85 war mace model on the 3D player, war mace rig geometry |
| `hammerpick` | Hammer Pick | 1 | hammer | warhammer | blunt1h | 64×64 icon, in-hand mesh |
| `scepter` | Scepter | 1 | mace | mace | blunt1h | 64×64 icon, in-hand mesh |
| `blackstaff` | Black Staff | 2 | spear | staff | staff | 64×64 icon, in-hand mesh |
| `gnarledstaff` | Gnarled Staff | 2 | spear | staff | staff | 64×64 icon, in-hand mesh |
| `quarterstaff` | Quarter Staff | 2 | spear | quarterstaff | staff | 64×64 icon, in-hand mesh |
| `tetsubo` | Tetsubo | 2 | hammer | maul | blunt2h | 64×64 icon, in-hand mesh |
| `compositebow` | Composite Bow | 2 | shortbow | longbow | bow | 64×64 icon, in-hand mesh |
| `repeatingcrossbow` | Repeating Crossbow | 2 | crossbow | crossbow | crossbow | 64×64 icon, in-hand mesh |
| `cleaver` | Cleaver | 1 | hatchet | hatchet | chop1h | 64×64 icon, in-hand mesh |
| `butcherknife` | Butcher Knife | 1 | knife | dagger | slash1h | 64×64 icon, in-hand mesh |
| `crook` | Shepherd's Crook | 2 | spear | staff | staff | 64×64 icon, in-hand mesh |

## Suggested production order (needs the owner's go-ahead before any Ludo spend)

1. Icons for the 34 weapons in one batch (the cheapest and most visible: the backpack and paperdoll show them).
2. In-hand meshes for the most distinct silhouettes first: katana, scythe, bardiche, pike, lance, quarterstaff/double staff, tetsubo, composite bow, repeating crossbow.
3. Everything else in families that share a mesh with recolour masks (swords, axes, maces).

No price is given here: cost it with the art thread's Ludo pricing check first. Until then the stand-ins stay.
