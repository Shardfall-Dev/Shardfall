# Pet deeds

Owner, 2026-12-19 (testing a tamer): "A potem sprzedaz, rozmowa dwoch graczy i przekazanie deed na horse... Wlasnie, mamy deed na horse?"
and "jak sprawdzisz deed na konia czy kazde inne zwierze powinien powiedziec jakie ma staty i skille".

The era's way to sell a pet as an item, on top of the trade window (UOR-3g, which hands over a live pet).

## Rules (`src/skills.js` `SK.PET_DEED_LINES`, `SK.petDeedItem`, `SK.petDeedPet`, `SK.petDeedLines`)

- **Writing a deed:** at any stablemaster, a pet you keep in the stables has a **Deed** button. Its keep is paid up to the day (`SK.stableDue`, bank first, then the backpack). The pet leaves the stable and lives in a `pet_deed` item in your backpack. The pack must have room for it.
- **The deed** is a plain item (`trade`, `nosell`, 0.1 kg). You can carry it, bank it, trade it, put it on a player vendor or give it away. No merchant buys it. Its name says what it holds, for example "Pet deed · ember red reed boar (Superior)". Its tooltip shows the animal's grade (`PET_QUALITY.md`), health, fighting, defence, blows and armour as it would come out (grade and training), and what it has learned.
- **What travels in the deed:** the animal's kind, health, rare coat (`RARE_HUES.md`), quality grade and training (`SK.PET_GROW`). **Never its bond:** a pet that changes hands bonds again, as through the trade window.
- **Claiming:** whoever brings the deed to **any** stablemaster presses **Claim from deed**. They need a free follower place (`SK.slotRefusal`). The animal comes out fed, following and unbonded, and the deed is used up.
- A deed that names no animal the stables know, or a damaged one, is refused ("This deed names no animal I can find.") and stays in the pack.

## Offline and online

- **Offline:** `src/stables.js` `stableDeed` and `stableDeedOut` (ACT `stabledeed` / `stabledeedout`, event `PetDeeded`).
- **Online:** counter `petdeed { at, row }` and `petclaim { at, item }` at a keeper whose role is `stable` (`World.stableCounter`). Both are journaled `stable` with the deed's item move (`counter.petdeed` / `counter.petclaim`). The deed's data is the item's `pet` prop, written only by the server, and is checked again at the claim.

## Tests

- `tests/server/unit/petdeeds.test.ts`: write, hand over, claim, double use, full followers, a bad deed.
- `tests/server/unit/petquality.test.ts`: the deed keeps the grade.
- `tests/pet-smoke/rarehues.py`: offline stable, deed, claim and tooltip.
