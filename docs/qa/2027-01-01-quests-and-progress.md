# Bug hunt, 1 January 2027: quests and progress after the first hour

On v0.372 (b4e6cc1), on local realms and offline builds. One of four hunts that day; the others took several players together, the world, and screens and browsers.

## Fixed

| What a player saw | Where |
|---|---|
| A hunt from the notice board did not count a creature that the weapon's bleed, venom or second blow finished. The board never said that spells and pets do not count. | online and offline |
| A hunt that had lapsed or that somebody else had finished still held one of the three places. It was on no board, so it could not be dropped. Offline, three hunts left from yesterday blocked every new one for the whole day. | online and offline |
| Rivets from caches near Mynoc and from a smith's pocket had no metal: no recipe took them, Mara's quest refused them, and they did not stack with iron rivets. | online and offline |
| At the 700 cap, when two skills set to Lower paid for one gain, the page lowered only the first. | online |
| A Greenhand's extra gold lay as a second heap of coins on the body. | online and offline |

## Economy

`tests/server/economy/sim.ts`, 100 characters, 30 game days, seed 1, through the same runner as the 12-23 runs.

| Run | Gold in the world at day 30 | New gold a day | Recurring gold taken back | Last week | Violations |
|---|---|---|---|---|---|
| 12-23 | 1,138,349 | 37,612 | 31.1 % | 35.1 % | 0 |
| v0.370 | 1,220,375 | 40,346 | 30.2 % | 32.5 % | 0 |
| v0.372 | 1,199,220 | 39,641 | 28.8 % | 33.0 % | 0 |
| v0.372, everyone a Greenhand | 1,237,361 | 40,912 | 29.1 % | 30.7 % | 0 |

The target for gold taken back is 25 to 40 %. The simulation's own characters have no Greenhand standing, so the second v0.372 run gave it to all of them for the whole run. The new gold came to 720 of 1,567,502 looted, because they seldom fight weak creatures. They do no quests, so the quest reagents are in none of these runs. One seed each: differences of a few per cent are chance.

`shop_purses.py`, `trade_routes.ts`, `wild_places.js` and `registry.js --gate` all pass.

## Played without finding a bug

- The quest rules of the game and of the server side by side: 80 characters, 32,000 random steps (accept, hand in, lose things, kills, talks, deliveries in any order, with and without Magery) over 70 quests. No difference in any state or reward.
- A grandmaster smith online: a 10-piece exceptional order taken, two pieces made and handed in, the server killed, the rest handed in, 600 gold and the reward paid.
- 48,400 work orders for every craft and skill: none impossible.
- Lessons at the 700 cap.
- Random presses in every window, offline (about 5,700 steps) and online (about 1,600 steps, with pack, skills and stats on the page compared to the server every 40): no errors, and the two agreed.
- An offline save and reload in the middle of An Edge for Hammer & Mail.

## Balance, for the owner to decide

- A third of the orders a grandmaster smith is offered (198 of 600) pay less gold than the shop counter gives for the same pieces; the worst pays 28 %. The cap is 600 gold an order. Each also gives a reward item, which this does not count. Tailors: 56 of 600. Carpenters: none.
- Hunts on the board never count spells or pets, so a mage or a tamer cannot do them.
- Taken hunts are dropped when you leave the world or the server restarts.

## Not tested

Real phones, browsers other than Chromium, the hosted realm, a full two hours by hand, the Winter Ledger's fights again (played on 26 December), and the economy with characters who do quests.
