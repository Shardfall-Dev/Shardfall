# Bank notes and rune tomes (UOR-1a, UOR-1b)

Stage UOR-1 of [UOR_AUDIT_AND_PLAN.md](UOR_AUDIT_AND_PLAN.md): two travel-and-trade conveniences of the Renaissance era, under
Shardfall's own names. Offline and online use the same rules (`src/rules.js` for notes, `src/magery.js` for tomes); online the
server applies them and journals every change.

## Bank notes (UOR-1a)

- **Write**: at any banker (or the camp strongbox), the bank panel's "Write a bank note for N gold" takes N gold out of the
  bank and puts one note in the backpack. N is a whole number from `SF.NOTE.MIN` (100; 1,000 until the 2026-12-13 playtest, which found a new character could never write one for the starter lesson A Note for the Road) to `SF.NOTE.MAX` (1,000,000). The
  backpack's carrying limits apply (a note weighs 0.01 kg and needs a free slot). Refused, nothing changes.
- **The note** (`bank_note`) is an ordinary item: it never stacks, carries its value as a property (`value`) and its name
  ("Bank note · 25,000 gold"), can be traded, dropped, banked, stolen and looted like anything else, and lies on the body
  of a character who dies with it in the pack (full loot). No merchant buys it (`nosell`), so a note can never be sold for
  gold to a shop's purse.
- **Cash**: any banker cashes a note from the backpack or the bank into the bank of whoever brings it ("Cash" on the note's
  row). A note with a value outside the bounds (a damaged or forged row) is refused.
- **Gold supply** (online, [ECONOMY_LEDGER.md](../server/ECONOMY_LEDGER.md)): writing is one journal row in category
  `note_write` (a sink: `gold` −N, `moves` the writer −N, the note in `items`), cashing one row `note_cash` (a source: +N to the
  casher, the note's id in `items`). The gold supply therefore never counts the same coins twice, and the per-holder audit
  stays exact. `auditSupply` also reports `notes: { written, cashed, outstanding, held }`: `held` (notes on characters and on
  the saved ground) is never above `outstanding`; below it are notes that left the world uncashed (a body that rotted with
  one), whose gold simply stays out of the supply. No gold is ever made by a note.
- **Protocol**: `counter { op: 'note', at, qty }` (qty is the value) and `counter { op: 'cash', at, item }`, at a bank only;
  confirmed after commit like every counter command.

## Rune tomes (UOR-1b)

- **The tome** (`rune_tome`, 1 kg): holds up to `MG.TOME.RUNES` (16) marked places and up to `MG.TOME.CHARGES` (10)
  charges, as item properties `runes: [{ x, y, name }]` and `charges`. Sold by the reagent sellers (250 gold) and made by
  Inscription (45.0, difficulty 65; 8 blank scrolls, a Rune Recall scroll and a Rune Gate scroll; `insc_rune_tome`).
- **Open** on the tome shows its places. "Put in marked runes" moves every marked rune from the backpack into the tome (the
  runes are used up; a blank rune is refused). "Take out" turns a place back into a marked rune in the backpack (within the
  carrying limits). "Bind Recall scrolls" turns Rune Recall scrolls from the backpack into charges, up to the limit.
- **Casting**: Rune Recall and Rune Gate offer every place in every tome in the pack beside the loose runes (the rune panel);
  Mark Rune refuses a tome (mark a rune, then put it in). The travel rules are the runes' own (travelCheck, landing spots, the
  gate pair).
- **Charges**: "Recall (charge)" on a place spends one charge on Rune Recall to it with no scroll, reagents, mana or Magery
  (the old travel books worked for anyone). It still takes Recall's preparation time; moving or a blow breaks it at no cost,
  and the charge is spent only when the recall goes. If the place is blocked or the traveller is over the carrying limit, the
  recall is refused and the charge kept. A charge never fizzles and teaches nothing.
- **Online**: item ops `tomeadd { item: rune, into: tome }`, `tomeout { item: tome, entry }`, `tomecharge { item: tome }`
  (journaled like a scroll learned: what was used up or made, no gold); `cast { op: 'release', rune: tome, entry }` for
  Recall and Gate; `cast { op: 'prep', spell: 'magery.32', tome, entry }` for a charge (journaled `spell.charge`). The page
  hears `combat { k: 'tome', op, msg }` and the inventory.

## Rune libraries (SBX-2)

A rune tome locked down in a house is a rune library: those the house lets use it travel from it, spend its charges and bind
scrolls into it without carrying it. Rules and protocol in [HOUSING.md](HOUSING.md) section 5.4.

## Tests

`tests/server/unit/notes-tomes.test.ts` (rules, protocol, counters and journal rows, tome ops, recall and gate to an entry,
charges) and `tests/magery-smoke/tome.js` (the offline panels in the browser).
