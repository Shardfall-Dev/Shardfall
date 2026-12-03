# GM equipment programme, Stage 6: browser regression on main v0.130 (2026-12-03)

Ran on `Shardfall_v0.130.html` served over HTTP in Chrome (Playwright), a fresh test save, GM sign-in with a test hash, desktop (1280x800) and phone (390x844 touch) viewports. No game code was changed: the pass found no defect that needed a fix.

## What ran

`tests/gm-smoke/sweep.py` (new, about 6 minutes; not wired into CI):

- Every gear id the GM window offers: 102 (weapons, armour, shields, clothing, jewellery), each in every material it supports and in poor, normal and exceptional quality, spawned through the GM give path: **2,400 combinations per viewport**. Each must carry the requested material and quality, have durability and weight (jewellery has no durability in V1), build a tooltip (quality named, no undefined or NaN) and show a bag icon. The studs of the five studded pieces take the chosen secondary metal.
- The backpack window (real DOM) shows a different tinted icon for every metal and hide of every metal or leather item.
- Worn on the character, male and female, 8 directions, idle: all 102 items render, every item the inspector classifies as drawn changes the figure, and every metal, hide and wood changes the sprite (armour pieces, helmets, shields, weapons). No sprite touches the edge of the canvas (the long-weapon attack frames, accepted earlier, are not covered: the sweep draws idle only).
- Mechanics through the real equip command: shield, two-handed weapon (shield goes to the pack), weapon switching, one-hand plus shield, low Strength refuses a Strength 45 plate chest at Strength 20, a broken chest gives 0 protection, GM-made gear keeps material and quality through save and reload.
- Existing suites on the same build, all green: gm-smoke run and inspector, mattint-smoke, paperdoll-smoke, gear-smoke, hero3d-smoke.

## Findings (register)

| ID | Sev | Finding | Action |
|---|---|---|---|
| S6-1 | P3 art gap | No world sprite for cloth gloves, boots, shoes and the four dragon pieces (chest, arms, gloves, legs). Bag icon and doll tile exist; the worn item draws nothing on the character. | Known (GM-005); dragon needs Ludo (ask first). Boots, shoes, gloves: Blender, 0 credits. |
| S6-2 | P3 art gap | 17 items borrow another model in the world: buckler (wooden shield), cloak, shirt and trousers (base outfit), studded x4, bone x4 and ringmail x4 (leather and chain pieces), great helm. | Accepted stand-ins, documented in the inspector. |
| S6-3 | P3 art gap | Ring, bracelet, necklace: no icon (category glyph), no doll tile, not drawn. | Intentional in V1. |
| S6-4 | info | Shirt and trousers cannot change the figure: the base outfit is already shirt and trousers. | Not a defect. |
| S6-5 | info | A broken weapon fights as fists (`weaponOfActor`) while the tooltip still shows the weapon's damage range. | By design; the broken state is shown in Durability. |

Not covered: attack, cast, hit and death clips per weapon, war-stance sheets, contact sheets of all 49 weapons, low-strength weapon swing speed. They need the owner's PC render pass or a longer browser campaign. Report only what ran: nothing above was inferred from file lists.
