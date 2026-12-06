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
| Full loot | anyone may open and take from another character's body | server `bodyRefusal` |
| Loot rights | taking from an innocent's body in its first 90 seconds (not your own) is a crime; after that it is open to all (the game's loot-rights window, `SF.LOOT_RIGHTS`) | `SF.lootStatus` |
| Greenhand | harms no player and is harmed by none; may not loot where it would be a crime | `shared/greenhand.js` |
| Lingering after logout | the 5-minute linger (`docs/server/LOGOUT.md`) leaves the character in the world: attackable by players under exactly these rules (an innocent who lingers is still an innocent) | the world treats it as any character |
| Guards | in a town's jurisdiction guards fight criminals and murderers; "Guards!" said overhead calls them; a murderer is attacked on sight; townsfolk and shopkeepers will not deal with a murderer | offline `src/law.js`; online: part 2 |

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
2. **Part 2:** guards online (MP-04-03): the guarded towns' jurisdictions exported for the server, "Guards!" overhead, guards
   striking criminals and murderers, murderers attacked on sight in town and refused at shop and bank counters.
3. **Part 3:** hostile spells, fields, poison spells, wild summons and pets against characters (each "until MP-07-00" note in
   `server/src/world/*.ts`), and the weapon procs' after-effects on characters (bleeds, crowd control, Riposte).

What waits in part 1: a lethal blow's post-proc effects on a character (bleeding, crowd control), Riposte against a character,
spells and pets against characters.
