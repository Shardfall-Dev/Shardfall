# Hiding and Stealth online (MP-05-08a)

The server hides characters, spends their quiet steps and reveals them, by the offline game's rules (`src/game.js` `hide`,
`finishHide`, `reveal`, `stealthUse`, `onPlayerMoved`, `useAbilityReveal`, `TASKS.search`; `src/magic.js` `releaseHeld`;
`src/skills.js` `SK.STEALTH`). Code: `server/src/world/stealth.ts` (the pure parts) and `World.hide` / `hideStep` / `stealthUse` /
`reveal` in `server/src/world/world.ts`. Tests: `tests/server/unit/stealth.test.ts`.

## Protocol

- `hide { op: 'hide' }` starts hiding: `combat { k: 'hide', ph: 'begin', dur: 0.7 }`, then `ph: 'hidden'` or `ph: 'fail'`
  (or `ph: 'stop'` when the character moved). `hide { op: 'stop' }` gives the attempt up.
- `hide { op: 'stealth' }` while hidden: `ph: 'quiet', steps` or, on a failed check, `ph: 'revealed'`.
- While hidden, `state.you` carries `hid: true` and `qs` (the quiet steps left). `combat { k: 'hide', ph: 'revealed', msg }` says
  what revealed the character.
- `chest { k: 'found' }` (Detecting Hidden) carries `people`: how many hidden characters the search revealed.
- The welcome's `authoritative.stealth` says the server does it. Refusals: `combat { k: 'refused', what: 'hide', reason }`.

## Rules

| What | Rule |
| --- | --- |
| Hiding | 0.7 s standing still, then Hiding is checked across 0-100 and learned; 10 s from one attempt to the next. Refused to a ghost, to a character already hidden, and while a creature that has the character as its quarry stands within 2 m in sight. Starting ends gathering, crafting, a lock pick and poisoning. |
| Hidden | Other characters are not shown the character (`actor.leave`, then nothing: no moves, no enter). Creatures do not sense it, drop it as their quarry, and their blows, slams and bolts pass it by; a wild summon loses its hidden caster. Spells and bandages cannot name it. |
| Stealth | Needs to be hidden, 80 real Hiding and armour 18 at most; 10 s apart. Checked in `SK.stealthWindow(armour)`; a success gives `SK.stealthSteps(Stealth)` quiet steps (one per 10 points), a failure reveals. |
| Walking | Each 0.8 m walked while hidden spends a quiet step; without Stealth the first step reveals. Running out reveals; a sprint reveals. |
| Revealed by | a swing, a released spell (a refused release keeps the spell held and the character hidden), Poisoning, Herding, decoding a treasure map (Cartography), death, a failed Stealth check, and Detecting Hidden. |
| Detecting Hidden | A successful search (SK.detectRadius of the searcher) reveals every hidden character in the radius whose Hiding it beats (`SK.detectBeats`), besides the chest traps it finds (MP-05-09c). Works where the server runs chests. |
| Saving | Hidden is live state: not saved. A reconnect within the grace keeps it; leaving the world ends it. Cooldowns are kept per character through a reconnect. |

## Not here

- Speech: a hidden character's overhead speech is still heard nearby (the game has no rule against it).
- Veil of Invisibility and Unveil are online since MP-05-06b (`docs/server/MAGIC.md`): the veil is a hiding that the spell keeps, and
  Unveil reveals as Detecting Hidden does. Snooping and Stealing are online since MP-05-08b ([THEFT.md](THEFT.md)): stealing keeps a thief hidden, snooping and being caught reveal it.
- Hidden creatures (ambushers) are an offline Living World feature; the server's creatures never hide yet.
- Counters on `/api/ready` world stats: `hideTries`, `hidden`, `revealed`, `peopleFound`.
