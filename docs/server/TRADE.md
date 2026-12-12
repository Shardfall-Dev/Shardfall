# Secure player trade online (MP-06-02)

Two characters standing together trade backpack items and gold through one window, UO's secure trade. The server keeps the
offers and moves both of them at once; the database gets both characters in one transaction or neither. Code:
`server/src/world/trade.ts` (the pure parts), `World.trade` / `tradeCommit` / `tradeStep` in `server/src/world/world.ts`, the pair
write in `server/src/realtime/gateway.ts` (`tradeDone`, `pairJob`, `links`) and `Characters.saveTrade`
(`server/src/characters/service.ts`). Page: `src/online.js` (`owTrade*`, the Trade button on another player in `src/hud-ui.js`).
Tests: `tests/server/unit/trade.test.ts`, `tests/server/trade.test.ts`.

## Protocol

A message of type `trade` was reserved (refused) before this; it is a client message now. No protocol version change: client
and server always share a build (the release rules hash, MP-01-02). The welcome's `authoritative.trade` says the server does it.

| Client sends | Meaning |
| --- | --- |
| `trade { op: 'open', nid }` | open a trade with another character in view within 3 m |
| `trade { op: 'add', id, item, qty? }` | put a backpack item (its server id) on your side, whole or `qty` of a stack; again with another `qty` changes it |
| `trade { op: 'remove', id, item }` | take it back off |
| `trade { op: 'gold', id, gold }` | the gold you offer (an amount from your backpack; 0 for none) |
| `trade { op: 'accept', id, rev }` | accept both offers as they were at revision `rev` |
| `trade { op: 'unaccept', id }`, `trade { op: 'cancel', id }` | take your acceptance back; end the trade |

Both traders hear `trade { k: 'open' | 'state', id, rev, with: { nid, name }, mine: { items, gold, ok }, theirs: { items, gold, ok } }`
after every change (items as in `inv`, with the quantity offered), `trade { k: 'done', id, got, gave }` when it completes, and
`trade { k: 'closed', id, why }` when it ends without one. A completed trade is then confirmed like any value command
(MP-02-03): `combat { k: 'saved', what: 'trade' }` once the database holds it, or `combat { k: 'unsaved', what: 'trade', reason }`
at once if the write fails and `combat { k: 'saved', what: 'trade', late: true }` when the retry commits. Refusals:
`combat { k: 'refused', what: 'trade', reason }`.

## Rules

| What | Rule |
| --- | --- |
| Who | Two living characters who see each other (a hidden one cannot open), within 3 m to open and to complete; one trade at a time each; 2 s between one character's openings. A character who cancels a trade someone opened on it is not opened on again by that someone for 30 s. Ghosts cannot trade. |
| What | Backpack items the game lets you drop (`SF.ITEMS[...].trade`: never the journal or the respawn garment), whole or part of a stack; at most 12 entries a side. Gold goes as an amount, never as an item. Worn pieces must be taken off first. The bank stays out. |
| Escrow | Offers are references: nothing leaves a backpack while the window is open, so a crash, a disconnect or a cancel can never lose or copy anything. After every change to a trader's backpack the offer is checked again: an item sold, dropped, worn or used up leaves it, a quantity or the gold above what is there comes down, and an item that changed in place (worn down, a tool's uses, a map dug, food poisoned: its fingerprint, the kind and every shown field) is a new revision too. |
| Revisions | Every change to either side (an add, a remove, the gold, an item that left a backpack) is a new revision and takes both acceptances back. Accept names the revision the player saw; a change that crossed it on the wire is refused ("The offer changed"), and an acceptance counts only 1.5 s after the last change ("The offer just changed"), so an offer can never be swapped under someone's finger. |
| Completing | When the second acceptance of the same revision arrives, both offers leave their backpacks into holding boxes, then each box goes into the other backpack with the receiver's carrying capacity (`SF.transfer`, so what you give away makes room for what you get). Anything refused (no room, something gone) puts both characters back exactly as they were and takes the acceptances back; the trade stays open. An exception half-way does the same (and, if even that fails, the process stops serving and saving, as for any command, MP-01-04). Split stacks get ids no item of either trader holds. Gold is checked to be conserved. |
| Ends | Cancel, the window's ×, death, leaving the world or losing the connection, standing more than 4 m apart, or five minutes without a change: nothing moves (`trade { k: 'closed' }`). |

## Durability (one transaction for both)

- The completed trade is one journal row (op `trade`, gold 0: a move between holders, `moves` the gold each trader gained or
  lost, `items` every item with `from` and `to`), written in the same transaction as both characters' items
  (`Characters.saveTrade`: progress of both, the journal, then the first trader's rows and the second's; an item that changed
  hands moves to its new holder by its id).
- From the moment the trade completes until such a write commits, the two characters are *linked* (`Gateway.links`): every item
  write of either one (queued before or after the trade: what a write carries is decided when its turn in the one save queue
  comes) writes both of them, with both journals. So no write of one trader can land without the other side of the trade, and
  the database never holds half of it.
- A failed pair write leaves both characters to be written again (dirty, or `unsaved` if they left); their value commands are
  refused while it is retried (degraded mode, as MP-02-03); the retry carries both again; both hear the late `saved`.
- The ground: a trade completes only when neither trader has anything in transit to or from the ground, no unconfirmed value
  command and no ground write owed (`World.pairBlock` → `Gateway.pairBlocked`); while linked, their drops and takes are refused
  ("Your last trade is still being saved"). A death meanwhile is the one way a trader can owe the ground: that trader is the
  ground's writer in the pair write, and the other writes its own ground right after.
- A trader who disconnects before the pair write commits cannot come back into the world until it has (the hello's load barrier
  waits for that character's writes, SF-QA-018).

Security review (shardfall-security, before the PR): no critical or high findings. Fixed from it: changes in place are revisions,
the 1.5 s settle, the link is made before anything else can throw, the hidden/one-sided open and the 30 s no-means-no. Known and
left: if BOTH traders die while their pair write is still unsaved, only one of them is the ground's writer in that write; the
other's body is written by its own write right after, and a crash between the two can lose that body's contents (never copy them).

## Pets (UOR-3g, the era's secure pet trading)

In the Renaissance era (February 2000) a pet could be sold through the trade window: the owner's side showed a deed for the pet,
the buyer put gold or items on the other side, and the pet changed master when both accepted. Shardfall does the same, online
only (offline there is nobody to trade with). Code: `PetOffer`, `petOfferRefusal`, `petsAfter`, `PET_TRADE_LINES` in
`server/src/world/trade.ts`; `World.trade` ops `pet` / `unpet`, `petTradeRefusal`, `petOffersRecheck`, `tradePetsMove` in
`server/src/world/world.ts`; `Population.reown`. Tests: `tests/server/unit/pet-trade.test.ts`.

| What | Rule |
| --- | --- |
| Offer | `trade { op: 'pet', id, pet }` (the pet's actor nid) puts one of your live pets on your side; `trade { op: 'unpet', id, pet }` takes it back. At most the follower limit (`SK.PET_LIMIT`, 5) on one side. Each is a new revision. |
| Which pets | Yours, alive, in the world (not stabled, not a ridden horse), within `TRADE.petReach` (8 m) of you, not a summon, at least "somewhat content" (`TRADE.petLoyal`, loyalty 4: the era's loyalty check before a transfer), and a pack animal only when its pack is empty. |
| While open | Every half second (and again at the commit) an offered pet that no longer passes leaves the offer as a new revision: it died, ran wild, went hungry, was stabled, ridden, released or wandered off. |
| Views | Each side carries `pets: [{ nid, type, name, loyal }]` when it holds any; `trade { k: 'done' }` carries `pets: { got: [{ type }], gave: [{ type }] }`. |
| Completing | Before anything moves, each trader must keep at most the follower limit after the trade (own pets, less those given, plus those received; a ridden horse counts, stabled pets do not): otherwise "X cannot keep that many pets." and the acceptances are taken back. The items and gold move first (they can still refuse); then each offered pet's row moves to the receiver's rows and the creature's master becomes the receiver (following, loyalty and hunger kept, its actor id kept). A refusal or an exception puts the rows and the masters back with the items. |
| Durability | Pets are rows in `game.characters.pets`; both characters' rows already go in the trade's one pair write (`Characters.saveTrade` progress `pets`, gateway `progressOf` → `World.savedPets`), so a pet can never be in both columns or in neither. The journal's `trade` row lists `detail.pets: [{ pet, type, from, to }]`. Counter `petsTraded`. |
| Others see | The pet leaves and re-enters everyone's view (`Population.reown`), so it is drawn as its new master's. |
| Fights | Anyone armed at the pet, and any pet ordered to attack it, stands down when it changes master, so a swing meant for the old master's pet never becomes a crime against the new one. |
| Position saves | While a trader's pair write is owed (`Gateway.links`), its position save leaves the pet rows to that write (`itemsBehind`), so no write carries one side's pets alone. |

No taming skill check on the receiver, as in the era (February 2000: a transfer no longer made a pet harder to control); a hard
pet obeys its new master by the usual control chance (`SK.controlChance`).

## Not here

- Trades with a character who is not in view (secure containers, vendors, mail): MP-08.
- Taxes, trade limits or logs beyond the economy journal: none (the journal's `trade` rows are the record).
- Counters on `/api/ready` world stats: `tradesOpened`, `tradesDone`.
