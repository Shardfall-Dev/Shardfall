# Server Trainers v1 — lessons from the townsfolk, on the server

The seventh server phase, after [Server Economy v1](ECONOMY.md). Build **v0.52**.

Online, the townsfolk who teach now keep their posts beside the bankers and shopkeepers, and every lesson is decided by the
server with the offline game's own rules. A client only says which skill it wants to learn from the keeper it stands beside.

## What players get

- **Ten teachers online** who are not shopkeepers: Master Vey at the Quay (the fighting skills and archery), the six healers
  (Anatomy, Healing, Forensic Evaluation, Spirit Speak), Archivist Venn and Astronomer Iska (Cartography, Item Identification,
  Inscription) and Dorn the stablehand (taming, lore, veterinary, herding). Tap one beside you to open the game's own lesson panel.
- **Shopkeepers who teach** offer the Lessons tab beside Buy and Sell, as offline: Harl and Brega the smiths (Blacksmithy, Arms
  Lore, Mining), the bowyers, the apothecary and reagent seller, the provisioners, the tailor, tinker, fishmonger, fletcher,
  innkeepers, the mage, the ranger-captain and the fence.
- **The offline price and limits:** up to 30.0 in a skill, one gold for each tenth of a point, a lighter purse buys a shorter
  lesson; never past the 700 total, never a skill on Hold or Lower, and Stealth and Remove Trap need their required skills first.

## How it works

- **Data from the build.** `tools/export-world.py` now exports teachers as `trainer` posts in `server/data/economy.json`
  (`src/online.js onEconomySource`: every NPC whose role is in `SK.TRAINERS` and who keeps no shop; guards patrol and are left
  out) and what each role teaches (`trainers`, the rules' own `SK.TRAINERS`). `--check` keeps the server in step with the build.
  A townsperson with a daily life now keeps their post at their **workplace** (`life.work`) instead of their house: this also moves
  the five v0.51 shopkeepers who live in town (Brega, Fen, Adda and others) from their homes to their counters.
- **The lesson** is `game.js ACT.train` on the server (`server/src/world/economy.ts train`): the keeper's role must teach the
  skill, `SF.SK.trainQuote` decides how far the purse goes (cap, 700 total, locks, requirements), the gold is taken from the
  backpack in the same step and the skill rises by the quoted tenths. Online characters have no free lessons (new characters start
  with none).
- **Checked every time**, like every counter command: alive (a ghost is refused), the keeper exists in this realm, within reach
  (4 tiles, +0.5 for latency). A refusal changes and saves nothing.
- **Saved:** the gold at once through the Server Items v1 queue, the skill with the character at the next save. Every lesson is
  written to the server log (`counter`, op `train`, the skill, tenths and gold).
- **Protocol v7:** client `counter { op: 'train', at, skill }`; the counter view gains `lessons` (per skill: value, and either
  `to` and `price` or the reason it is refused) and teachers arrive as `actor.enter` kind `npc` with `counter: 'trainer'`; the new
  value comes back as `gain { skill, value, lesson: { from, price, full, keeper } }`.
- **Client:** the game's own trainer panel and the shop's Lessons tab, every Learn button a counter command; the journal tells the
  lesson like offline ("Master Vey teaches you Parrying: 0.0 → 8.2 for 82 gold.") and the teacher says the offline line.

## Tests

- **Unit** (`tests/server/unit/trainers.test.ts`, 7 tests): protocol v7 (no price, tenths or gold accepted); the exported
  teachers are the build's (no guards, a teacher who keeps a shop stays a shop); a lesson's price and length, the gain message,
  saving and the trade log; a full purse stops at 30.0, a light one buys less; refusals for a skill not taught here, Hold, the 700
  cap, a bank, a ghost and distance; a shopkeeper's lessons beside the stock.
- **Client, live** (`tests/e2e/live_world.ts`, extended): after the shop and bank, the built game against the real server `World`
  in Chrome, desktop and phone: Master Vey in view, tapping him opens the lesson panel, Learn Parrying with the real button, the
  server taught exactly what the purse buys, the client's skill follows, the journal tells it, no page errors. Screenshots:
  [shots-trainers/](shots-trainers/).

## Next

Repairs (at the anvil and the workbench, with a repair kit: a crafting-station command on `SF.repairPlan`), then crafting and
gathering on the server, then player-to-player trading, then magic.
