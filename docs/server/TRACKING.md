# Tracking online (UOR-1e)

Tracking runs on the server as it does offline (`src/game.js` `track`, `trackKind`, `trackList`, `trackStart`, `trackFollow`,
`trackUpdate`). Code: `server/src/world/tracking.ts` (pure helpers) and `World.track` / `trackStep` in
`server/src/world/world.ts`. Tests: `tests/server/unit/locks-tracking.test.ts`.

## Messages

- `track { op: 'look', kind: 'animals' | 'monsters' | 'people' }`: once in 10 s (`TRACK.cd`, offline `skillDelay('track', 10)`).
  Tracking is checked in 0–100 and learned. A failure, or nobody of that kind in range, is "You see no evidence of those in the
  area.". A success sends `combat { k: 'track', ph: 'list', kind, ok, list: [{ nid, name, x, y, d }] }`: the 8 nearest within
  `SF.SK.trackRange(skill)` (the classic 10 + skill / 10 tiles, 2.5 m a tile: 25 m at 0, 50 m at 100).
- `track { op: 'follow', nid }`: one of the last list (it stays valid 60 s). The trail holds 90 s while the quarry stays within
  1.5 × the range. Once a second the tracker hears `{ ph: 'trail', nid, name, x, y, d }`; the first one says "You find the trail
  of …". When it ends (out of range, out of time, dead, hidden, gone): `{ ph: 'cold', msg: 'The trail goes cold.' }`.
- `track { op: 'stop' }` forgets the trail (`{ ph: 'stop' }`).
- Refusals: `combat { k: 'refused', what: 'track', reason }`. The welcome's `authoritative.track` says the server does it.

## Who leaves a trail

As offline: **animals** are the game's animal species (`SPECIES_CLASS`, `cls: 'animal'` in the export); **people** are other
characters, townsfolk (adventurers among them), guards, shopkeepers and the humanoid creatures (smugglers, bandits, captains,
orcs, lizardmen); **monsters** are every other creature. Pets and summons, the dead, ghosts and anyone hidden (Hiding, Stealth,
the Veil) are never listed.

## Choices made

- Tracking keeps a hidden tracker hidden (offline `KEEPS_HIDDEN`).
- The trail's position is sent even when the quarry is beyond the view radius: that is what Tracking is for. Only the tracker
  hears it, and only for someone it listed.
- No line of sight, as offline. Trails are not saved (a reconnect keeps the cooldown, not the trail).
