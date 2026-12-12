# Boards and escorts on the server

See [../design/BOARDS_AND_ESCORTS.md](../design/BOARDS_AND_ESCORTS.md) for the rules. Server notes:
- `boardsSystem` (living-system key `boards`, version 1) restores via `SF.BOARD.load` and sweeps expired notices every 60 s; the row is written only when it changes.
- Escort steps run in `World.step` under `World.guard('escort', ...)`. The traveller is a folk body with id `esc:<characterId>`; `World.remove` ends the journey.
- Counter op `escort` reuses the keeper-reach checks of the bank. The fee is granted before the commit ack (a rare database failure can leave it unjournalled; same pattern as other counter grants) and journalled with category `escort`.
- Client messages: `board { op, at, ... }`, welcome flag `authoritative.board`.
