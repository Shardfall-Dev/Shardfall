# Magic online (MP-05-06)

The server prepares, holds and releases spells with the game's own rules (`src/magery.js` `SF.MAGERY`, `src/skills.js`
`SF.SK`). Code: `server/src/world/magic.ts` (pure rules) and `World.cast` / `magicStep` / `land` in
`server/src/world/world.ts`. Client: `src/online.js` (`owCast`, `owRelease`, `owSpell`, `owMagicEvent`); the spellbook
panel, the held sign and the Cancel button are the offline ones (`src/magic.js`).

## Protocol

Client `cast { op, spell?, scroll?, nid? }` (no longer reserved):

| op | payload | what the server does |
|---|---|---|
| `prep` | `spell` (a spell id), `scroll` (read from a scroll) | castSlot's checks: book (or scroll), Magery gate, reagents, mana, not preparing, hands recovered. Mana is spent at once. |
| `release` | `nid`: yourself, a character or a creature | the held spell's target kind, range (+0.5 m for lag) and line of sight; a refusal keeps the spell held |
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
- A blow interrupts a preparation; a step beyond `SF.PREP_DRIFT` (0.3) too, except for the spells that allow walking
  (`MG.WALK`). A held spell is never broken by blows or by weapon swings (CLAUDE.md, precasting).
- Damage: `MG.rollBase`, then `MG.resolveHit` with the recipient's resist (a creature's `resist`, else `diff − 15`; a
  character's Resisting Spells) and the caster's Evaluating Intelligence. A creature's ward soaks a spell too (a boss ward
  at most half). A struck creature turns on the caster.
- Mindburst: the weaker mind (caster INT against the target's INT, a creature's `int` else `20 + 0.6 diff`) takes a quarter of
  the difference; Evaluating Intelligence learns from each cast.
- Mana regenerates once a second at `SK.manaRegen` (INT, Meditation, armour interference). Active meditation is not online.
- A creature's spell (a lich's or a boss's magic bolt `ranged2.magic`, the ash wisp's fire `magic`) is `game.js
  magicStrike`: it always lands for half its roll, halved again when Resisting Spells resists (`MG.resistChance` at the
  spell's circle against the creature's difficulty), and teaches Resisting Spells below `SK.resistMaxFor(circle)`.

## Online today (first group) and what follows

Online: Arcane Arrow, Inflict Harm, Cinderball, Forked Lightning, Aether Bolt, Delayed Explosion, Flame Pillar (direct and
delayed hits, at creatures or yourself), Mindburst, Lesser Mend and Greater Mend (yourself, another character or a
creature). Every other spell is refused at `prep` with nothing spent.

Not online yet, one group per PR (MP-05-06b onward in `docs/server/MP_BACKLOG.md`): boons and hexes (stat modifiers on
the server), wards (Rebounding Armor, Mirror Ward, Ward of Protection), poison and cures (needs poison online), areas
(Chain Lightning, Meteor Shower, Earthshaker, the circles), fields and walls, summons, travel (runes, recall, gate, Blink
Step), containers (traps, locks), Conjure Rations, Night Sight, concealment, Restore Life; learning a scroll into the book;
active meditation; hostile spells against other characters (waits for the PvP contract, MP-07-00); casting with a weapon
drawn adds no stow delay online yet.
