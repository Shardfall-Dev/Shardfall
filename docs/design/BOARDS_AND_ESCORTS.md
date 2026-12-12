# Notice boards and escort journeys (UOR-9b, UOR-1d)

Rules: `src/boards.js` (`SF.BOARD`, `SF.ESCORT`), pure, shared by the game and the server. Panels: `src/boards-ui.js`. Server: `server/src/world/boards.ts`, `escort.ts`, `world.ts`; GM routes `server/src/gm/notices.ts`.

## Notice boards
- One board per town, read at the bank keeper ("Read the board" in the bank panel). Quay, Abeerdoom, Brackenwold, Mynoc, Vespar, Moonglen.
- Title up to 40 characters, text up to 240 characters and 5 lines, cleaned by `SF.BOOK.clean` (the writable-books rules). Notices stay 7 days; 3 per account per board; 40 per board; one post a minute per account (memory only).
- Online: a living-system row `boards` (no migration), messages `board { op: read|post|remove }`; GMs list and remove any notice through `/api/gm/notices` (audited as `gm.notice_remove`).
- Offline: the board is yours alone, kept in the save's free-form `cx` bag (no save-format change).

## Escorts
- Offers are a pure function of (town, 15-minute wall-clock slot), two per town, so every client and the server agree. Kinds: merchant, noble, pilgrim, seeker. Destinations are only towns known to be joined by land (Abeerdoom, Mynoc, Vespar); Brackenwold and Moonglen wait for the ships.
- Taking an offer at the bank makes the traveller appear; it walks the trail you leave. One escort at a time; 8 minutes' rest after a success, 4 after a failure (memory only; nothing of escorts is saved).
- Danger is **nerve**: 3 points. A hostile or territorial creature within 8 tiles costs 1 per 12 s; each lost point cuts the fee by 20 %; at 0 the traveller bolts. The journey also ends on timeout, being left far behind (45 tiles for 12 s), your death or logout.
- Fee = round5((25 + distance x 0.06) x kind multiplier), at least 20 gold, paid once when you press "Claim the fee" at the destination bank with the traveller within 9 tiles. Online it is a gold source in the economy journal (category `escort`), through `counter { op: 'escort', act: take|claim|drop }`.
- Not done: attackable travellers, tying danger to the road encounters (#414), Brackenwold and Moonglen routes, saving a journey across a restart.
