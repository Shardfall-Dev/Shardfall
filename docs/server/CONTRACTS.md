# Contracts and bounties on the server (SBX-4)

Rules and player view: [../design/CONTRACTS.md](../design/CONTRACTS.md).

- **Row.** Living-system key `contracts` (version 1), one per realm: `{ r: [...] }`. A record is a contract
  `{ k: 'c', id, ki, tw, o (poster), a (account), by, at, x (lapses), g (reward), f (fee), nt, it/q/to | m/n | t/tn/ta }` or a parcel
  `{ k: 'o', id, o (who collects), a, g (gold), it: [{ s, d, n, p? }], y: lapsed|cancelled|bounty|goods, s (title), at }`.
  `unpackContracts` checks every field and every good (`checkStoredItem`, item ids unique); a bad record is kept and written back
  untouched (its gold still counts), an unreadable row is frozen (written back as it was, every contract command refused).
  QA-011 (#492): an item id must be unique in the whole row, inside one parcel as across parcels. A parcel that repeats an id is
  kept aside whole with its gold, never reissued (a new id would make one stored piece two), and written back marked `dup: 1`, so it
  stays aside on every later restart even after the other copy has been collected. A Game Master settles it by hand.
- **One writer.** `ContractBook` follows the vendors' rule (`vendors.ts`) record by record: `touch` makes a record the character's
  until the item write carrying the row commits (`Gateway.saveItems` while `World.contractDue`; `contractsSaved` / `contractsFailed`);
  meanwhile other writes carry its `base`, and other characters are refused ("busy"). The world changes only clean records and
  never moves gold out of the row: `contractPulse` turns lapsed contracts into parcels (`replace`, base kept as the database row),
  and `contractBounty` (from `die`) turns a bounty earned into a parcel for the killer (a busy one waits in `wins`).
- **Commands.** `contract { op }` at a bank with a board. `post`, `cancel`, `claim`, `deliver`, `collect` are value commands
  (confirmed after commit; `World.command` puts the records back with `contractMade` if one throws). `take` / `drop` (a hunt) are
  answered at once and kept in memory (`contractTaken`). Answers are the board view (`combat { k: 'board', contracts, owed }`),
  news `combat { k: 'contract', ph, msg }`. One command per character every 400 ms.
- **Journal.** `contract.post` (category `contract_fee`, gold −fee, moves character −(reward+fee), `contracts` +reward),
  `contract.cancel` / `claim` / `deliver` / `collect` (moves between `contracts` and the character; goods as item moves).
  `heldGold` sums the row's `g` under the holder `contracts`.
- **Deletion.** A character (or an account with a character) that has a contract on a board or a parcel waiting is not deleted
  (409 `holds_contract`).
- **Security review (2026-12-13, independent).** Fixed: a parcel made by the world now keeps the database row as its base (a
  collection could otherwise lose its gold in a crash window); notes counted in code points on restore; a per-character cap on
  uncollected parcels; goods put in the bank as copies (undo safety); creature and kind names checked as own keys; one refusal for a
  bounty target who is not online or not red; replayed requests answered as `contract`. Open (design): the alt-account bounty.
- Tests: `tests/server/unit/contracts.test.ts`; offline `tests/magery-smoke/contracts.js`.
