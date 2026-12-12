# Stables and pack animals (UOR-5a, UOR-5b)

Renaissance-era pet keeping, the classic way, under Shardfall's own names. Asked for by the coordinator under the owner's standing
"work non-stop, don't ask" (2026-12-11); the plan row is UOR-5a / UOR-5b in `docs/design/UOR_AUDIT_AND_PLAN.md`. Mounts (UOR-5c)
are built since vNEXT (`docs/design/MOUNTS.md`); the riding renders (UOR-5d) are a later stage.

## Stables (UOR-5a)

**Who.** Every town's stablemaster keeps pets: Rolf Tanager at the King's Mews (Abeerdoom), Wat at the Bridle Yard (Mynoc), Dorn by
the Skara stable, and two new ones, Bree Holloway in Vespar and Wystan Selwyn in Moonglen. The new two are added last in the world's
population (`src/stables.js` `stablePopulate`, after the King's Rest lodgers), so no older actor id moves; they stand on the nearest
free tile to a fixed spot beside a town building. Online they are exported as trainer posts with role `stable`
(`server/data/economy.json`), like the other three. All of them still teach Taming, Lore, Veterinary and Herding.

**Rules** (`src/skills.js` `SF.SK.STABLE` and its functions, shared by the game and the server):

| Rule | Value | Source |
| --- | --- | --- |
| Slots | 2; 3 when Taming + Animal Lore + Veterinary ≥ 160; 4 at 200; 5 at 240; +1 for every 10 points past 90 of each of the three skills at 100 or more (capped at 15: with 5 pets that fills the 20 rows the pets column holds) | RunUO pre-AoS `AnimalTrainer.GetMaxStabled` |
| Fee to stable | 30 gold, a real week's keep | the era's animal trainer ("30 gold per pet for a real week's stable time") |
| Longer stays | 5 gold for each further whole real day, at most 150, paid at the claim | Shardfall's addition (the era charged once); keeps a forgotten pet affordable |
| Paid from | the bank first, then the backpack; all or nothing | the era drew on the bank |
| Reach | the pet within 8 m of its owner | Shardfall |
| Claim | any stablemaster; needs a free follower place (`SK.PET_LIMIT`); the pet comes out wonderfully happy (fed), following, beside its owner | the era: stables were one ledger per character; claimed pets at full loyalty |
| Never | summons; a dead pet; (UOR-5b) a pack animal still carrying goods ("You need to unload your pet.") | the era |

**Offline** the rows are `char.stabled` in the save (`{ id, type, name, hp, since, slots }`, `since` in real ms). A stabled pet keeps
its actor id (the id is released when it goes in and claimed again when it comes out). Events `PetStabled` and `PetClaimed`.

**Online** (`server/src/world/world.ts` `stableView`, `stableCounter`): counter ops `stable { pet: nid }` and `claim { row }` at a
keeper whose role is `stable`. The stabled pets are rows of the same `game.characters.pets` column with `st` (no migration). The fee
and the pet rows are written in one transaction with the items (the gateway's `progressOf` carries the rows; the position save skips
them while an item write is pending), so a pet never leaves or comes back without its fee. Each fee is a journal row with category
`stable` (a sink), op `counter.stable` / `counter.claim`, detail `{ pet, type }`. The counter view carries
`stable { max, fee, rows, pets }`; the page draws it with the same `stableBlock` as offline.

## Pack animals (UOR-5b)

Walking storage, as the era's pack horse and pack llama, under our own names: a **pack horse** and a **pack mule**, sold tame by every
stablemaster (their panel lists them under the stable). Reuses the horse's art (bestiary v1.3.0, drawn through `BALIAS`; the mule
smaller and dun where the sheet has a colour mask); no Ludo, no new renders. Riding a horse: `docs/design/MOUNTS.md` (UOR-5c).

| Rule | Value | Note |
|---|---|---|
| Price | pack horse 630 gold, pack mule 490, from the backpack | close to the era's vendor prices |
| Carries | pack horse 1,600 wt, pack mule 1,200 wt; at most 60 stacks | `SK.PACK_BEASTS`, `SK.packKg`, `SK.PACK_STACKS` |
| Follower place | one, like any pet; tame from the start (loyalty full), eats greens | `SK.packBuyRefusal`; `TAME_MIN` 11.1 so the rows load like any pet's |
| Load / unload | tap it, **Pack**: its pack opens; Load from your backpack, Take back, within 2.5 m | `SK.PACK_REACH` |
| Never carries | gold or bank notes (online, coin is counted only where characters keep it), starter things, the journal | `SK.packLoadRefusal` (our choice) |
| Dies, goes wild, dismissed | its pack falls where it stood as a pile anyone may take (full loot), 10 minutes | the era |
| Stable | only empty ("You need to unload your pet.") | the era |
| Saved | with the pet: offline `pets[].pack`, online the pet row's `pack` in `game.characters.pets` | no migration |

Offline: `src/packbeasts.js` (species from the horse after the bestiary loads, the stablemaster's sale, the pack window, `packDrop`).
Online: counter `beast { itemDef }` at a stablemaster buys one (journaled `stable`, a sink); `pet { op: 'pack' | 'load' | 'unload', nid,
item?, qty? }` shows and moves the pack (`World.packOp`: `SF.transfer` with the animal's weight cap). The pack lives on the pet
(`PetState.pack`) and is saved in its row, which the gateway writes in the same transaction as the character's items, so a load or an
unload is one write and nothing can be in both places. A pack that falls is journaled from the owner to the ground (`packdrop`) and
written with the owner's items (rule 7). A saved pack is cleaned on load (`pets.ts cleanPack`: known, whole items only, no coin, at
most 60 stacks). Tests: `tests/server/unit/stables.test.ts`, the pack part of `tests/pet-smoke/run.py`.
