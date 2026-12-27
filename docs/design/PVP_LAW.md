# The law of Anniabreen: PvP, notoriety, murder (MP-07-00)

Owner decision, Asmax, 2026-12-06: build the PvP law **as a copy of the old-school (T2A-era) classic shard**: notoriety (blue,
grey, red), the criminal flag, murder counts and their decay, guard zones in towns, the aggressor rules, and a lingering
logged-out character being attackable by players. It fits the full-loot rule (owner, 2026-12-06) and the Greenhand standing
(`docs/design/GREENHAND.md`). Only the game's own names are used.

The offline game has had this law since v0.34 (`src/law.js`, Living World phase 5): townsfolk, NPC adventurers and outlaws live
under it. This document is the contract both sides now follow; the pure core is one file, `shared/law.js` (`SF_LAW`), loaded by the
page (`SIM.newLaw` in `src/world.js` is it) and by the server (`server/src/world/law.ts`).

## The rules (old-school, as built)

| Rule | Value | Where |
| --- | --- | --- |
| Notoriety | **innocent** (blue name), **criminal** (grey), **murderer** (red); a Greenhand's name is green | `SF_LAW.newLaw().notoriety` |
| Criminal flag | 2 minutes, renewed by every further crime | `DEFAULTS.criminal` 120 |
| What is a crime | attacking an innocent you have no right over; stealing caught in the act; taking from an innocent's body inside its loot-rights window | `aggress`, `crime` |
| Aggressor rule | whoever attacks you (or your pet) gives you a right over them for 2 minutes: fighting back is lawful; fighting back never gives the aggressor a right over you | `rights`, `DEFAULTS.aggression` 120 |
| Grey and red | anyone may attack a criminal or a murderer lawfully and loot them freely | `lawfulAttack` |
| Murder | killing an innocent you had no right over. The victim reports each murderer once from the ghost; each report is one count | `isMurder`, `count` |
| Counts | each count is short-term for 8 hours and long-term for 40 hours **of play** (they decay only while the character is in the world) | `shortDecay`, `longDecay` |
| Red | 5 or more long-term counts | `DEFAULTS.red` 5 |
| Murderer's penalty | dying with 5 or more short-term counts costs 10 % of every skill and stat when restored to life, 2.5 % more per count above five, at most 20 %; no stat below 10 | `statLoss`, `applyStatLoss` |
| Full loot | anyone may open and take from another character's body; blessed clothing never lies on it (`docs/design/BLESS_DEED.md`) | server `bodyRefusal` |
| Loot rights | taking from an innocent's body in its first 90 seconds (not your own) is a crime; after that it is open to all (the game's loot-rights window, `SF.LOOT_RIGHTS`) | `SF.lootStatus` |
| Greenhand | harms no player and is harmed by none; may not loot where it would be a crime | `shared/greenhand.js` |
| Lingering after logout | the 5-minute linger (`docs/server/LOGOUT.md`) leaves the character in the world: attackable by players under exactly these rules (an innocent who lingers is still an innocent) | the world treats it as any character |
| Guards | in a town's jurisdiction guards fight criminals and murderers; "Guards!" said overhead calls them; a murderer is attacked on sight; townsfolk and shopkeepers will not deal with a murderer | offline `src/law.js`, `src/npcfight.js`; online `server/src/world/watch.ts` (part 2) |

Sources for the classic numbers: the uosecondage guide "Murder System and Stat Loss" (8 h / 40 h, five counts, a 9–20 % loss on
resurrection only while short-term counts are five or more), uoguide "Murder Count" and "Red" (reds refused by vendors and healers;
guards do not protect them). Numbers are the classic ones; nothing in the repo copies their wording.

## Choices made here (not asked of the owner; changeable)

- **Loot rights.** The classic shard made looting an innocent's corpse criminal for as long as it lay there. Anniabreen has had a
  90-second loot-rights window offline since v0.39 (`SF.LOOT_RIGHTS`); online follows it so both sides agree. Lengthening it to the
  body's whole life is one number in `src/rules.js`.
- **The penalty.** The classic loss ranged 9–20 % by counts; here 10 % at five short-term counts, 2.5 % more per count, capped at
  20 %, applied to skills and the three stats, offline and online.
- **Reporting.** Online the ghost may report for 5 minutes, or until restored; a count reaches the killer only while that character
  is in the world (after a fight the 5-minute linger keeps it there). The victim sees only who may be reported, never counts.
- **Shrines.** In the classic game a murderer could not be restored at a virtue shrine. Anniabreen has no place yet where a murderer
  could be restored instead, so shrines still restore everyone. When the lawless haven (the owner's future PvP island) exists, its
  dark shrine can become the murderers' only one.
- Counts and the flag are never shown as numbers to a player online (the classic game hid them too); the name colour says it all.

## Online (server)

Built in three parts, one PR each:

1. **Part 1 (this PR):** the law core shared; characters may arm on and fight other characters (melee and arrows, the offline
   `applyBlow` rules with the PvP proc numbers: `combat.ts characterSwing`); every swing at a character is an aggression record;
   crimes, notoriety changes and the victim's report (`law { op: 'report', id }`); full loot of bodies with the loot-rights crime;
   the murderer's penalty; the flag and counts saved with the character (`game.characters.law`, as seconds, so they age only in
   play). Protocol: see `shared/protocol.js` ("the PvP law").
2. **Part 2 (MP-04-03):** the town watch online (`server/src/world/watch.ts`). Every guard who fights offline stands at his post
   (`resources.json` `watch`, exported from the game's own `LIFE.npcs` with each guarded town's jurisdiction: a 60 m circle, or
   Abeerdoom's walled box without the cemetery). A guard goes for a grey or red character he sees in his town (16 m, in sight,
   twice a second), walks straight at it and swings his glaive through the one blow resolver with the offline guard's skills; he
   gives up as offline (flag gone, 12 m past the jurisdiction, 24 m away or 6 s out of sight unless he is still on his way to a cry, the character dead or hidden) and walks
   back. A crime a guard sees brings him; one a townsperson sees makes them cry for the guards (two answer, three in Abeerdoom
   across the whole city by a clear walk); "Guards!" said overhead calls them for a grey or red within 18 m in sight, once every
   6 s. A character a guard kills is slain by the guard: no murder. Shopkeepers and trainers refuse a murderer, offline and online
   (`SF_LAW.LINES.vendor`); the banker still serves.
3. **Part 3a:** harmful single-target spells at other characters (`World.release`, as `src/magic.js effectOn`): Inflict Harm,
   the bolts, Delayed Explosion, Mindburst, Inflict Poison, the hexes, Drain Mana, Mana Siphon, Paralyzing Bind. Each is an
   attack under the law (an aggression record, a crime against an innocent, the victim told, harm counted for a murder report); a
   Greenhand can be neither caster nor target; a Mirror Ward turns a reflectable spell back on its caster, and then no attack was
   made, as offline. The page asks twice before a spell at an innocent, as Attack does (`SF_LAW.LINES.confirmSpell`).
4. **Part 3b:** the areas (Chain Lightning, Meteor Shower, Earthshaker, Mass Malison), the walls of flame, venom and paralysis,
   cinder flasks and rune traps reach other characters (`World.othersNear`, `lawTouch`): each touch is the maker's attack under the
   law, a Greenhand is never caught and a Greenhand's spell, wall, flask or trap catches no other character; the caster is left out
   of its own area (as offline), but its own wall and flask still hurt it. A wall, flask or trap whose maker left the world still
   harms and blames no one. The weapon procs' after-effects on a character (`World.pvpProc`, the PvP numbers): Double Strike,
   bleeds from the striker (`procStepPc`; death stops them), Stamina Drain, Armour Dent, Shield Disruption, Deep Wound, Concussion
   (the mana cap, never saved), Paralyzing Blow, Hamstring (`s.sl` on the movement clock: the server and the page's prediction slow
   the same steps, `shared/movement.js` `M.SLOW`) and Stagger; Cleave and the wide arc strike only creatures already fighting the
   striker, as offline. Riposte answers a parried blow between characters (`pvpRiposte`), lawfully.
5. **Part 3c:** wild summons and pets against characters, and characters against pets. A pet's or a summon's harm is its owner's
   attack (offline `src/law.js lawSide`): a pet or a controlled summon may be set on another character or someone else's pet
   (`pet { op: 'attack', at }`), and a wild summon picks any living creature, pet or character within 6 m (offline
   `magic.js summonTarget`); each blow or bolt at another character is its owner's attack under the law (the aggression record, a
   crime against an innocent, "Brann's bear is attacking you!", the harm counted for a murder report). Harm to a pet is an
   attack on its owner, as the aggressor rule reads ("you, or your pet"): characters may arm on, shoot and curse someone else's
   pet or summon (`World.foreignPet`), the areas, walls and flasks catch another's pets and spare their maker's own, and banishing
   another's summon is an attack on its caster. Every harm to a pet goes through one place (`World.petHurt`, handed over by
   `Population.hurt`). Killing a pet is never a murder and leaves no remains (offline `killMon` on a pet). The Greenhand standing
   holds between owners both ways: a Greenhand's pet harms no one and is harmed by no one, and a Greenhand sets a pet on no one,
   strikes no pet and is no summon's victim. The page asks once before arming on an innocent's pet
   (`SF_LAW.LINES.confirmPet`); aim assist never picks someone's pet.

Choices in part 3c (not asked of the owner; changeable): pets do not fight back by themselves (offline pets do not either; their
owner orders them, lawfully, since the attack gave the owner a right); a struck pet leaves no body to loot, as offline; your own
areas, walls and flasks spare your own pets; banishing another's summon counts as attacking its caster even when it holds; the
page asks before arming on an innocent's pet but not before a spell at one.

Choices in part 3b (not asked of the owner; changeable): a wall touching another character is the caster's attack even when that
character walked in (the classic field flagged its caster too); an aimed area spares hidden characters (they cannot be seen),
while a wall or a flask's burst catches them; a cinder flask deals another character its whole blast with no armour, as it does a
creature.

Choice in part 3a (not asked of the owner; changeable): online every harmful spell at a person is an attack, as in the classic
game; offline a hex on a townsperson is still no crime (offline the law counts blows only).

Choices in part 2 (not asked of the owner; changeable):

- **Guards cannot be fought online.** Nobody can target or harm a guard (the classic watch could not be beaten either); offline
  guards can still be hurt as before.
- **The bank serves a murderer.** The classic red kept a bank; only shops and trainers turn a red away.
- **Guards fight creatures online too (MP-04-03b):** a creature fighting a character, a pet or a townsperson in town, or hostile to
  townsfolk within 5 m of a guard, is his foe before any grey or red (npcThreat); a creature he strikes does not turn on him (he
  cannot be harmed online) and its remains are nobody's kill.
- **Abeerdoom's shifts online (MP-04-03c):** the eight patrol guards walk their rounds (castle gate, Crown Bridge, East Gate,
  Exchange Square), rest in the barracks or the Watch House off shift, and change shift at the post ("Post is mine. Go and
  rest."); unseen, the hour alone says where they stand. A fight comes first; afterwards a guard goes back to his walk.
- **Not yet online:** the townsfolk's grudge against a criminal they saw.

What waited in part 1 (proc effects, Riposte, spells) is done in parts 3a and 3b; pets and wild summons against characters in part 3c.
