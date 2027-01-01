# Contracts and bounties on the notice boards (SBX-4)

Row SBX-4 of [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md). Rules: `src/boards.js` (`SF.CONTRACT`), shared by the game and the server.
Panel: `src/boards-ui.js` (the board at every town's bank). Server: `server/src/world/contracts.ts`, `world.ts` (search "SBX-4");
see [../server/CONTRACTS.md](../server/CONTRACTS.md).

## Owner decision

Bounties may only be placed on a red (a murderer). Recommended in the audit; taken under Asmax's "Lfg" go-ahead on 2026-12-13
(recorded in [../STANDING_DECISIONS.md](../STANDING_DECISIONS.md)).

## What a player can post (online)

At any town's bank, in the board panel, "Post a contract":

| Kind | The job | Where it is done | Who is paid |
| --- | --- | --- | --- |
| Delivery | bring N of a tradeable item (bought, gathered or crafted) | hand it over at the bank of the town named (the posting town too: a craft or fetch order) | the deliverer, at once, into the bank; the goods wait for the poster at any bank |
| Hunt | slay N creatures of a kind (17 kinds, from dock rats to earth elementals) | take it up at its board; only kills after that count (by weapon, spell or a pet beside you); claim it back at the same board | the first hunter to claim |
| Bounty | a price on a red's head | the red must be in the realm and a murderer when it is posted | whoever deals the killing blow while the target is still red, never a character of the target's own account; collected at any bank |

- Reward 50 to 1,000,000 gold (a bounty at least 100). The clerk's fee is 5 % of the reward, at least 10 gold: a gold sink,
  never returned. The reward and the fee come from the bank first, then the backpack.
- One account keeps at most 3 contracts on a board; a board holds 30.
- A contract lapses after 7 days. Its reward then waits for the poster at any bank ("Collect"); so does the reward of one the
  poster takes down. A hunt someone has taken up cannot be taken down until it is done or lapses.
- What the bank keeps for a character (lapsed or cancelled rewards, bounties earned, goods delivered) is collected at any bank,
  into the bank box. A character with 20 uncollected lots cannot post, and nobody can fill its deliveries, until it collects.
- Deliveries never ask for gold, bank notes, deeds, vendor contracts or containers.
- A short note (80 characters, cleaned like a book's page) goes with each contract.

## Offline (single-player)

Nobody else posts, so the board lists the townsfolk's own work: three jobs a town a day (two hunts, one delivery of common
goods to that town's bank), the same for every page, paid by the clerk into the backpack. Taken hunts and finished jobs are kept
in the save's `cx` bag (`P.cx.ctr`); no save format change. Posting, cancelling and collecting are online only.

## Gold

Every gold piece of a reward is in exactly one place: a character's items or the realm's `contracts` row. The journal's holder
`contracts` balances it (auditSupply). Posting: fee `contract_fee` (sink) and a move into `contracts`; paying out, refunding and
collecting: moves back to a character. Lapsing and earning a bounty move nothing out of the row.

## Known limits

- A red's friend or second account can kill the red and take the bounty: gold moves from the poster to the red's side, none is
  created. Partial payouts or party/guild checks would be a design call for the owner.
- Taken hunts and their counts are kept while a player is away and through a restart (2027-01-01, the coordinator's pick, Asmax may change it); a crash loses at most the kills since the realm's last save. A poster may take a hunt down while nobody who took it is in the world.
- Hunts count what you bring down by weapon, by spell, or by a pet or summon within 20 m of you (2027-01-01, the coordinator's pick, Asmax may change it); a party member's kill does not count.
- Ten accounts could fill one town's board (30) for a week for about 600 gold in fees.
