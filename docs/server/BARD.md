# The bard's songs online (MP-05-08c)

The server plays the bard's four skills by the offline game's rules (`src/game.js` `bardReady`, `playMusic`, `peaceUse`,
`enticeUse`, `provokeStart` / `provokeUse`, `damageMon`, `aiMon`; `src/skills.js` `SK.BARD`, `SK.bardWindow`). Code:
`server/src/world/bard.ts` (the pure parts), `World.bard` in `server/src/world/world.ts`, and `Population.pacify` / `entice` /
`provoke` / `rile` with the calm and provocation rules of creature thinking in `server/src/world/creatures.ts`. Tests:
`tests/server/unit/bard.test.ts`.

## Protocol

- `bard { op: 'play' }`, `bard { op: 'peace' }`, `bard { op: 'entice', nid }`, `bard { op: 'provoke', nid, nid2 }`, `bard { op: 'discord', nid }` (creatures).
- The bard hears `combat { k: 'bard', op, ok, msg }` (Peacemaking adds `n`, the creatures calmed, and `dur`; Enticement and
  Provocation add `t` and `t2`).
- Everyone in view sees `combat { k: 'song', a, op, ok }`, with `mons` (the creatures calmed) and `r` for Peacemaking, `t` for
  Enticement, `t` and `t2` for Provocation. The page plays the song and shows "calmed", "enticed" or "provoked!".
- Refusals (nothing spent, no cool-down): `combat { k: 'refused', what: 'bard', reason }`. The welcome's `authoritative.bard`
  says the server does it. No protocol version change.

## Rules

| What | Rule |
| --- | --- |
| Every song | A reed lute in the pack. Musicianship is checked across 0-120 first; played poorly, nothing else is checked and nothing happens. Playing reveals a hidden bard. |
| Cool-downs | Musicianship 5 s. Peacemaking, Enticement and Provocation 10 s each, 5 s after a failed song; each takes the bard a second to play, and no other of the three starts meanwhile. Kept per character through a reconnect. |
| Reach | `SK.BARD.range(skill)` = (8 + skill / 15) × 1.5 m. Enticement and Provocation need sight of their creatures. |
| Who | Wild creatures only: not pets, summons, practice drills, hidden creatures or bosses ("cannot be swayed by music"). |
| Peacemaking | Every such creature within reach is calmed for `SK.BARD.peaceFor(Peacemaking)` = 6 + skill / 10 s: it drops its quarry and its provocation, goes for no character on sight, picks no fight with a creature, joins no camp trip and springs no ambush. Any harm ends the calm. The window is `SK.bardWindow` of the hardest creature there, 0-100 on an empty field. The bard's own pets that were attacking follow again, and the bard's swing target is dropped. |
| Enticement | The creature walks to where the bard stood (at 0.7 of its pace, as Herding) for 20 s and lingers there up to 5 s; a blow ends it. Failing, a creature that would go for a character on sight and is after nobody turns on the bard. |
| Discordance (SBX-15) | After the era, played as Enticement's second song (the later skill took Enticement's place; here it is one more song for the same skill, so no 50th skill and no save change). A wild creature in reach and in sight, a boss too, fights worse for `SK.BARD.discordFor(Enticement)` = 10 + skill / 10 s: its attack, defence, armour and damage range fall by `SK.BARD.discordPct` = 4% + 0.24% a point, 28% from 100 (`SK.discordStats`, applied in `World.dv` to every blow it gives or takes). One discord at a time on a creature ("already in discord"). Its own 10 s cool-down. Failing, it turns on the bard as for Enticement. The bard hears `pct` and `dur`. Live state on the creature, not saved. |
| Provocation | Both creatures within reach of the bard and of each other. They fight each other for 30 s: no character draws them off, not even with a blow. The window is the harder one's. When it wears off (both at once, even mid-blow), creatures that would not fight anyway let each other be. Failing, both turn on the bard. |
| Saving | Calm and provocation are live state on the creatures and last seconds: not saved. The checks are commands (skill gain saved at once). |

## Not here

- Songs at characters or their pets: the game aims them at creatures only, so no law question arises.
- Begging and the lore skills (Arms Lore, Item Identification, Taste Identification, Forensic Evaluation) are still offline.
- Counters on `/api/ready` world stats: `songs`, `calmed`, `enticed`, `provoked`, `discorded`.
