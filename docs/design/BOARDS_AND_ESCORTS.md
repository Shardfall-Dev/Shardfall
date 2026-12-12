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

### Over the water, on the road, and across a restart (follow-up)
- **Ferry and boat.** Brackenwold is reached by the ferry (mainland landing) and Moonglen by the boat from Vespar (offline `annTravel`, online `World.voyage { at }`). The captain's crossing sets the traveller down beside you with the old trail forgotten (`bdCarry`, `escortCarry`). A moongate or Recall does not carry them: they are left behind and turn back as before.
- **Attackable.** A traveller has health by kind (merchant 40, noble 35, pilgrim 30, seeker 55). Creatures that would fight townsfolk (hostile or territorial, faction rules of the creature AI) may go for the traveller when they are the nearer of the two and not on protected ground; a creature's blow lands through the ordinary creature blow resolver and takes health away. At no health the escort fails ("was cut down on the road"): no fee and nothing more. There is no rest to wait out after a death or a drop; a success still rests 8 minutes, other failures 4. Only creatures can hurt a traveller (characters cannot swing at one; the law and the guards never hear of it). Nerve stays as it was (it only shrinks the fee).
  - Offline: the traveller is an NPC ent armed with `npcArm` so the creature AI treats it as a citizen; `damageNpc` hands every blow to `bdHurt`.
  - Online: `Escorts.byNid` lets `World.creatureFolk` (folkView and `creatureHitsFolk`) see the traveller as a trader-weight fighter; once a second `escortStep` calls `Creatures.lureFolk` for creatures near the traveller, which keeps them on the traveller for 3 s (otherwise the next look would send them back to the nearest character).
- **Saved.** Offline: the journey is kept in `P.cx.escort` (written each second) and a reloaded page within ten minutes brings the traveller back beside you. Online: leaving the world (a lost signal, a restart) parks the journey (`Escorts.parked`); living system row `escorts` keeps parked journeys and those on now (written at the minute); at the character's next entry within ten minutes (`E.GRACE_MS`) the traveller steps out beside them with health and nerve as they were and the deadline moved on by the time away. A journey whose character was a ghost, or whose time ran out, is not kept. Rest times are not kept.
- Not done: tying danger to the road encounter system (#414) beyond the ordinary creature rules, travellers attackable by characters, moongate carry.
