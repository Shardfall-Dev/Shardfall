# Player ships (UOR-6)

Status: **step 1 built (offline)**. Step 2 (online, server authority) is specified in section 6 and not built yet.
Rows: UOR-6a contract (this file), UOR-6b ships offline and online, UOR-6c art (later), UOR-6d deep-sea fishing (later).
Owner decisions (2026-12-11, `docs/design/UOR_AUDIT_AND_PLAN.md` §6): small and medium ships first; the key steers; anyone
may board an open ship; the key is an item that can be looted or stolen, so a ship can be taken by force.

The rules live in one pure module, `shared/ships.js` (`SF_SHIPS`), for the game now and the server in step 2. Every number is a
constant there (`SHIP.*`). The offline game's side is `src/ships.js`.

## 1. Buying and placing

- **Bram Keelson** at Kingsway Shipwrights (Abeerdoom docks) sells deeds: **small sloop** 7,500 gold (hull 7 × 3, hold 60 stacks
  / 600 stones) and **caravel** 9,500 gold (9 × 3, hold 100 / 1,000). Gold comes from the pack first, then the bank, all or nothing.
  He buys an unplaced deed back for 70 %. Deeds are `shipdeed_<kind>`; no other merchant buys them (`nosell`).
- Prices: the housing scale (a timber cottage is 30,000) times the classic ratio of a small ship to a small house (about a quarter).
- **Placing**: use the deed from the backpack, tap the water. The spot must be within 10 paces; every tile under the hull must be
  deep water (`T.WA`) of the open sea or a harbour (`openSea`: within 6 tiles of water at least 6 tiles from land, so never the
  castle moat, a town river or a narrow creek; decided 2026-12-12 after the playtest) inside the map and at least 14 tiles from every sealed pocket (dungeon levels, the upper-storey sea), clear
  of other ships, and one of the two planks must have standable ground within 3 paces (so it can be boarded where it lies). The
  ship lies side-on to the placer (bow along the shore), anchored and locked. One ship per character for now (`MAX_SHIPS`).
- Two keys come with it (`shared/locks.js` key items, label "small sloop" / "caravel"): one in the pack, one in the bank.

## 2. On board

- A ship is a rectangle on the sea: centre `(x, y)`, facing `f` (0 north, 1 east, 2 south, 3 west of the map), length along the
  bow, beam across. Furniture in local coordinates: the mast amidships, the hold hatch forward, the tillerman aft, a plank
  amidships on each side.
- **Collision** (`canStand` → `shipStand`): inside a hull only those aboard may stand, and only on the deck (inside the rails,
  clear of mast, hatch and tillerman); someone aboard cannot step off the rails. The plank is the only way on and off.
- **Planks**: Board (Interact by a plank, a tap on the deck, or the helm bar) opens the nearest plank if it is unlocked, or if you
  hold the key (which unlocks the ship), and puts you and your following pets on deck. Go ashore needs an open (or openable)
  plank within 3 paces and standable ground within 3.5 of it. From the deck a plank always lets you off, without the key too: it stays
  locked and closes behind you. The key holder can lock (closing both planks) and unlock.
- **Boarding by others** (owner decision): anyone may board through an unlocked plank. A locked ship is boarded by taking a key:
  looting it from the captain's body, stealing it, or the bank copy. The one spell that reaches a deck is Rune Recall cast on her key
  (Blink Step and the other travel spells refuse water as before).
- **The hold**: opened from the deck within 2.2 paces of the hatch. Anyone aboard may take from it (full loot); stowing respects
  the hold's stacks and weight.

## 3. Orders and the tillerman

The tillerman obeys whoever stands aboard **with the key in their pack**; to anyone else he says "I take my orders from the
captain." Orders are classic overhead speech (no chat window is added): say them, or tap the helm bar, which says them for you.

| Say | Does |
|---|---|
| Raise anchor / Drop anchor | nothing sails while the anchor is down |
| Forward, Back, Left, Right, Forward left/right, Back left/right | sails that way until stopped (sideways and backwards at 0.6 speed) |
| Forward one (and so on) | one tile, then stops |
| Turn left / Turn right / Come about | a quarter or half turn on the spot (snapped to a tile middle) if the water allows |
| Stop | stops |

Speed 2.6 tiles a second at full sail (a walk is 4.1). She stops ("Hard aground") when the next step would touch land, a pocket's
margin, the map's edge or another ship. Everyone and everything aboard (you, pets, a body that fell on deck) moves with her; a
turn carries each to the same place on the turned deck.

## 4. Wear, sinking and dry dock

- `used` is refreshed when the key holder boards, gives an order, locks or opens the hold. Condition words by days unused: like
  new (<1), slightly worn (<3), somewhat worn (<5), fairly worn (<7), greatly worn (<8), in danger of sinking (8–9).
- After **9 days** unused she sinks with her hold; anyone aboard is put on the nearest land. (Offline the days are play time, as
  housing; online they are realm time and downtime never counts.)
- **Dry dock**: the key holder, by a plank beside land, with an empty hold and nobody else aboard, turns her back into her deed;
  her keys are removed. A body or pile on her deck that still holds items blocks it; an emptied one does not and is set down on
  the shore by the plank (owner, 2026-12-17).

## 5. Offline save

Ships are saved in `char.cx.ships` (no save-format change: older builds ignore the key): id, kind, position, facing, anchor,
planks, lock, key id, name, owner, `used`, and the hold's items (real uids, counted in the uid scan). A ship that no longer fits the
sea on load is dropped with a console warning. Someone saved aboard loads aboard.

## 6. Step 2: online (contract for the next PR)

**Built (vNEXT)**: see `docs/server/SHIPS.md`, which records where the build differs from this contract (ships live in the
ground row instead of `game.ships`; passengers are carried after their own steps) and the security review's findings. What the server work must do, in the house style of `docs/server/`:

1. **State**: `game.ships` rows (realm, id, owner character, kind, x, y, f, anchor, planks, locked, key id, name, used, hold
   items as item rows with the ship as container) in a new migration; ships load with the realm and are written in the same
   transaction as the deed / key / hold item changes that make them (placing, dry dock, stow, take, sink). Conservation: a hold
   item exists in exactly one place; the conservation harness gets a ship case (kill -9 during placing and during stow).
2. **Authority**: the server owns position. Commands arrive as `ship { op, id, ... }` (`place {deed, x, y}`, `board`, `leave`,
   `plank {i}`, `lock`, `hold`, `take {item}`, `stow {item}`, `order {text}` or `{op}`, `dock`), each validated with this module
   (`SF_SHIPS.place`, `clearRefusal`, `deckOk`, `parse`, `order`), reach, the key in the actor's server pack, op pacing (one
   ship op per connection per 250 ms), and never trusting a client position.
3. **Moving platform**: the ship steps in `World.step` under `World.guard` (new tick system). Passengers are actors with
   `ship = id`; the tick moves them by the ship's delta **before** their own movement input is applied, and the client's
   prediction applies the same delta from the ship snapshot it receives (ship `{ id, x, y, f, cmd, anchor }` in the interest
   view), so steady sailing needs no corrections. `shared/collision.js` gets ships as live state (like doors and fields,
   never in the world hash): `setShips(list)`, and `canStand` gets the actor's ship.
4. **Boarding by others and PvP**: boarding through an open plank is allowed to anyone; a locked plank needs the key. Taking
   from another's hold is not a crime by itself (old-school: only bodies' first 90 s and theft are); fighting aboard follows
   `shared/law.js` as anywhere outside guarded ground. A Greenhand cannot take from another player's hold.
5. **Logout**: a ship is not an inn or a camp: a character who leaves aboard lingers the usual 5 minutes (D-05), and stays
   aboard; if the ship sank or was docked meanwhile, the character is put on the nearest land at login.
6. **Security review** before merge: key checks on every order, hold dupes across tx boundaries, the moving platform carrying
   someone through a wall (land check on every passenger, not only the hull), interest-view leaks of the hold, decay timing
   with realm downtime.
7. The shipwright starts selling online when this lands (today he says the ships are "on the slip").

## 7. Later

Ship art (UOR-6c: hull, sail and tillerman renders on the owner's PC; today the hull is drawn in code), large ships, naming and
renaming, cannons (not era), deep-sea fishing (UOR-6d: sea serpents, sunken chests, bottled letters), the pirate haven.
