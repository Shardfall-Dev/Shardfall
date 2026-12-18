# Player experience and visual quality: audit and repair results (2026-12-18)

Follow-up to the verified QA report `docs/qa/2026-12-18-player-experience.md` (branch `qa/player-experience-2026-12-18`,
findings UX-01 to UX-10). Asked by the owner on 2026-12-18: fix every confirmed finding, investigate the online paperdoll movement
issue, and audit movement, equipment looks, world rendering, class play, combat usability, responsive UI and persistence with real
browser play.

## How it was tested

- **Builds.** Each fix was made on its own stage branch. Class play ran on a local combined build: #692, #687, #682, #684, #667,
  #691, #686, #688, #693 and #695, built as v0.321 and served over http (the 3D sheets do not load from `file://`).
- **Controls.** Characters were made through the real creator. They were driven with real key presses (W A S D, Shift, Tab,
  Space, E, F, B, C, K, number keys) and with real mouse clicks, double-clicks and drags. The only state set up by script was a
  creature placed beside the player for a fight, and an item put in the backpack before it was equipped by double-clicking.
- **Online.** A real local server (docker Postgres and the game server) was used, with two clients signed in as two accounts.
- **Evidence.** Screenshots are in the project files under `px-audit/` (`journeys/`, `gear/`, `online/`, `stage-w/`,
  `stage-l/`). A few are copied under `docs/qa/img/2026-12-18-px/`.

Severity scale: **S1** blocks a core action, **S2** a player hits it within minutes and it hurts, **S3** visible polish,
**S4** minor.

## Fixed

| ID | Finding | Sev | Fix (PR, code) | Regression test |
|---|---|---|---|---|
| UX-01/02 | Shepherd's crook used another weapon's icon and paper doll art | S3 | #667 | gear audit |
| UX-04 | Winter ground hard to read | S3 | #691 (stacked on #684) | winter smoke in #691 |
| UX-05 | Opening any window (B, C, L, K) stopped a walking character, offline and online | S2 | #692 `openPanel` no longer calls `resetInput` (src/game.js) | `tests/keys-smoke/windows.py` |
| UX-06 | Enter opened chat only with no window open | S2 | #692 `chatKeyFree` (src/game.js) | `windows.py` |
| PX-01 | **Online, desktop players could never open chat**: the online key filter held Enter back | S1 | #692 `OW_KEYS` gains Enter (src/online.js) | `windows.py` online stand-in; two clients on a local server |
| UX-07/08/09 | Windows covered each other, the player or the action buttons | S2 | #693 | `tests/layout-smoke/run.py` |
| UX-10 | The character kept walking behind the full-screen map | S3 | #692 `moveIntent` stands still while a screen is open (owner can flip) | `windows.py` |
| PX-02 | With a harmful spell held (Arcane Arrow), a click at your own feet, or a double-click on a body lying there, loosed it into yourself | S2 | #692 `heldTap` (src/magic.js), `owHeldTap` (src/online.js): only "living target or self" spells take a tap at your feet as you | `tests/magery-smoke/targeting.js` |
| PX-03 | Two keys together (W+D and so on) walked the 45° screen diagonal, a third of a step sideways per step, so a player walking at a doorway caught the jamb and slid along the wall (West Bank, Abeerdoom) | S2 | #692 `moveIntent`: the eight key directions follow the tile grid (W+D straight north); one key, the stick and right mouse are unchanged; online inputs carry the same vector | `tests/keys-smoke/grid.py` |
| PX-04 | Steam Deck (1280x800): the backpack opened over hotbar slots 6 to 12 | S3 | #692 `placePanel` (src/ui-shell.js) keeps a window above the hotbar on screens at least 600 px tall | `windows.py` |
| PX-05 | A man in the default hairstyle went bald in the world under a robe or a cloak (the whole-outfit sheets are bald) | S3 | #695 `drawPlayer3D` draws the player's own head piece over the outfit unless a helm covers it | `tests/equipment-smoke/look.py` |
| PX-06 | A tabard over plain clothes was drawn as the blacksmith's work apron in the world (icon and doll show a tabard) | S3 | #695 `h3Whole` | `look.py` |
| PX-07 | The HUD Pets button sat over the name plate | S3 | #688 (84d4446, controls lead) | in #688 |

Each regression test was run against the build before the fix and failed, then passed after it. The one exception is PX-04: on
#692 alone the backpack already opened elsewhere, so the check fails only on the combined build without the fix.

### The online paperdoll movement report

Two clients were run on a real local server. Pressing B mid-walk stopped the character dead: 0.0 m moved after the window
opened. With #692 the character keeps walking (4.06 m in the same time). The stop came from any window opening (`openPanel` →
`resetInput`), not from the paperdoll itself. No stop caused by the paperdoll alone could be reproduced.

![Hair kept under robe and cloak, tabard drawn as a tabard (both bodies, after #695)](img/2026-12-18-px/look-hair-tabard.jpg)

| Steam Deck, before (#693 + hotbar) | After (#692) |
|---|---|
| ![before](img/2026-12-18-px/deck-bag-before.jpg) | ![after](img/2026-12-18-px/deck-bag-after.jpg) |

## Open (not fixed here, owner or another thread)

| ID | Finding | Sev | Where | Owner of the fix |
|---|---|---|---|---|
| UX-03 | The doll always shows boots, shirt and trousers (painted into the base) | S3 | paper doll v1 base art | paperdoll v2 (bare base, footwear as layers) |
| PX-10 | The doll paints no change for robe, cloak, tabard, garment and cloth gloves. It uses 13 family stand-ins for weapons, so the scythe shows as a halberd and the bone harvester and crescent blade as a straight sword | S3 | `src/paperdoll.js` art set | paperdoll v2 (renders all 49 weapons) |
| PX-11 | World: the sai is invisible on men; the dagger and kryss are invisible on women facing S and E (behind the body) | S3 | hero3d weapon sheets | D3 in #667 / PC render |
| PX-12 | Icons: the leather cap icon looks like a metal nasal helm. Broadsword, viking sword, katana, scimitar, cutlass, bone harvester and crescent blade icons are dark, near-identical blades | S3 | item icon art | art pass (needs the owner's OK for Ludo or the PC) |
| PX-13 | Default trousers are brown on the doll and dark grey in the world. The dragon helm reads as red hair on the doll. The garment ("Plain respawn tunic") is drawn as the work apron while its icon is a shirt | S4 | doll tint / `h3Whole` | paperdoll v2; garment look is a design call |
| PX-14 | Skill actions on the hotbar are letter monograms (a new swordsman sees "BO" for Bandage other) | S4 | `src/actionbar.js` | controls lead: Bandage other reuses the bandage icon; real ability icons need a priced Ludo card |
| PX-15 | The body fits only the middle 0.4 of a doorway tile. Walking straight at a door from near its edge stops at the jamb (much rarer after PX-03) | S4 | `shared/movement.js` | a jamb nudge changes the movement the server replays: separate stage |
| PX-16 | On a landscape phone (844x390) an open window covers the hotbar and, with doll and backpack both open, the player | S4 | layout | accepted trade-off of #693 |
| PX-17 | The same system line repeated stacks up in the log ("Nothing to interact with here." six times) | S4 | `log` | could fold repeats into "×6" |

## Verified working (real play on the combined build)

- **Warrior (swordsman):**
  - made through the creator;
  - W A S D, Shift and right-mouse walking, out of the west gate (Shift + keys, 47 s);
  - click to select, Tab for war mode, Space to arm, then auto swings with the keys used to follow until the target dies;
  - F bandages;
  - walked to the West Bank and opened it with click + E;
  - walked to the provisioner and opened the shop with click + E.
- **Mage:**
  - hotbar key 3 prepares Arcane Arrow and holds it 30 s;
  - a tap on the creature releases it ("Arcane Arrow → dock rat: 2");
  - repeated casts bring it down.
- **Archer:** a shortbow and arrows from the start; armed from 6 m and killed the target ("Precision Hit").
- **Tamer:**
  - K opens Skills, Use on Animal Taming, then a tap on a red deer;
  - "It seems to accept you as master" after about 4 s;
  - the pet follows.
- **Miner and smith:**
  - ran to the King's Mine (70 s) and mined with E (iron shards);
  - a worked-out face says "This rock face is exhausted for now";
  - walked to the forge; E opens crafting; Make 1 smelts an iron bar ("exceptional work");
  - the dagger correctly asks for a leather strap, which the smith's first errand grants.
- **Greenhand looting:** a body killed by a guard says "As a Greenhand you may loot another's kill only after two minutes", as
  designed.
- **Relog** (reload, then Continue) keeps all of these:
  - equipment changed with the mouse (leather cap on, shoes off);
  - position;
  - the paper doll's dragged position;
  - the bandages' dragged place in the Classic backpack;
  - hotbar slot 3 rebound to J in Controls;
  - the Controls hint switched off in Options.
- **Layouts:**
  - 1920x1080: no overlaps with bag, bag + doll or skills open.
  - 1280x800: clean after PX-04.
  - 844x390: see PX-16.
- **Equipment audit:** 107 wearables on both bodies (icon, doll and world facing S and E, equipped and unequipped by
  double-click). There were 0 script errors; the art gaps found are listed above.
