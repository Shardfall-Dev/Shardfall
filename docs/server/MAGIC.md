# Magic online (MP-05-06)

The server prepares, holds and releases spells with the game's own rules (`src/magery.js` `SF.MAGERY`, `src/skills.js`
`SF.SK`). Code: `server/src/world/magic.ts` (pure rules) and `World.cast` / `magicStep` / `land` in
`server/src/world/world.ts`. Client: `src/online.js` (`owCast`, `owRelease`, `owSpell`, `owMagicEvent`); the spellbook
panel, the held sign and the Cancel button are the offline ones (`src/magic.js`).

## Protocol

Client `cast { op, spell?, scroll?, nid?, rune?, x?, y?, name? }` (no longer reserved; `rune`, `x`/`y` and `name` are the travel spells', below):

| op | payload | what the server does |
|---|---|---|
| `prep` | `spell` (a spell id), `scroll` (read from a scroll) | castSlot's checks: book (or scroll), Magery gate, reagents, mana, not preparing, hands recovered. Mana is spent at once. |
| `release` | `nid`: yourself, a character or a creature; or `rune` (a rune's item id, with `name` for Mark Rune) or `x`, `y` (Blink Step) | the held spell's target kind, range (+0.5 m for lag) and line of sight; a refusal keeps the spell held |
| `cancel` | — | a preparation is interrupted (half the mana, rounded up, is lost); a held spell is let go |

The caster hears `combat { k: 'spell', ph }` with `ph` = `prep` (`dur`), `held` (`hold`, always `SF.MAGERY.HOLD` = 30 s),
`fizzle`, `faded`, `interrupted` (`reason`, `cost`), `letgo`, `released`. Everyone in view hears `cast` (the chant and
sign), `fizzle`, `missile` (`flight`), `spell` (the impact: `dmg`, `ward`, `resisted`, `hp`, `back` for a Mindburst that
backfires, `none` for equal minds) and `mend` (`amt`, `hp`). A refusal is `combat { k: 'refused', what: 'cast' }`.
The self state carries `mana` and `manaMax`; the welcome says `authoritative.magic`.

## Rules (as offline)

- Reagents (or the scroll) are taken when the preparation ends, fizzle or not, and journaled (`op 'spell.cast'`, items
  from the character) in the same write as the items. Offline they sit in escrow during the preparation: the same outcome
  with one write fewer. If they are gone by then (dropped mid-cast), the preparation is interrupted.
- The success roll is `MG.chance` and teaches Magery inside `SK.magCircleWindow` (a scroll two circles lower).
- A blow interrupts a preparation; a step beyond `SF.PREP_DRIFT` (0.3) too, for every spell, scroll, wand and charm
  (owner, 2026-12-28; `MG.WALK`, the list of exceptions, is empty). A held spell is never broken by blows or by weapon swings (CLAUDE.md, precasting).
- Damage: `MG.rollBase`, then `MG.resolveHit` with the recipient's resist (a creature's `resist`, else `diff − 15`; a
  character's Resisting Spells) and the caster's Evaluating Intelligence. A creature's ward soaks a spell too (a boss ward
  at most half). A struck creature turns on the caster.
- Mindburst: the weaker mind (caster INT against the target's INT, a creature's `int` else `20 + 0.6 diff`) takes a quarter of
  the difference; Evaluating Intelligence learns from each cast.
- Mana regenerates once a second at `SK.manaRegen` (INT, Meditation, armour interference). Active meditation is online since MP-05-06b (see "Meditation and learning scrolls").
- A creature's spell (a lich's or a boss's magic bolt `ranged2.magic`, the ash wisp's fire `magic`) is `game.js
  magicStrike`: it always lands for half its roll, halved again when Resisting Spells resists (`MG.resistChance` at the
  spell's circle against the creature's difficulty), and teaches Resisting Spells below `SK.resistMaxFor(circle)`.

## Online today (first group) and what follows

Online: Arcane Arrow, Inflict Harm, Cinderball, Forked Lightning, Aether Bolt, Delayed Explosion, Flame Pillar (direct and
delayed hits, at creatures or yourself), Mindburst, Lesser Mend and Greater Mend (yourself, another character or a
creature). Poison and cures (MP-05-06b): Cure Venom, Circle of Cure and Inflict Poison (below). The areas (MP-05-06b): Chain Lightning, Meteor Shower and Earthshaker (below). Every other spell is refused
at `prep` with nothing spent.

## Poison and cures (MP-05-06b)

- **Cure Venom** (`cleanse`; yourself, another character or a creature): `MG.cureChance(M, tier, 0)`. A character's poison is
  the use state's (`docs/server/USE.md`); a cure clears it and its pending ticks and gives one second of immunity
  (`game.js applyPoison` refuses new poison meanwhile, food included). Event `spell { a, t, id, cure: 'ok' | 'fail' | 'none' }`.
- **Circle of Cure** (`area_cleanse`; anchored on a character, yourself or a creature: a release names `nid`, a bare ground
  point is not online): everyone living within `sp.radius` (2 m) of the anchor and in its line of sight rolls
  `MG.cureChance(M, tier, 0.20)`. Event `spell { a, t, id, x, y, r, cured: [nid], failed: [nid] }`; the healthy are left out.
- **Inflict Poison** (`poison`): tier `MG.poisonTier(M)` (1 below 55, 2 to 79.9, 3 from 80), one lower
  (`MG.poisonOnResist`) when the recipient resists (`MG.resistChance` at circle 3; a creature's `resist`, a character's
  Resisting Spells). On a creature it is kept on the creature (`c.poison`, `SF.poisonOnto`: a stronger poison replaces, an
  equal or weaker one does nothing) and ticks `SF.POISON[tier]` every `SF.POISON_GAP` (2 s), `SF.POISON_TICKS` (4) times on the
  population's clock (`World.venomStep`, guarded as `venom`), told as `wound { why: 'poison' }` and credited to the caster while
  the caster is in the realm; the creature turns on the caster. On yourself it is a character's poison. On other characters it
  is refused (MP-07-00). Event `spell { a, t, id, poison: tier, resisted }` (`poison: 0`: resisted to nothing). Not saved: a
  creature's poison lasts 8 s, and a creature settled home with nobody near loses it.

## The areas (MP-05-06b)

- **Chain Lightning** and **Meteor Shower** (`shared_damage`; released on a creature, a character or yourself as the anchor, as
  Circle of Cure: a bare ground point is not online). The centre is the anchor's place at release; everyone in view hears
  `missile { a, t, id, flight, x, y, r }` (the warning ring, `r` = `sp.radius`, 2 m). After the impact delay (1 s) the creatures
  within the radius and in sight of the centre share one `MG.rollBase` pool (6d8) by `MG.splitPool` (whole shares, the remainder
  to the nearest, ties by nid); each share is a spell's impact (resist, the caster's Evaluating Intelligence, the creature's ward,
  `spell { a, t, id, dmg, ... }`) and turns the creature on the caster. One event names the blast first:
  `spell { a, t: anchor, id, x, y, r, area: victims, pool }`. Nobody inside: `area: 0`, the pool is lost. Evaluating Intelligence
  learns from the cast.
- **Earthshaker** (`area_percent_hit`, `sp.tgt` `self`: a release must name yourself, anything else is refused and the spell stays
  held): centred on the caster at release, 8 m; after 1 s every creature inside and in sight loses `MG.earthshaker(hp)` = half its
  current hit points (no resist; a ward soaks it first), so it never kills.
- The caster is never a victim; other characters inside share the pool, each an attack under the law and never a Greenhand
  (the PvP law, part 3b, `docs/design/PVP_LAW.md`). Code: `magic.ts areaBases`,
  `World.areaSpell` / `landArea`; tests `tests/server/unit/areas.test.ts`.

## Boons and hexes (MP-05-06b)

As `src/magic.js` applyStats / armorBoon / recomputeStats (`server/src/world/magic.ts`, `World.boon` / `hex` / `hexArea` /
`protectArea` / `restat`):

- **Stat boons** (`stat_bonus`: Fleet Agility, Fox Cunning, Giant Strength, Threefold Blessing; yourself, another character or a
  creature): `+MG.A(M)` (M/10) on each of the spell's stats for `MG.boonDuration(M)` (20 + M s). **Stat hexes** (`stat_penalty`:
  Stumble, Cloud Mind, Sap Strength, Threefold Curse; a creature or yourself): `−MG.A(M)` for `MG.hexDuration(M, R)` rounded up to a
  tick, R the recipient's Resisting Spells (a creature's `resist`); a hexed creature turns on the caster. **Mass Malison**
  (`stat_penalty_area`, anchored on a character or a creature): every creature within `sp.radius` (2 m) of the anchor and in its
  sight, each with its own duration; the caster is left out; other characters inside are hexed as an attack under the law, never a Greenhand (PvP law part 3b).
- One strongest positive and one strongest negative channel per stat (`MG.applyStatMod`); a weaker cast says `none: true`.
- **Ward of Protection** (`armor_boon`) and **Circle of Protection** (`area_armor_boon`, every living character within 3 m of the
  anchor and in its sight): `+MG.armorBonus(M)` (M/5) armour rating for `MG.boonDuration(M)`; a newer cast replaces it. It adds to
  the region armour a creature's blow meets (`creatureBlow` `mx.ar`), and a warded creature's to the armour a character's blow meets.
- On a character the channels live on its casting state (world clock). While any is active the natural stats are in `ch.base` and
  `ch.str / dex / int` are `MG.effectiveStat` (clamped 1..125): `SF.maxHp`, `maxMana`, `maxStam`, combat, Mindburst and mana
  regeneration read them. Pools never fill on a higher cap and clamp down on a lower one (a living character keeps 1 HP). Saves
  write the natural values (`progressOf` reads `ch.base`), and `SK.learn` lands a stat gain on `ch.base` (`ctx.stats || ch.base ||
  ch`). Death ends every boon, hex and ward.
- On a creature they live on `c.mg` (its population's clock): a strength channel scales its blows by `1 + Δ/100` (magic.js
  monRaw), a dexterity one adds Δ to its attack (monAcc). Cleared when it settles home.
- Events: `spell { a, t, id, stat: [...], amt: ±A, dur, none? }`, `spell { a, t, id, armor, dur }`, the areas `spell { a, t: anchor,
  id, x, y, r, hexed | warded: [nid], amt | armor }`. The character whose stats changed hears `combat { k: 'status', str, dex, int,
  base, mods: [{ s, v, left }], armor?: { v, left }, rose? }` (rose: a natural stat that rose under a boon); the page shows them as
  the offline chips.
- Told again on every new connection (`World.welcomeBack`, after the welcome): the `status`, the poison in the character (`use { id: 'poison',
  ph: 'poisoned', tier }`), a spell being prepared (`spell { ph: 'prep', dur }`) or held (`spell { ph: 'held', hold }`) with the seconds left, and
  a murder still to report. The page forgets what it held first, so nothing that ended during a dropped line stays on it.
- Not saved, as offline. Not online yet: a strength drop does not yet move gear the character can no longer carry to the pack
  (`SF.EQ.overStrength`, offline SF-QA-030).

## Wards (MP-05-06b)

`server/src/world/wards.ts` (`castWard`, `reboundHit`, `reflectFor`), `World.ward` / `rebound`, the `ward` hook of `creatureBlow`:

- Both go only on yourself (a release naming anyone else is refused and the spell stays held) and go off as they are held
  (magic.js prepTick: the server releases them itself). Casting one ends the other.
- **Rebounding Armor** (`melee_ward`): a pool of `MG.reactivePool(M)` (5 + M/5) for `MG.REACTIVE_LIFE` (120 s). A creature's own
  landed melee blow meets it before the armour and the parry (game.js applyBlow `meleeWard`, `MG.reactiveHit`): it soaks up to the
  pool, a fifth of the soaked amount (rounded down) wounds the striker (`wound { why: 'rebound' }`, never bounced again); a blow
  soaked whole stops there (no parry roll, its proc unapplied). A boss's bolt, a ranged creature's shot and creatures' spells pass it.
  The hit carries `absorbed`. A spent or expired pool is gone.
- **Mirror Ward** (`spell_ward`): one charge, kept until used or death (`reflectFor`: a reflectable single-target spell turns back
  on its caster and spends it). Creatures' spells are not reflectable (game.js magicStrike) and hostile spells between characters
  wait for MP-07-00, so online the charge is held and shown only.
- Events: `spell { a, t: a, id, rebound: pool, dur }` and `spell { a, t: a, id, mirror: true }`; the caster's `combat { k: 'status' }`
  carries `rebound: { pool, left }` and `mirror` (the offline chips). Not saved; death ends both.

## Travel (MP-05-06b)

`server/src/world/travel.ts` (`markRefusal`, `travelRefusal`, `blinkRefusal`, `runeOf`, `markName`) and `World.travel`, as `src/magic.js`
effectOn `movement`, runeSpell, travelCheck and the gate pair (`GATES`, gateTick, stepGate, landingSpot); `World.gate` steps through.

- **Blink Step** (`movement`): `release { x, y }`, a point within the spell's 9 m (+0.5 m for lag) and in the caster's sight. It must
  be ground a character may stand on in the realm's view (`COL.canStand`: a shut door blocks it), not a stair tile, and nobody (a
  living character, a creature or a keeper) may stand within 0.55 m of it. The page aims it like a ground spell offline (the range
  ring and the pointer ring).
- **Mark Rune** (`travel_preparation`): `release { rune, name }` names a rune in the pack; it now holds `{ x, y, name }`, the caster's
  exact point. Refused inside a dungeon level (every `LEVELS` pocket, exported in `server/data/resources.json` `pockets`) and on a
  stair tile. The page asks before a marked rune is overwritten (the offline "Overwrite mark?" panel). `name` is the page's own
  label of the place (game.js `ZONE_NAME` of `zoneAt`, which the server does not have): a label only, like a renamed rune, kept
  if it is plain text of at most 48 characters, else "a marked place". The mark is an item property, saved with the rune
  (`game.items.props`), shown in its name (`SF.itemName`: "Recall rune · …").
- **Rune Recall** (`travel`): `release { rune }` names a marked rune; the caster lands on the mark and keeps the rune. travelCheck:
  not a ghost, not over the carrying limit, not held by a Paralyzing Blow, and the mark must still be ground to stand on. The move
  is the shrine return's: the queued steps are dropped, the weapon is lowered, and the next state moves the page there like any
  correction. Counted in `/api/ready` as world `travels`.
- A refusal keeps the spell held. Events: `spell { a, t: a, id, from: [x, y], to: [x, y], end: 0 | 1 }` to everyone in view of
  each end (a ring for a rune, a puff for Blink Step); Mark Rune is told to the caster alone (`spell { a, t: a, id, mark: name }`)
  with the new inventory. No combat travel lock (it was never set offline either); no pets travel along (pets are not online yet).
- **Rune Gate** (`travel`, magery.52): `release { rune }` names a marked rune; travelCheck as Recall, then a pair of mouths opens for
  `MG.GATE_LIFE` (30 s), one where the caster stands and one at the mark; the caster stays. The gate is the realm's: everyone in the
  realm hears `combat { k: 'gate', id, a: [x, y], b: [x, y], ttl, by }` (like a door), and the welcome and a resync carry `gates`
  (`[{ id, a, b, ttl }]`). The page keeps them in the game's own `GATES`, so it draws them and asks "Step through?" in a mouth;
  Step through sends `gate { id }`. The server checks again: the gate still open, the traveller (anyone living, not only the
  caster) within 0.8 m of a mouth, travelCheck for the far mouth; then lands them on the nearest free legal point beside the far
  mouth (`landingSpot`: rings of 0.7 to 2.2 m in eight directions, standable, not a stair, the same dungeon level, in sight of the
  mouth, nobody within 0.55 m), the mouth itself as the last resort. Seen at both ends as Recall
  (`spell { …, from, to, end, gate }`). Either mouth works both ways. Refusals: `combat { k: 'refused', what: 'gate', reason }`.
  Gates are live state, not saved; `/api/ready` counts `gatesOpened` and `gateSteps`. Dispel Field closing a mouth comes with the
  fields.

- **Rune tomes** (UOR-1b, [BANK_NOTES_AND_RUNE_TOMES.md](../design/BANK_NOTES_AND_RUNE_TOMES.md)): Recall and Gate may name a tome's
  place, `release { rune: tome, entry }` (`SF.MAGERY.travelMark`); Mark Rune refuses a tome. `prep { spell: 'magery.32', tome, entry }`
  spends a charge on Recall (no scroll, reagents, mana or Magery; Recall's preparation; the charge is spent only when the recall
  goes, `World.chargePrep` and prepTick). Item ops `tomeadd`, `tomeout`, `tomecharge` fill and empty the tome.

## Containers (MP-05-06b)

`server/src/world/containers.ts` (`chestAt`, `chestSpell`, `runeBurst`) and `World.chestCast` / `World.springRune`, as `src/magic.js`
chestSpell and springRuneTrap with game.js liftLid. They work on the world's chests (MP-05-09b, `docs/server/DUNGEON_DEVICES.md`).

- `release { x, y }`: a point within the spell's 9 m (+0.5 m for lag) and in the caster's sight; the chest is the one whose centre is
  nearest the point within 1.4 m (a woken mimic's chest is not there). No chest there, out of range or out of sight: refused, still
  held. The page aims like a ground spell (the range ring and the pointer ring) and says "Tap a chest".
- **Rune Trap** (`trap`): one spark on the latch (`ChestState.rtrap`: the caster's Magery and Evaluating Intelligence, and who set it);
  a second is told "already" and spends the spell. It fires the next time the lid lifts (after an ordinary trap) or the open chest is
  looked into: `MG.rollBase('magery.13')` at the trapper's Magery, `half_then_focus` against the victim's Resisting Spells. On anyone
  but its setter it is the setter's attack under the law (PvP law part 3b); a Greenhand is spared (the spark bursts harming no one).
- **Unravel Trap** (`disarm`): pulls the spark. Ordinary chest traps stay Remove Trap's (MP-05-09c), as offline.
- **Arcane Lock** (`lock`): seals only a container its caster owns, and no world chest is anyone's: refused, still held.
- **Open Seal** (`unlock`): with Magery at least 20 / 40 / 70 for the first / second / third tier (`CONTAINERS.MLOCK_REQ`, the book's
  40 and 70), the chest's lock is undone for 10 minutes (`ChestState.unsealed`): the next `chest { op: 'open' }` by anyone in reach
  lifts the lid with no lockpick and no pick time, and an armed trap still fires (SF-QA-011). Too weak: `res: 'strong'` with `need`,
  the spell is spent. An open chest or a lock already undone is told so (spent). A relock clears it.
- **Far Hand** (`object_use`): touches the latch from afar; a rune trap there fires (on whoever stands within 1 m of the latch, under
  the same rule), otherwise nothing happens. It never lifts a lid or takes loot.
- Events, to everyone in view of the chest: `spell { a, id, chest: [x, y], res, need?, sprung? }` (`res`: set, already, pulled, none,
  unsealed, undone, open, strong, touch) and, when a spark fires, `trap { x, y, how: 'rune', t?, dmg?, resisted? }`. Rune traps and
  undone locks are the realm's live chest state, not saved (like the traps rolled since the start). Tests
  `tests/server/unit/chest-spells.test.ts`.

## Fields (MP-05-06b)

`server/src/world/fields.ts` (`fieldPlan`, `touch`) and `World.fieldCast` / `World.fieldStep`, as `src/magic.js` placeField, fieldTick
and dispelField. Wall of Stone, Wall of Flame, Wall of Venom, Wall of Paralysis, Wall of Aether and Dispel Field.

- `release { x, y }`: a point within 9 m (+0.5 m for lag) and in the caster's sight. A wall is `MG.fieldTiles`: the spell's segments
  in a line across the cast direction, centred on the point's tile. Off-map, blocking, water and stair tiles are unusable; a solid wall
  (stone, aether) also needs its tiles free of anyone living and at least 2 tiles from a shrine. The wall keeps the unbroken run
  through the centre tile; an unusable centre is refused and the spell stays held. A wall lasts `MG.fieldLife(id, M)` seconds.
- Walls are the realm's, like a gate: everyone in the realm hears `combat { k: 'field', id, sid, kind, segs: [[x, y, i], …], ttl, by }`
  and `combat { k: 'unfield', id, x, y, by }` when a segment is dispelled; the welcome and a resync carry `fields` (the same records).
  Live state, not saved: after a restart no wall stands.
- **Wall of Stone** and **Wall of Aether** block walking: they go into the realm's walkable view (`shared/collision.js` `setFields`,
  a body is refused when its centre's tile holds one, as game.js canStand), so characters, the page's prediction and creatures are
  blocked alike. Stone also blocks sight (`Population.los`: spells, arrows, creature sight); aether does not.
- **Wall of Flame**: one pulse a second at most per walker per cast, 2 damage, halved when resisted (`half_only` at the fourth circle).
  **Wall of Venom**: a poison attempt on entering (`MG.poisonTier`, one tier lower when resisted at the fifth circle) and one retry
  after 2 s on the wall when it did not take. **Wall of Paralysis**: bound on entering for `MG.bindDuration` (bosses immune), once
  per entry, through `bindCast` like the spell: the freshly freed are immune and the wall's bind starts the immunity (QA III #506,
  QA-023). What happened is told as `combat { k: 'fieldhit', f, t, kind, dmg?, poison?, bound?, immune?, resisted? }` (fire on a creature
  is the usual `wound` with `why: 'fire'`).
- Walls touch creatures (not pets), their own caster, and every other character but a Greenhand: touching another character is the
  caster's attack under the law (PvP law part 3b), the same rule as a rune trap.
- **Dispel Field** (`field_removal`): the point names a gate mouth within 1.2 m (it closes to new arrivals: `combat { k: 'gateshut',
  id, m: 'a' | 'b', by }`, the gate's payload carries `shut`, and `gate { id }` from that mouth is refused) or else a wall segment
  (one segment unravels, the rest holds). Neither: refused, still held.
- Tests `tests/server/unit/fields.test.ts`.

## Summons (MP-05-06b)

`server/src/world/conjure.ts` (pure) and `World.conjureCast` / `conjuredStep` / `conjuredPick` / `conjuredHits`, with the population's
`conjure` / `summonAct` (`server/src/world/creatures.ts`); offline: `src/magic.js` summonAt, summonTarget, summonTick, summonMelee,
summonRanged, banish and `src/magery.js` `MG.wild`, `MG.summonLife`, `MG.banishChance`.

- A summon is called at a point (`cast { op: 'release', x, y }`): **Spirit Blades** and **Aether Vortex** (wild) on free ground
  within 9 m and in sight; **Call Creature** (a conjured boar or hound) and **Call Air / Earth / Fire / Water Elemental** and **Call
  Abyssal Daemon** (controlled) on free ground within 2 m (the `adjacent` target). Free ground: standable (pet ground), no stair,
  nobody living within 0.55 m. Each takes its spell's control slots; every pet takes slots too (a tamed pet 1), 2 in all
  (`SF.TAME.slots`). A refusal leaves the spell held.
- It is a live pet with `c.summon` (spell, wild, banish difficulty, how it picks, the caster's Magery, the spell's circle, slots, its
  bolt, when it fades): everyone in view sees `combat { k: 'conjure', a, t, id, x, y, wild?, ttl }`, then a creature whose
  `actor.enter` carries `owner`, `ownerName`, `summon: id`, `wild?` and `ttl`. Its type is Call Creature's boar or hound, else
  `conj:<spell id>`; its numbers are the spell's (`speciesOf`: attack 60, defence 30, the melee range, no armour).
- A **controlled** summon obeys `pet { op: follow | stay | attack | release }` at once (no control roll), walks into its reach and
  strikes at its melee pace (`beastBlow` against the other's defence and armour), and the elementals and the daemon that have a
  bolt stop where it reaches and they can see: the same hit roll, then the bolt as spell damage at the spell's circle, halved
  when resisted (`combat { k: 'bolt' }` then the usual `hit` / `miss` with `spell`). It lasts `4 × Magery` s.
- A **wild** summon ignores orders and picks its own victim every 2 s: within 6 m, the highest Tactics (Spirit Blades; a creature's
  attack) or Intelligence (Aether Vortex), then the nearest: any creature or pet, its own caster, and (the PvP law, part 3c) any
  other character not hidden, as offline; against a character it strikes like a creature (armour, parry, Rebounding Armor), and
  against anyone but its caster that is its caster's attack under the law (never at a Greenhand, never a Greenhand's summon). The vortex's wounding blows poison (tier 2) one time in four. It lasts 90 s.
- What a summon strikes turns on it, as on a pet; what it kills leaves remains credited to its caster. A character's blow, shot or
  harmful spell reaches someone else's summon as it does their pet (an attack on its caster: `docs/design/PVP_LAW.md` part 3c). A summon at 0 is gone (`combat { k: 'pet', ph: 'died' }` to the owner).
- **Banish Summon** (`dispel`, names a summon by nid) and **Mass Banishment** (`area_dispel`, an anchor nid or a point; every summon
  within 3 m): `MG.banishChance(M, difficulty, mass)` each (+0.10 for the mass spell). Everyone in view sees `combat { k: 'spell',
  …, banished: [nid…], held: [nid…] }` and `combat { k: 'banished', t, why: 'banished' }` as each goes; a time-out is `why: 'faded'`.
  They reach anyone's summons; banishing someone else's is an attack on its caster under the law, whether it goes or holds (the PvP
  law, part 3c; never a Greenhand's, nor by one).
- Never saved: a summon fades with time and leaves the world with its caster (`petsOut`); it is never in the character's pet rows.
- Tests `tests/server/unit/summons-spells.test.ts`.

Not online yet, one group per PR (MP-05-06b onward in `docs/server/MP_BACKLOG.md`): hostile spells against other characters (waits for the PvP contract, MP-07-00); casting with a weapon
drawn adds no stow delay online yet.

## Provisions, Night Sight, Restore Life (MP-05-06b)

`server/src/world/provisions.ts` (pure) and `World.conjureRations` / `nightSight` / `restoreLife`; offline: `src/magic.js` effectOn
`provision`, `vision`, `resurrection` and `src/magery.js` `MG.nightSight`.

- **Conjure Rations** (`provision`, `cast { op: 'release', nid: yourself }`): one travel loaf, cooked fish or soft cheese with equal
  odds into the backpack within the carrying capacity (`SF.EQ.capFor`). A pack that cannot take it refuses the release ("waits for
  room") and the spell stays held. The ration comes from nothing: one journal row `op 'spell.provision'` (the item to the
  character), saved at once with the items; everyone in view sees `combat { k: 'spell', a, t, id, food }`.
- **Night Sight** (`vision`, yourself, another character or a creature): `MG.nightSight(M)` = 120 + 3M seconds for that character;
  a newer cast replaces the time left. The character's `combat { k: 'status' }` carries `night` (seconds left); the page lifts its
  darkness while it runs (`living.js` nightSight). On a creature nothing happens (offline: a floater). Everyone in view sees
  `combat { k: 'spell', a, t, id, night }` (0 on a creature). Not saved; death ends it; its end is told with a status.
- **Restore Life** (`resurrection`, names another character's ghost by nid): within the spell's 2 m (+0.5) and in sight, or the
  release is refused and the spell stays held. The ghost comes back where it stands at a quarter of its health and a fifth of its
  stamina and mana (as a bandage or a shrine restores); everyone in view sees `combat { k: 'spell', a, t, id, res: 1 }` and the
  usual `res { t, name, by }`. Offline the spell offers an ally its return; online the ghost being there is its asking, as with a
  bandage.
- Tests `tests/server/unit/provisions.test.ts`.

## Mana spells and Paralyzing Bind (MP-05-06b)

`server/src/world/magic.ts` `manaCast` / `bindCast` (pure) and `World.manaSpell` / `bindSpell`; offline: `src/magic.js`
`manaSpell` and `bindActor`.

- **Drain Mana** (`mana_attack`) and **Mana Siphon** (`mana_transfer`), on yourself or a creature: one resist roll
  (`MG.resistChance` at the spell's circle; a creature with its species' resist, a character with Resisting Spells) negates it.
  Otherwise Drain Mana removes the lesser of the target's mana and `MG.drainAmount(M)` (M/2) and the caster gets none; Mana Siphon
  moves the smallest of the target's mana, the caster's empty room and `MG.vampAmount(M)` (M). No creature has mana today, so on a
  creature the roll is made, the creature turns on the caster, and nothing moves (`none`). Everyone in view sees
  `combat { k: 'spell', a, t, id, mana: n, resisted?, none? }`.
- **Paralyzing Bind** (`control`, yourself or a creature): `MG.bindDuration` (2 s on a character, 4 + 0.08 M on a creature, both
  shortened by 0.3 % per point of resist), rounded up to the tick, held as `rootUntil` (the same hold as a Paralyzing Blow or a Wall
  of Paralysis: the creature stands still, your own steps stop). Bosses are immune, and so is anyone for `MG.CONTROL_IMMUNE` (6 s)
  after a bind ends; a bind on someone already bound does nothing (`held`: no refresh while bound, docs/STANDING_DECISIONS.md
  2026-12-14). The creature turns on the caster. Everyone in view sees
  `combat { k: 'spell', a, t, id, bound: s, immune? }`. As offline and the Magery brief (QA III #506, QA-022): any wound, a poison tick
  too, breaks a bind (`bindBreak`, called from `damagePlayer` and `Population.hurt`) and the 6 s immunity starts then; everyone in view
  is told `combat { k: 'unbind', t }`. A Paralyzing Blow's hold (`pinRoot`, `pinUntil`) is not broken by a wound, and a bind it
  outlasts starts the immunity only when the hold lets go. A rooted character can still cast, Blink Step included (the brief: Blink is
  "a short tactical action", outside the travel rules that refuse Recall and Gate to the rooted); tests
  `tests/server/unit/crowd-control.test.ts`, chains measured by `tools/combat/control_chain.ts`.
- Against other characters all three wait for the PvP contract (MP-07-00): "Spells against other people are not online yet".
- Tests `tests/server/unit/mana-bind.test.ts`.
- Every spell group is online now (Veil of Invisibility and Unveil were the last).

## Veil of Invisibility and Unveil (MP-05-06b)

`server/src/world/veil.ts` (pure) and `World.veilOn` / `endVeil` / `unveilCast`; offline: `src/magic.js` `effectOn` 'concealment',
`unveil` and `magicTick`. Built on Hiding online (MP-05-08a, `docs/server/STEALTH.md`).

- **Veil of Invisibility** (`concealment`, yourself or another character in view): `MG.invisibility(M)` seconds (floor(1.2 M)). The
  character becomes hidden exactly as by Hiding: nobody else is shown it (`actor.leave`), creatures drop it as their quarry, spells
  and bandages cannot name it. Everything that reveals a hidden character ends the veil (a swing, a released spell, the revealing
  skills, Detecting Hidden, death), and so do its time running out, any move (a step, a stair, a travel spell: more than 5 cm from
  where it was cast), arming a weapon, and any wound. Casting the veil on yourself does not reveal you. A veil cast on someone
  already hidden by the Hiding skill ends without revealing them (SF-QA-007); a newer cast renews the time. On a creature (a pet, a
  summon) it is refused and stays held ("is cast on yourself or another person"). The veiled hears `combat { k: 'hide', ph: 'hidden',
  msg, veil: s }`, `state.you.iv` carries the seconds left (the page's "invisible" chip); a veil that ends without a reveal is told
  as `combat { k: 'hide', ph: 'veil', msg }`. Everyone in view sees `combat { k: 'spell', a, t, id, veil: s }` (the shimmer).
- **Unveil** (`detection`): released at a point on the ground (`x`, `y`) or centred on someone (`nid`), within the spell's range and
  in sight. Every hidden character within 3 m of the point other than the caster: a veil is stripped at once (and the character is
  revealed unless it was hidden by its skill); a character hidden by Hiding is revealed on `MG.revealChance(M, the caster's
  Detecting Hidden, its Hiding, its Stealth)`. The caster's own release reveals it as any spell does. Everyone in view sees
  `combat { k: 'spell', a, id, x, y, r, unveil: n }`. Server creatures never hide yet and hidden floor traps are offline-only, so
  online the sweep finds characters.
- Neither is saved (hiding is live state). Revealing another character is what Detecting Hidden already does online, so it does not
  wait for the PvP contract. Counters on `/api/ready`: `veils`, `unveiled`.
- Tests `tests/server/unit/veil.test.ts`.

## Veiled Identity and Borrowed Form (MP-05-06b)

The disguise kit (SBX-6, `docs/design/DISGUISE_KITS.md`) shares Veiled Identity's state (`mg.disguise`, marked `kit`); casting
either spell replaces a kit's face.

`server/src/world/guise.ts` (pure) and `World.guise`; offline: `src/magic.js` effectOn `disguise` and `transformation`.

- Both are cast on **yourself** (`cast { op: 'release', nid: yourself }`); naming anyone else keeps the spell held.
- **Veiled Identity** (`disguise`): one of the game's four borrowed names (Hooded traveller, Grey wanderer, Marsh pilgrim,
  Salt-stained sailor; equal odds) for `MG.incognito(M)` = 60 + floor(M) seconds. Everyone who sees the character sees that name:
  `actor.enter` `name`, overhead speech (`say` `name`), the death and return lines, and "X heals you" / "X begins to tend to you" /
  "restored by X". As the spell says, everything that is the character's own stays its own: `characterId`, the body's name and
  owner, kill credit on remains, pets' owner name, the GM list and the account's presence list.
- **Borrowed Form** (`transformation`): the release may name the shape, `cast { op: 'release', nid, form }` with `form` one of
  `MG.FORMS` (hound, boar, rat); without it, the last shape chosen, else the hound (as offline). Another name keeps the spell held.
  It lasts `MG.polymorph(M)` = 60 + floor(M) seconds; a recast picks a new shape and a new time. Only the sprite changes: gear,
  stats, footprint and notoriety stay the caster's (the server changes nothing else). `actor.enter` carries `form` while it lasts.
- When either begins or ends, everyone in view gets `look { t, name, form }` (the name now shown; `form` null is the character's own
  shape), and at the cast `combat { k: 'spell', a, t, id, guise: 1, dur }` (the puff). The caster's `combat { k: 'status' }`
  carries `disguise { name, left }` and `form { type, left }` (the HUD chips). The page opens the shape panel when Borrowed Form is
  held, and draws another player's shape with the same sprites as its own (`drawForm`).
- Not saved; death ends both; each ends by itself (`look` again, and a status).
- Tests `tests/server/unit/guise.test.ts`.

## Meditation and learning scrolls (MP-05-06b)

`server/src/world/meditation.ts` (pure) and `World.meditate` / `endMeditate` / `learnScroll`; offline: `src/game.js`
`meditate` and `src/magic.js` `mlearn` (`MG.learn`).

- **Meditate**: `cast { op: 'meditate' }` (the hotbar's Meditate, the Abilities page, the Skills page's Use on Meditation). In the
  game's order it is refused for a ghost, at full mana ("You are at peace."), within `SK.MED.delay` (5 s) of the last try, within
  `SF.MEDITATE_DELAY` (3 s) of a blow, and with a weapon or shield in hand. Otherwise the 5 s start, a hidden character is
  revealed, and the Meditation check is rolled in `SK.medWindow` of how empty the mana is (skill gains as offline). Armour that
  hinders meditation by `SK.MED.armorBlocks` or more ends it after the check. The character hears
  `combat { k: 'meditate', ph: 'begin' | 'fail' | 'stop', msg? }`.
- **The trance**: after `SF.MEDITATE_SETTLE` (0.6 s) the once-a-second regeneration uses `SK.manaRegen` active (twice the rate,
  capped at `SK.MED.activeCap`). It ends on a step, a blow ("Your meditation is broken."), a spell prepared (quietly), starting to
  hide ("You lose your focus."), `cast { op: 'cancel' }` (Escape), death, or full mana. It is never saved.
- **Learning a scroll**: `item { op: 'learn', item }` names a spell scroll in the pack; it goes into the first spellbook in the
  pack unless that book has it already. One scroll of the stack is used up, journaled as `item.learn` with the item it took; the
  book's `spells` are saved with it. The character hears `combat { k: 'learned', id, msg }`, then the inventory.
- Tests `tests/server/unit/meditation.test.ts`.
