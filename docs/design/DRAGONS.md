# Dragons

Owner, 2026-12-23: "Do dragons but we do them prelaunch", and on their look: "Wait for ludo". Three breeds are in the game's rules,
online and offline, **switched off until their real art is in**. The rideable dark horse of the same plan comes after launch.

## 1. The switch

| Where | How |
|---|---|
| Server | `DRAGONS=on` (off by default) |
| Offline game | `?dragons=on` in the address (testing only) |

Off: no lair, no wild dragon, no Game Master list entry. The three species always exist, so a tame dragon in a save is never lost
when the switch changes. Until the model is made a dragon wears the giant serpent's sheet in its own colour. That is for testing
only, never for players.

One table and one set of rules serve both games: `shared/dragons.js` (`SF_DRAGONS`). Game: `src/dragons.js`. Server:
`server/src/world/creatures.ts` (flight, breath, lairs) and `world.ts` (a tame one's breath, houses, stables).

## 2. The breeds

| | Moor drake | Cinder dragon | Rime dragon |
|---|---|---|---|
| Lairs | 6, the southern wilds | 3, Greyspine | 2, Northern Ridge |
| Health / blow, wild | 320 / 38–52 | 700 / 56–76 | 760 / 60–82 |
| Breath | none | fire, 72–88 | frost, 72–88 |
| Taming needed (official uo.com) | 84.3 | 93.9 | 96.3 |
| Control slots | 4 | 5 | 5 |
| Gold | 90–180 | 400–700 | 400–700 |
| Skinning | horned hide, meat, bone | 6–9 scales, 2–3 dragon hides, meat, bone | the same |

- **Lairs** stand on open ground in the far wilds, clear of towns, roads, altars and camps. A dead or tamed dragon is followed by
  another after 45 to 90 minutes. No house may be placed within 14 m of a lair, whether the switch is on or off.
- **Flight** is for show. A grown dragon left alone for a minute circles over its lair. It cannot be attacked there and attacks
  nobody. It comes down when someone living and visible is 16 m away, further than any bow or spell reaches, and takes two seconds.
- **Breath:** a cone 8 m long, fixed when the dragon starts and shown for one second. Whoever steps out is spared. Never in the first
  three seconds of a fight, then at most every ten seconds. It weakens as the dragon loses health. People take half the roll, as from
  every creature's spell, and half again when Resisting Spells (circle 6) holds. It is drawn with the painted breath (`VFX.breath`,
  approved by the owner 2026-12-23 with the other effects), over the cone kept faint on the ground.

## 3. Tame dragons

A tame dragon fights with softer numbers than a wild one (`tamed` in the table, `SK.tamedOf`), and Animal Lore says so before anyone
tames it. Its breath replaces a bite every ten seconds and strikes only the one it was sent at, so it never makes its master a
criminal over a bystander. A stable asks three times the usual fee. Deeds, trades, bonding, rare coats and quality grades work as for
any animal. Balance: [PET_BALANCE.md](../combat/PET_BALANCE.md).

## 4. Scales

Dragon scales make the dragon scale armour, whose recipes were in the game with nothing dropping the scales. A suit takes 72, about ten
grown dragons. An exceptional suit protects 37.8 a region, under exceptional valorite plate (42.8), and is lighter. Shops do not buy
scales (`playersOnly`).

## 5. Played fights with wild dragons (server rules, 20 each)

Won fights out of 20 and the mean time of those won. Everyone is Grand Master; warriors wear full plate, carry an
exceptional valorite axe and bandage themselves; four times in five a person steps out of a breath they see coming.

| Party | Moor drake | Cinder dragon | Rime dragon |
|---|---|---|---|
| One warrior | 20, 37 s | 8, 89 s | 3, 119 s |
| One mage | 0 | 0 | 0 |
| Tamer with a dread spider | 6, 25 s | 4, 81 s | 3, 88 s |
| Two warriors and a mage | 20, 13 s | 18, 45 s | 14, 55 s |
| Three warriors, a mage and a tamer | 20, 7 s | 20, 24 s | 20, 24 s |

- The mage is a simple script: energy bolts and heals until the mana runs out, no summons, fields or meditation. It says that mana
  alone cannot kill a dragon, not what a clever player can do.

## 6. What is left

1. From 28 December: concept pictures and one model from Ludo, at most 15 credits, then a trial picture for the owner's yes.
2. All movements rendered in Blender on the owner's PC, with a recoloured, smaller drake.
3. A fight on a phone-size screen with the real art, then the switch goes on.

Tests: `tests/server/unit/dragons.test.ts`, `tests/world-smoke/dragons.py`.
