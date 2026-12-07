# The knowledge skills and Begging online (MP-05-08d)

Anatomy, Evaluating Intelligence, Arms Lore, Item Identification, Taste Identification, Forensic Evaluation, Spirit Speak and
Begging run on the server by the offline rules (`src/game.js` anatomyCheck, evalUse, `ITEM_SKILL.armslore` / `ITEM_SKILL.taste`,
`TASKS.appraise`, forensicUse, spiritUse, begUse; `src/rules.js` `SF.anatomyRead`; `src/skills.js` `SK.readExact`, `SK.intWord`,
`SK.conditionWord`, `SK.dmgWord`, `SK.arWord`, `SK.BEG`, `SK.begAmount`, `SK.spiritFor`). The pure parts are in
`server/src/world/lore.ts`; `World` checks reach, sight and cooldowns, rolls the skill as one command (so the gain is saved with
it) and answers with the game's own line. Tests: `tests/server/unit/lore.test.ts`.

## Messages

| Client sends | What it does |
| --- | --- |
| `lore { op: 'anatomy', nid }` | Yourself, another character, a creature or a pet within 8 m in sight. Anatomy 0-100, then `SF.anatomyRead` on the skill: strength and dexterity bands that narrow with skill, stamina from 80. 1 s apart. |
| `lore { op: 'evalint', nid }` | The same targets, or a townsperson (INT 40). Evaluating Intelligence 0-100; exact INT and mana from 76 (`SK.readExact`). 1 s apart. |
| `item { op: 'armslore', item }` | A weapon or a piece of armour (no jewellery), in the pack or worn. Arms Lore 0-100: condition (figures from 50), exceptional quality, damage or armour words (figures from 76), venom charges. 1 s apart. Reveals. |
| `item { op: 'taste', item }` | Food, drink or a potion in the pack. Taste Identification 0-100: poison and its strength, a potion named; the piece is marked `tasted`. 1 s apart. Reveals. |
| `item { op: 'appraise', item }` | `SF.APPRAISE_TIME` (0.75 s) standing still, then Item Identification 0-100: the worth (an error that narrows with skill), the maker, poison, a merchant's price; a magic property is named and the item loses `unid` (saved). |
| `lore { op: 'forensic', nid? }` | Remains within 3 m (the chosen ones, else the nearest; not piles or chest loot): whose, how long ago, and from 50 who killed them. Else a chest within 2 m whose lock was picked: how long ago, and from 40 by whom. 1 s apart. Reveals. |
| `lore { op: 'spirit' }` | Spirit Speak 0-100, 10 s apart. A success opens the netherworld for `SK.spiritFor(skill)` s (60 + skill); the page then hears the graveyard whispers at night, as offline. Reveals. |
| `lore { op: 'beg', nid }` | A townsperson (not a guard) within 2.5 m in sight, 10 s apart. Begging 0-100; a success takes `SK.begAmount` from their purse. Each townsperson gives once in 10 minutes (to anyone); a refusal holds them a minute. Reveals. |

The character hears `combat { k: 'lore', op, ok, msg, t?, item?, dur?, gold?, ask?, reply?, poison?, magic? }`; an appraisal
first `ph: 'begin', dur`, and `ph: 'stop'` when moving interrupts it. Begging's `ask` and `reply` are the beggar's and the
townsperson's lines, shown overhead on the page. Refusals: `combat { k: 'refused', what: 'lore' | 'item', reason }`. The
welcome's `authoritative.lore` says the server does these. No protocol version change.

## What is kept

- A failed or successful check is a skill use: the gain is written with the character, as every other skill online.
- Taste Identification's `tasted` mark and Item Identification's removal of `unid` change the item and are saved with it.
- Cooldowns, the netherworld's time, an appraisal under way and the townsfolk's purses are live state, not saved. A reconnect keeps
  the cooldowns.
- Forensic Evaluation: when remains fell is not saved (remains back from a restart are "dead for some time"); who killed them is
  (the ground row's `by`). A character's body now records its killer when a someone did it (not poison, a trap, a flood or
  bleeding). Who forced a chest's lock is live state.

## Begging and the economy

Offline a townsperson's purse is in their pack (3-25 gold, `npcPack`). Online each townsperson has a purse per realm, rolled from
their id and the world day (3-25 gold), filled again each new day and on a restart. Every gold coin begged is a source in the
economy journal: op `beg`, category `begging`, the townsperson's id in `detail.folk`. The most one townsperson can give in a day is
25 gold (in at most a few begs, 10 minutes apart).

## Not yet

- Begging from shopkeepers (their gold is the shop purse, `docs/server/SHOP_PURSES.md`) and from the travelling merchant's guard.
- Ghost speech: online, ghosts' words are not garbled for the living, so Spirit Speak only opens the netherworld's whispers.
- Arms Lore and Taste Identification on items in the bank or on the ground.
