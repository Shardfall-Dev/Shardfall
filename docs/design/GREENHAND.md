# Greenhand: new-player protection

**Owner decision, 2026-12-06 (Asmax, word for word):** "Full loot is full loot period", then "Maybe no full loot for first 5hrs of gameplay. Green name", then "Oh yeah, lets fully copy young status changed into greenhand here".

So Anniabreen is a full-loot world, with one exception: a new player's first 5 hours of play. That standing is called **Greenhand**. It copies the classic new-player ("young") status of the original game rule by rule, under our own name and text, with the owner's 5 hours of play in place of the original's 40 hours.

The rules live in one shared file, `shared/greenhand.js` (`SF_GREENHAND`), used by the game and the server. The game's side is `src/greenhand.js`. The server's side is in `server/src/world/world.ts` ("the Greenhand standing") and `server/src/world/creatures.ts` (`held`).

## The rules, and the classic rule each one copies

Source for the classic rules: the official uo.com new-player page (fetched 2026-12-06). Where the official page is silent, a community source is named.

| Greenhand | Classic rule |
| --- | --- |
| A green name with the tag "(Greenhand)", seen by everyone. Criminal grey and murderer red still win. | The name carried a "young" tag. The owner asked for a green name. |
| Creatures that would attack on sight hold back. They fight back if the Greenhand (or its pet) struck them in the last minute. Tutorial practice creatures, trap and treasure guardians and creatures woken by the player's own action (a mimic, a taming bite, a caught theft) are not held back. | "Monsters that would normally attack on sight won't attack you, except in self-defense or if they are quest monsters." |
| The journal says when a creature held back ("The orc eyes you, but leaves a Greenhand be."), at most every 8 seconds and once per creature. | "If a monster wants to attack, you'll get a journal message, which helps you learn which monsters are hostile." |
| Death keeps every belonging (no body is left) and carries the ghost to the nearest healer or shrine, where it can be restored at once. Never across water: a death on the mainland never goes to a shrine on an island, such as Brackenwold's. | "When you die, you're teleported to a healer and keep your belongings." |
| Restored to life (shrine, healer, bandage or the bound shrine), a Greenhand has full health; everyone else a quarter (`GH.restored`, 2026-12-25). | Healers looked after new players. Our own reading: a first death should not cost minutes of waiting. |
| Restored at a shrine or by a healer, everyone (not only a Greenhand) is left alone by creatures and outlaws for 8 s, or until they or their pet attack, begin a spell that fights, steal or provoke (`SPARE_S`, `spareEnds`; 2027-01-02). | A tamer who stood up beside hostile creatures died over 70 times in six minutes. Healing, travelling and walking to your body keep it; players are not held back by it. |
| No other player may harm a Greenhand, and a Greenhand may harm no other player. Offline, a Greenhand may not attack an innocent townsperson either. | The original kept new players out of the lands where players can attack each other. Anniabreen is one land, so the protection goes both ways instead. |
| A Greenhand may not steal. | "You can't steal from other players or NPCs." |
| A Greenhand may loot a creature someone else killed only two minutes after it fell. | "You can't loot monsters you didn't kill until two minutes after they die." |
| A Greenhand's own kill (or a pet's) of a creature below difficulty 50 that carries coin leaves 6 to 12 more gold (`GH.PURSE`, owner, 2026-12-31). Animals that carry nothing still carry nothing. | Our own rule: a new mage ran out of money for reagents within the first hour. Only a Greenhand's kills count, so nobody older can farm it. |
| Nobody else may loot a Greenhand's kill. | "Other players can't loot monsters you killed." |
| A Greenhand leaves the world at once on logout, from anywhere, with no five-minute linger (online: `safeRest` answers `'greenhand'`, `docs/server/LOGOUT.md`). | "You can log out instantly from anywhere." |
| It ends after 5 hours of play, counted only while playing. | The original ended after 40 hours logged in and 450 skill points. The owner set 5 hours of play. The skill condition is left out, so the standing never outlasts the owner's 5 hours. |
| It can be given up early: say "I WANT TO REVOKE MY GREENHAND STATUS" twice within 30 seconds (owner's wording, 2026-12-17; any case). It is gone for good. | Saying a renouncing line and confirming. Here the line is said a second time instead of a confirm window, which also works on a phone. |
| A Greenhand may not help a criminal or a murderer: no heal, cure, boon, ward, Night Sight, veil, bandage or return to life on a grey or red or on a grey or red's pet (a friendly area spell passes over them and their pets; owner, 2026-12-17, audit III), and no trade or party with one, either way; a Greenhand already in a party leaves it when another member turns grey or red, keeping the standing (GP-03, 2026-12-17). The refusal tells the player to revoke the status first (owner, 2026-12-17). | An owner rule, not a copy of a classic one: it stops an untouchable Greenhand alt from keeping a criminal or murderer alive (PL-05 audit O-03). |
| Online it belongs to the account, so a new character on an old account is not a Greenhand. Offline it belongs to the character, because each save is one character. | "It's tracked per account, not per character." |

Two classic perks are left out on purpose. Anniabreen has no separate young-only dungeon, and starter gold and gear are already given by character creation.

## State and saving

The state is `{ s, end }`. `s` is the seconds played as a Greenhand. `end` is `null` while the standing lasts, else `'time'`, `'renounced'` or `'veteran'`.

- **Offline:** `P.greenhand` is saved with the character (save field `char.greenhand`, additive, no version bump). A save from before this rule has no field and loads as a veteran. A damaged value also loads as a veteran: it never grants protection. Time counts with the game clock and at most a minute per tick.
- **Online:** two columns on `game.accounts`: `greenhand_s` and `greenhand_end` (migration `20261206190000_account_greenhand.sql`, additive). Every account that already had a character when the migration ran becomes a veteran. New accounts start as Greenhands. The world reads the standing at the hello, after the account's other writes have settled. It counts a second at a time while the character is in the world and connected, and writes it with the character's position. Seconds never go down and an end is never undone (`greatest`, `coalesce`).
- **Protocol:** the self state carries `gh` (minutes left) while the standing lasts. A player's public face carries `gh: true`. The event `combat { k: 'gh', ph }` has these phases: `held` (a creature held back), `armed` (the first renouncing line), `renounced`, `ended`, and `death` (the ghost was carried). Everyone in view is told `off: true` when the standing ends. A Greenhand's death event carries `gh: true` and `kept: true`.
- **Loot marks on remains** (`kc` for the killer, `kg` for whether the killer was a Greenhand, `at` for when it fell) are not saved with the ground. After a restart a kill counts as the wild's: anyone's.

## Tests

- `node tests/greenhand.test.js`: the pure rules.
- `python3 tests/greenhand-smoke/run.py Shardfall_vX.html`: the offline game in Chrome.
- `tests/server/unit/greenhand.test.ts`: the online world.

`__CC.quick` makes a veteran unless it is passed `greenhand: true`, so the other browser suites keep testing full-loot rules. The two server integration tests that need a body to loot mark their character a veteran.

## Open

- PvP and looting online landed with MP-07 (they call `GH.harmRefusal` and `GH.lootRefusal`).
