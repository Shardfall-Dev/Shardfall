# Player vendors (UOR-4a)

The Renaissance-era hired vendor, under our own names: a hireling who stands in your house and sells your goods while you are
away. Asked for by the owner on 2026-12-11 ("go full blast"; plan: player vendors, then ships, then the banner war); built on the
housing slice that is on `main` (MP-08h-02: houses, owners, co-owners). Server details: [`docs/server/VENDORS.md`](../server/VENDORS.md).
Every number below is a constant in `shared/housing.js` (`H.VENDOR`): tune it there and nowhere else.

## How it plays

1. **Hire.** Mynoc's architect (Oswin Marl, Beam & Measure) sells a **contract of hire: vendor** for **1,250 gold** (a sink,
   journal category `housing`), beside the house deeds.
2. **Place.** Stand inside a house you **own or co-own**, on the floor and clear of the walls, and press *Place vendor here* on
   the contract in your backpack. The vendor appears where you stand with a first name of its own (Wenna, Cadoc, Ysolde …) and
   the title *hired vendor*. Room: a cottage holds **1**, a hall or the corner house **2** (towers 3, keeps 5, castles 10, when
   those plans open). The house must already be saved.
3. **Stock.** Only the one who hired it manages it. Open it (tap it, or the interact key beside it): choose an item from your
   backpack, give a **price** (1 to 10,000,000 gold) and an optional **description** (60 characters), and *Put up*. A whole stack
   is sold as one good. Up to **60** goods. Not for sale: gold, bank notes, a container with anything in it, anything that cannot
   be traded. You can change a price or take a good back at any time.
4. **Buy.** Anyone who may enter the house walks in, opens the vendor, and buys at the price shown. The gold comes from the
   **backpack first, then the bank** (the bank's gold counts, as in the era). The page sends the price it shows: if the owner
   changed it a moment ago, the purchase is refused with the new price, never charged blind. A character banned from the house
   is refused. You must be inside the house. The owner, if online, is told what sold, to whom, for how much.
5. **Wages.** The vendor keeps what it takes and draws its wage from that gold once a **realm day** (24 hours while the realm
   runs; downtime never counts): **20 gold, plus 1 gold for every 500 gold of goods on show** (counted on the most the stall showed that day). The owner can give it gold for
   wages and collect the takings at any time (into the backpack, or the bank when the backpack is full). The window shows how
   many days the gold pays for.
6. **Unpaid, it quits.** When a day falls due and the vendor holds less than its wage, it **quits**: it sells nothing more, the
   page marks it closed, and the owner is told. It **keeps the goods and the gold** for its owner; nothing is lost or dropped.
7. **Dismiss.** The owner dismisses a vendor (quit or not) to take everything back: every good and all its gold, into the
   backpack, and whatever does not fit into the bank. The contract is not returned (it was the hiring fee).

Rename: the owner may rename the vendor (24 characters; the title stays).

## Choices made (UO spirit, owner's standing "don't ask, take the recommended route")

- **Wages only from the vendor's own gold**, not from the owner's bank: the era's rule, and it keeps every gold move inside one
  character's transaction (no offline owner's bank is ever written).
- **Quitting keeps the goods** instead of dropping them or letting them decay: nothing a player owns vanishes, no ground-row
  dupe risk, and the owner reclaims everything by dismissing.
- **Only the hirer manages** its vendor (co-owners may hire their own). The house owner cannot empty a co-owner's vendor,
  but may send it away: its goods and gold go to the hirer's bank (PL-05-06).
- **No bank notes as goods or as payment** in this step: notes keep their own count in the supply audit. A buyer cashes a note at
  a bank first; the bank's gold then pays.
- **Buyers must be inside the house.** Locked doors (housing step 3, MP-08h-03) then keep a shop shut without more rules.

## Offline

Houses exist only in the online world (housing step 8, MP-08h-08, brings them offline), so vendors are online only too. The
contract is an item of the game offline as well; its button says vendors work online. When offline houses land, the same rules
(`shared/housing.js`) serve the offline vendor.

## Still open

- When a house **falls or is demolished** (MP-08h-05 / -06, not built yet), its vendors must quit and their goods go to their
  owners' banks with the ruin rules. Today a house leaves the world only with its owner's account; a vendor left without its
  house quits and sells to nobody, and only its hirer may still take everything back.
- A character (or account) with a hired vendor cannot be deleted until the vendor is dismissed, as housing step 3 does for house
  owners and co-owners, so no vendor is ever left to a deleted owner.
- Buyers come in as anyone does: through an open door (the owner's "doors open to all" makes a shop), as a friend, or with a key.
- **Economy sim** (UOR-4b): vendors in `npm run test:economy`, the wage as a sink, price levels.
- Art: vendors wear the wardrobe's merchant look (`SF.WARDROBE` role alias `vendor`); a stall or shop counter prop can come
  with the housing art batch (MP-08h-10).
