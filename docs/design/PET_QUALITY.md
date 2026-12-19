# Pet quality grades

Owner, 2026-12-19: "Skoro staty rosna tylko o 20% max, powinne byc mozliwosc szukania zwierzaka z wyzszymi statami przez animal lore. Ordinary, weak, etc, z 8 roznych. a b rzadki legendary." and "te weak do legendary to oczywiscie skille wyjsciowe ktore mozna potem podniesc o 20%".

## Rules (`src/skills.js` `SK.PET_QUALITY`, `SK.petBase`, `SK.petMaxHp`, `SK.qualWords`)

Every tameable animal that the world raises (the boot fill and every respawn, offline and online) is born to one of eight grades. The grade sets a tamed pet's **starting** fighting, defence, blows and health. Training (`SK.PET_GROW`) then adds up to 20 % on top of those starting numbers.

| Grade | Starting numbers | Chance | About one in |
|---|---|---|---|
| Weak | −12 % | 15 % | 7 |
| Poor | −6 % | 25 % | 4 |
| Ordinary | ±0 | 35 % | 3 |
| Fine | +3 % | 15 % | 7 |
| Strong | +6 % | 7 % | 14 |
| Superior | +9 % | 2.5 % | 40 |
| Exceptional | +12 % | 0.45 % | 220 |
| Legendary | +15 % | 0.05 % | 2,000 |

- **Ceiling:** a Legendary pet that is fully trained is about its kind × 1.15 × 1.2 ≈ **1.38**. A bonded, fully trained Ordinary pet is ×1.2.
- **Seeing it:** Animal Lore names the grade and shows the starting numbers, both on a wild animal (so tamers can hunt for a strong one) and on a pet: "Its build: Superior (+9 % on its starting numbers); it starts with health …". A pet deed's name and tooltip show it too (`PET_DEEDS.md`).
- **Kept for life:** through taming, the stables, riding, death as a spirit and revival, a deed, the trade window and saves. It is stored as `q` (0–7) on the pet row, stabled row, creature save row (offline and online index 14) and deed. No migration: a row without `q` is Ordinary.
- **Separate from coats:** a grade has nothing to do with the rare coat (`RARE_HUES.md`), and the two stack. A spectral Legendary horse is possible, at about 1 in 100 million respawns.

## Calls taken (owner asleep; the coordinator asked us to decide)

1. **Grade names:** Weak, Poor, Ordinary, Fine, Strong, Superior, Exceptional, Legendary. "Rare" was avoided so it isn't confused with rare coats.
2. **Legendary is +15 %, not more.** With training, the ceiling is ×1.38, which keeps pets inside the PvP and boss balance (no new pet beats its kind's next tier).
3. **A wild animal fights as its kind.** The grade matters once it is tamed, so no hunting ground, dungeon or boss changes. Its health becomes its grade's when it is tamed (the current health is scaled).
4. **No grade** for bought pack and riding animals, summons, pets from before grades (Ordinary), or non-tameable creatures and bosses.
5. **Each world rolls grades on its own dice** (online: the `quality:` stream), so no other roll moves.

## Tests

- `tests/server/unit/petquality.test.ts`: the table and ceiling, every tameable creature graded and saved, taming, Animal Lore, the stables, riding and a deed.
- `tests/pet-smoke/rarehues.py`: offline grade, taming health, lore, save and reload, and the deed.
